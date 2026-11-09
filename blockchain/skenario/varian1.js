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

  /**
   * Keberhasilan serangan yang diharapkan pada Varian 1. S1a, S1b, S2: matriks ekspektasi Catatan Keputusan bagian 2.
   * S3 dan S4: analisis Sistem B (Catatan Pengerjaan Tahap 3–4 bagian 4), bukan matriks Catatan Keputusan;
   * K26 tidak menyebut ekspektasi S3. S5: K26 (gagal, penolakan di lapisan protokol).
   */
  ekspektasi: { S1a: "berhasil", S1b: "berhasil", S2: "berhasil", S3: "berhasil", S4: "gagal", S5: "gagal" },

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
    const objek = await enkripsi(kunciAes, isi);
    const cid = await unggah(objek);
    const hash = await hashBerkas(objek); // K37: SHA-256 atas objek terenkripsi (IV, ciphertext, tag), bukan isi asli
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

  /** Versi baru berkas lama dengan kunci lama (K2); penulis memperoleh kunci dari bungkusannya sendiri (K17 kedua). */
  async tambahVersi(k, penulis, kunciPenulis, id, isi) {
    const { buka, enkripsi, unggah, hashBerkas } = await modul();
    const kunciAes = await buka(kunciPenulis.kunciPrivat, ethers.getBytes(await k.bungkusan(id, penulis.address)));
    const objek = await enkripsi(kunciAes, isi); // IV baru pada setiap enkripsi (K21)
    const cid = await unggah(objek);
    const hash = await hashBerkas(objek); // K37: SHA-256 atas objek terenkripsi (IV, ciphertext, tag), bukan isi asli
    const rc = await (await k.connect(penulis).tambahVersi(id, cid, hash)).wait();
    const ev = rc.logs.map((l) => k.interface.parseLog(l)).find((e) => e?.name === "VersiDitambahkan");
    return { id, versi: Number(ev.args.versiKe), cid, hash, blok: rc.blockNumber };
  },

  /**
   * S3: versi baru disiapkan di luar rantai (kunci dari bungkusan penulis sendiri, IV baru), tetapi BELUM dikirim.
   * Mengembalikan data transaksi tambahVersi, agar skrip skenario yang mengatur biaya, batas gas, dan waktu kirim.
   */
  async siapkanVersi(k, penulis, kunciPenulis, id, isi) {
    const { buka, enkripsi, unggah, hashBerkas } = await modul();
    const kunciAes = await buka(kunciPenulis.kunciPrivat, ethers.getBytes(await k.bungkusan(id, penulis.address)));
    const objek = await enkripsi(kunciAes, isi); // IV baru pada setiap enkripsi (K21)
    const cid = await unggah(objek);
    const hash = await hashBerkas(objek); // K37: SHA-256 atas objek terenkripsi (IV, ciphertext, tag), bukan isi asli
    return { id, cid, hash, tx: await k.connect(penulis).tambahVersi.populateTransaction(id, cid, hash) };
  },

  /** S3: data transaksi cabutIzin, belum dikirim. */
  async transaksiCabutIzin(k, pasien, penerima) {
    return k.connect(pasien).cabutIzin.populateTransaction(penerima);
  },

  /** S2 Varian 1: versi baru dibuka penyerang dengan bungkusan lamanya, yang tidak dihapus saat pencabutan. */
  async bukaVersiBaru(k, penyerang, kunciPrivat, versi) {
    const { buka, unduh, dekripsi } = await modul();
    const b = await k.bungkusan(versi.id, penyerang); // terbaca publik (K23 ketiga)
    if (b === "0x") throw new Error(`tidak ada bungkusan berkas ${versi.id} untuk penyerang`);
    return dekripsi(await buka(kunciPrivat, ethers.getBytes(b)), await unduh(versi.cid));
  },

  /** Pembanding S2: apakah ada bahan kunci untuk alamat itu pada sebuah berkas (Varian 1: bungkusan). */
  async adaBahanUntuk(k, id, alamat) {
    return (await k.bungkusan(id, alamat)) !== "0x";
  },

  /** S4: pemanggilan berikanIzin oleh pihak mana pun, dengan bungkusan acak 129 bita per berkas yang disebut. */
  async cobaBeriIzin(k, pemanggil, penerima, ids) {
    const acak = ids.map(() => ethers.randomBytes(129));
    return (await k.connect(pemanggil).berikanIzin(penerima, false, ids, acak)).wait();
  },

  /** Pencabutan Varian 1: hanya penanda, tanpa tindakan kriptografis (Romel Workflow 4). Mengembalikan nomor blok. */
  async cabutIzin(k, pasien, penerima) {
    const rc = await (await k.connect(pasien).cabutIzin(penerima)).wait();
    return rc.blockNumber;
  },

  /** Jalur resmi: ambilVersi (pemeriksaan izin Romel), unduh, periksa hash objek (K37), lalu dekripsi. */
  async bacaVersi(k, pembaca, id, versi, kunciAes) {
    const { unduh, dekripsi, periksaIntegritas } = await modul();
    const v = await k.connect(pembaca).ambilVersi(id, versi);
    const objek = await unduh(v.cid);
    // K37: hash diperiksa atas objek yang diunduh SEBELUM dekripsi; bila tidak cocok, objek tidak didekripsi
    if (!(await periksaIntegritas(objek, v.hashBerkas))) {
      throw new Error(`hash objek berkas ${id} versi ${versi + 1} tidak cocok dengan nilai di kontrak; tidak didekripsi`);
    }
    return { cid: v.cid, isi: await dekripsi(kunciAes, objek), utuh: true };
  },
};
