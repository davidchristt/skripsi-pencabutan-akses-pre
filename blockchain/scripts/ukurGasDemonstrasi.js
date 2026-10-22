// Pengukuran gas DEMONSTRASI Varian 1 (K10, tambahan Catatan Keputusan v24): D1, D2, M2 (1, 5, 10 berkas), M3.
// Bukan data penelitian: tidak dipakai di BAB IV, tidak menggantikan pengukuran Sepolia Tahap 6.
// Jalankan dari folder blockchain, simpul IPFS menyala:  npx hardhat run scripts/ukurGasDemonstrasi.js
// Tanpa --network: jaringan hardhat dalam proses, rantai baru setiap kali, simpul demonstrasi tidak tersentuh.
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");

const ULANGAN = 3;
const JUMLAH_BERKAS_M2 = [1, 5, 10];
const UKURAN = 10240; // bita; isi acak, dibangkitkan setiap kali (bukan berkas uji K13)
const CATATAN = { status: "demonstrasi" };

async function main() {
  if (network.name !== "hardhat") throw new Error("skrip demonstrasi hanya untuk jaringan hardhat dalam proses");
  const m = (nama) => import(`../../shared/${nama}.js`);
  const { KOLOM, buatPencatat, ukurGas } = await m("instrumentasi");
  const { buatKunci, enkripsi, dekripsi } = await m("enkripsi");
  const { hashBerkas } = await m("integritas");
  const { unggah, unduh } = await m("ipfs");
  const { buatPasanganKunci, bungkus, buka } = await m("ecies");

  const [, pasien, , dokter] = await ethers.getSigners();
  const kp = { pasien: buatPasanganKunci(), dokter: buatPasanganKunci() }; // hanya di memori
  const pencatat = [];

  // Kontrak baru per pengulangan, agar setiap ulangan berangkat dari keadaan penyimpanan yang sama
  async function siapkan() {
    const k = await ethers.deployContract("VarianStatis");
    await (await k.connect(pasien).daftarkanKunciPublik(kp.pasien.kunciPublik)).wait();
    await (await k.connect(dokter).daftarkanKunciPublik(kp.dokter.kunciPublik)).wait();
    const p = buatPencatat({ varian: "1", alamatKontrak: await k.getAddress(), jaringan: "hardhat-lokal" });
    pencatat.push(p);
    return { k, p };
  }

  // Berkas acak terenkripsi di IPFS; kunci lama dipakai ulang untuk versi baru (K2)
  async function berkas(kunci = buatKunci()) {
    const isi = crypto.getRandomValues(new Uint8Array(UKURAN));
    return { kunci, cid: await unggah(await enkripsi(kunci, isi)), hash: await hashBerkas(isi) };
  }
  const catat = (p, kode, nomor, gas, jumlahPenerima, jumlahBerkasPasien) =>
    p.catat({ kode, nomor, nilai: gas, ukuranBerkas: UKURAN, jumlahPenerima, jumlahBerkasPasien, catatan: CATATAN });

  // D1 dan D2: pendaftaran berkas baru oleh pasien tanpa penerima, lalu satu versi baru
  for (let r = 1; r <= ULANGAN; r++) {
    const { k, p } = await siapkan();
    const b = await berkas();
    const bp = await bungkus(kp.pasien.kunciPublik, b.kunci);
    catat(p, "D1", r, (await ukurGas(k.connect(pasien).daftarBerkas(pasien.address, b.cid, b.hash, bp, [], []))).gas, 0, 1);
    const v = await berkas(b.kunci);
    catat(p, "D2", r, (await ukurGas(k.connect(pasien).tambahVersi(1, v.cid, v.hash))).gas, 0, 1);
  }

  // M2 dan M3: pemberian izin atas n berkas kepada Dokter, lalu pencabutan
  for (const n of JUMLAH_BERKAS_M2) for (let r = 1; r <= ULANGAN; r++) {
    const { k, p } = await siapkan();
    for (let i = 0; i < n; i++) {
      const b = await berkas();
      await (await k.connect(pasien).daftarBerkas(pasien.address, b.cid, b.hash, await bungkus(kp.pasien.kunciPublik, b.kunci), [], [])).wait();
    }
    // K23 pemeriksaan pertama: jumlah sama dengan berkas pasien di kontrak, tanpa duplikat
    const ids = [...(await k.daftarBerkasPasien(pasien.address))];
    if (ids.length !== n || new Set(ids.map(String)).size !== ids.length) throw new Error(`K23: daftar berkas tidak lengkap atau berulang (n=${n})`);
    const bd = [];
    for (const id of ids)
      bd.push(await bungkus(kp.dokter.kunciPublik, await buka(kp.pasien.kunciPrivat, ethers.getBytes(await k.bungkusan(id, pasien.address)))));
    const m2 = (await ukurGas(k.connect(pasien).berikanIzin(dokter.address, false, ids, bd))).gas;
    // K23 pemeriksaan kedua, di luar pengukuran gas: Dokter membuka setiap versi setiap berkas
    for (const id of ids) {
      const kunci = await buka(kp.dokter.kunciPrivat, ethers.getBytes(await k.bungkusan(id, dokter.address)));
      for (let v = 0n; v < (await k.jumlahVersi(id)); v++) {
        const [cid, hash] = await k.connect(dokter).ambilVersi(id, v);
        if ((await hashBerkas(await dekripsi(kunci, await unduh(cid)))) !== hash) throw new Error(`K23: Dokter gagal membuka berkas ${id} versi ${v + 1n}`);
      }
    }
    catat(p, "M2", r, m2, 1, ids.length); // K23 pemeriksaan ketiga: jumlah berkas = yang dikirim
    catat(p, "M3", r, (await ukurGas(k.connect(pasien).cabutIzin(dokter.address))).gas, 1, ids.length);
  }

  const baris = pencatat.flatMap((p) => p.keCsv().trimEnd().split("\n").slice(1));
  const folder = path.join(__dirname, "../../results/demonstrasi");
  fs.mkdirSync(folder, { recursive: true });
  const tujuan = path.join(folder, `gas_varian1_${new Date().toISOString().replace(/[:.]/g, "-")}.csv`);
  fs.writeFileSync(tujuan, [KOLOM.join(","), ...baris].join("\n") + "\n");
  console.log(`${baris.length} baris ditulis ke ${path.relative(process.cwd(), tujuan)}`);
  for (const b of baris) console.log(b.split(",").slice(2, 5).join("\t") + "\tberkas=" + b.split(",")[10]);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });