// Adaptor Varian 1 (K11, K14). Hal yang khusus VarianStatis dikumpulkan di sini, agar skrip skenario
// tidak bergantung varian (K25). Varian 2 dan 3 kelak menambah adaptor dengan bentuk yang sama.
// Logika ditulis ulang dari frontend/src/rekam.js memakai modul shared, tanpa mengimpor dari frontend.
const { ethers } = require("hardhat");

let m; // modul shared (modul ES), dimuat sekali
async function modul() {
  if (!m) {
    const isi = {};
    // Satu per satu, bukan Promise.all: pemuatan serentak memicu galat pemuat modul Node (require ESM)
    for (const n of ["enkripsi", "integritas", "ipfs", "ecies"]) Object.assign(isi, await import(`../../shared/${n}.js`));
    m = isi;
  }
  return m;
}

async function bungkusUntuk(k, alamat, kunciAes) {
  const pk = await k.kunciPublik(alamat);
  if (pk === "0x") throw new Error(`${alamat} belum mendaftarkan kunci publik`);
  return (await modul()).bungkus(pk, kunciAes);
}

module.exports = {
  varian: "1",
  namaKontrak: "VarianStatis",

  /** Matriks ekspektasi Varian 1 (Catatan Keputusan bagian 2): keberhasilan serangan yang diharapkan. */
  ekspektasi: { S1a: "berhasil", S1b: "berhasil", S2: "berhasil" },

  /** Memasang kontrak baru dari akun penanda tangan yang diberikan. */
  async pasang(penandaTangan) {
    const k = await ethers.deployContract("VarianStatis", [], penandaTangan);
    await k.waitForDeployment();
    return k;
  },

  /** Pasangan kunci enkripsi peserta, terpisah dari kunci dompet (K18), hanya di memori. */
  async buatKunciEnkripsi() {
    return (await modul()).buatPasanganKunci();
  },

  async daftarkanKunci(k, penandaTangan, kunci) {
    await (await k.connect(penandaTangan).daftarkanKunciPublik(kunci.kunciPublik)).wait();
  },

  /** Berkas baru: kunci AES baru, dibungkus untuk pasien dan setiap penerima yang diberikan (K9). */
  async unggahBerkas(k, penulis, pasien, isi, penerima) {
    const { buatKunci, enkripsi, unggah, hashBerkas } = await modul();
    const kunciAes = buatKunci();
    const cid = await unggah(await enkripsi(kunciAes, isi));
    const hash = await hashBerkas(isi);
    const bp = await bungkusUntuk(k, pasien, kunciAes);
    const bPenerima = [];
    for (const p of penerima) bPenerima.push(await bungkusUntuk(k, p, kunciAes));
    const rc = await (await k.connect(penulis).daftarBerkas(pasien, cid, hash, bp, penerima, bPenerima)).wait();
    const ev = rc.logs.map((l) => k.interface.parseLog(l)).find((e) => e?.name === "BerkasDidaftarkan");
    return { id: ev.args.idBerkas, cid, hash };
  },

  /** Izin per pasien (K17 kelima): pasien membuka bungkusannya untuk setiap berkas, lalu membungkus ulang. */
  async beriIzin(k, pasien, kunciPasien, penerima, hakTulis) {
    const { buka } = await modul();
    const ids = [...(await k.daftarBerkasPasien(pasien.address))];
    const bd = [];
    for (const id of ids) {
      const kunciAes = await buka(kunciPasien.kunciPrivat, ethers.getBytes(await k.bungkusan(id, pasien.address)));
      bd.push(await bungkusUntuk(k, penerima, kunciAes));
    }
    await (await k.connect(pasien).berikanIzin(penerima, hakTulis, ids, bd)).wait();
    return ids.length;
  },

  /** Kunci AES sebuah berkas, dibuka dari bungkusan milik alamat itu di kontrak. */
  async bukaKunciBerkas(k, id, alamat, kunciPrivat) {
    const b = await k.bungkusan(id, alamat);
    if (b === "0x") throw new Error(`tidak ada bungkusan berkas ${id} untuk ${alamat}`);
    return (await modul()).buka(kunciPrivat, ethers.getBytes(b));
  },

  /** Bahan S1b Varian 1 (K4): CID dan bungkusan disimpan selama berizin, tanpa dibuka. */
  async simpanBahan(k, penerima, id, versi) {
    const v = await k.connect(penerima).ambilVersi(id, versi);
    return { id, versi, cid: v.cid, bungkusan: ethers.getBytes(await k.bungkusan(id, penerima.address)) };
  },

  /** Membuka bahan S1b Varian 1 dengan kunci privat penerima: bungkusan lama, unduh dari IPFS, dekripsi. */
  async bukaBahan(bahan, kunciPrivat) {
    const { buka, unduh, dekripsi } = await modul();
    const kunciAes = await buka(kunciPrivat, bahan.bungkusan);
    return dekripsi(kunciAes, await unduh(bahan.cid));
  },

  /** Pencabutan Varian 1: hanya penanda, tanpa tindakan kriptografis (Romel Workflow 4). Mengembalikan nomor blok. */
  async cabutIzin(k, pasien, penerima) {
    const rc = await (await k.connect(pasien).cabutIzin(penerima)).wait();
    return rc.blockNumber;
  },

  /** Jalur resmi: ambilVersi (pemeriksaan izin Romel), unduh, dekripsi, periksa integritas. */
  async bacaVersi(k, pembaca, id, versi, kunciAes) {
    const { unduh, dekripsi, periksaIntegritas } = await modul();
    const v = await k.connect(pembaca).ambilVersi(id, versi);
    const isi = await dekripsi(kunciAes, await unduh(v.cid));
    return { cid: v.cid, isi, utuh: await periksaIntegritas(isi, v.hashBerkas) };
  },
};
