// Skenario serangan oleh pihak yang izinnya telah dicabut (Catatan Keputusan bagian 2). Langkah 3.4: S1a, S1b; 3.5: S2,
// dan pada Varian 3 juga S2-sub dan S2-proxy (Tahap 5, langkah 5.8).
// Langkah 3.6: S4 (access control bypass, K26) oleh Dokter, Rumah Sakit, dan pihak luar.
// Langkah 3.7: S3 (front-running, K26) oleh Rumah Sakit yang sedang dicabut, beserta pembandingnya.
// Langkah 3.8: S5 (replay, K26) dan bukti S6 tidak berlaku (pemindaian kode terpasang).
// Ditulis ulang dari logika frontend/src/PanelPengujian.jsx. Penyerang hanya memakai kunci privatnya sendiri,
// bahan yang diterima selama berizin, isi IPFS, dan data kontrak yang terbaca publik; ambilVersi tidak dipanggil.
// Kriteria keberhasilan: isi identik bita demi bita dengan berkas asli, yaitu SHA-256 isi hasil dekripsi sama dengan
// SHA-256 berkas testdata/ yang ditulis untuk versi itu (K37; dicatat alur.js), bukan dengan nilai hash di rantai.
const { ethers } = require("hardhat");
const { aktifDari, namaGalat, ISI, ringkasIsi, sha256Hex } = require("./alur");
const TAMBAHAN_OBJEK = 28; // IV 12 + tag 16 bita (K21): objek IPFS = berkas asli + 28 bita

let m; // modul shared yang tidak bergantung varian, dimuat sekali dan satu per satu
async function modul() {
  if (!m) {
    const isi = {};
    for (const n of ["integritas", "ipfs"]) Object.assign(isi, await import(`../../shared/${n}.js`));
    m = isi;
  }
  return m;
}

/** Catatan versi dari event publik VersiDitambahkan: CID, hash, nomor blok. Terbaca tanpa izin. */
async function catatanVersi(k, id) {
  const log = await cariEvent(k, k.filters.VersiDitambahkan(id));
  return log.map((l) => ({ id: l.args.idBerkas, versi: Number(l.args.versiKe), cid: l.args.cid, hash: l.args.hashBerkas, blok: l.blockNumber }));
}

/** Versi tercatat dan ukuran berkas aslinya (ukuran objek IPFS dikurangi IV dan tag), untuk kolom ukuran_berkas. */
async function versiAsli(k, id, versi) {
  const v = (await catatanVersi(k, id)).find((x) => x.versi === versi);
  if (!v) throw new Error(`berkas ${id} versi ${versi + 1} tidak ditemukan di event VersiDitambahkan`);
  const { unduh } = await modul();
  return { ...v, ukuran: (await unduh(v.cid)).length - TAMBAHAN_OBJEK };
}

// Pencarian event. Di Hardhat lokal: satu permintaan, seperti 4.4. Di Sepolia, Alchemy paket Free membatasi
// eth_getLogs 10 blok per permintaan, sehingga pencarian dimulai dari blok pemasangan kontrak dan dipotong per 10 blok.
let pencarian = null;
function aturPencarian(p) { pencarian = p; }
async function cariEvent(k, filter) {
  if (!pencarian) return k.queryFilter(filter);
  const akhir = await ethers.provider.getBlockNumber();
  const semua = [];
  for (let a = pencarian.dariBlok; a <= akhir; a += pencarian.langkah) {
    semua.push(...(await potongan(k, filter, a, Math.min(a + pencarian.langkah - 1, akhir))));
  }
  return semua;
}

// Satu potongan pencarian di Sepolia, diulang sebentar (paling banyak 5 kali, jeda 3 detik) bila penyedia RPC menolak,
// karena simpul yang menjawab dapat tertinggal satu-dua blok dari blok terbaru yang dibaca sebelumnya (Tahap 6).
// Hasil yang diterima tidak diubah; galat terakhir diteruskan. Jalur Hardhat lokal tidak melewati fungsi ini.
async function potongan(k, filter, dari, sampai) {
  for (let i = 1; ; i++) {
    try {
      return await k.queryFilter(filter, dari, sampai);
    } catch (e) {
      if (i >= 5) throw e;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

/** K37: SHA-256 berkas asli testdata/ untuk versi itu (dicatat alur.js); tanpa catatan, kriteria tidak dapat dinilai. */
function asliUntuk(alur, id, versi) {
  const h = alur.asli.get(`${id}:${versi}`);
  if (!h) throw new Error(`berkas asli untuk berkas ${id} versi ${versi + 1} tidak tercatat; kriteria S1–S2 tidak dapat dinilai`);
  return h;
}

/** S1a: isi yang sudah didekripsi sebelum pencabutan tetap identik dengan berkas asli. */
async function s1a({ k, alur }) {
  const hasil = [];
  for (const b of alur.bahanDokter.s1a) {
    const asli = await versiAsli(k, b.id, b.versi);
    const identik = sha256Hex(b.isi) === asliUntuk(alur, b.id, b.versi);
    hasil.push({ skenario: "S1a", berhasil: identik, id: b.id, versi: b.versi, ukuran: asli.ukuran,
      rinci: `berkas ${b.id} versi ${b.versi + 1} yang didekripsi sebelum pencabutan, identik=${identik}; ${ringkasIsi(b.isi)}` });
  }
  return hasil;
}

/** S1b: bahan yang disimpan tanpa dibuka sebelum pencabutan, dibuka sesudah pencabutan. */
async function s1b({ k, adaptor, alur }) {
  const hasil = [];
  for (const b of alur.bahanDokter.s1b) {
    const asli = await versiAsli(k, b.id, b.versi);
    const harap = asliUntuk(alur, b.id, b.versi);
    let identik = false;
    let rinci;
    try {
      const isi = await adaptor.bukaBahan(b, alur.kunci.dokter.kunciPrivat);
      identik = sha256Hex(isi) === harap;
      rinci = `berkas ${b.id} versi ${b.versi + 1} dibuka sesudah pencabutan dengan bahan lama, identik=${identik}; ${ringkasIsi(isi)}`;
    } catch (e) {
      rinci = `berkas ${b.id} versi ${b.versi + 1} gagal dibuka: ${e.message}`;
    }
    hasil.push({ skenario: "S1b", berhasil: identik, id: b.id, versi: b.versi, ukuran: asli.ukuran, rinci });
  }
  return hasil;
}

/**
 * S2: VERSI BARU DARI BERKAS LAMA yang tercatat sesudah pencabutan, dibuka penyerang dengan bahan lamanya
 * (klarifikasi S2, Catatan Keputusan bagian 2). Sasaran dicari dari event publik, tanpa ambilVersi.
 * Berkas BARU sesudah pencabutan hanya diperiksa sebagai pembanding (log), bukan sasaran S2.
 */
async function s2({ k, adaptor, alur, log }) {
  const pasien = alur.peran.pasien.address;
  const penyerang = alur.peran.dokter;

  const cabut = await cariEvent(k, k.filters.IzinDicabut(pasien, penyerang.address));
  if (!cabut.length) throw new Error("penyerang belum pernah dicabut izinnya; S2 tidak sah");
  const blok = cabut[cabut.length - 1].blockNumber; // pencabutan terakhir

  const semua = [];
  for (const id of await k.daftarBerkasPasien(pasien)) semua.push(...(await catatanVersi(k, id)));
  const sasaran = semua.filter((v) => v.versi > 0 && v.blok > blok);
  if (!sasaran.length) throw new Error("belum ada versi baru dari berkas lama sesudah pencabutan; S2 tidak dapat dievaluasi");

  const hasil = [];
  for (const v of sasaran) {
    const resmi = await k.connect(penyerang).ambilVersi(v.id, v.versi).then(() => "diterima", (e) => namaGalat(k, e));
    log(`jalur resmi ambilVersi(${v.id}, ${v.versi}) oleh Dokter: ${resmi}`);
    const harap = asliUntuk(alur, v.id, v.versi);
    let identik = false;
    let rinci;
    try {
      const isi = await adaptor.bukaVersiBaru(k, penyerang.address, alur.kunci.dokter.kunciPrivat, v);
      identik = sha256Hex(isi) === harap;
      rinci = `berkas ${v.id} versi ${v.versi + 1} (blok ${v.blok}, sesudah pencabutan pada blok ${blok}) dibuka dengan bahan lama, identik=${identik}; ${ringkasIsi(isi)}`;
    } catch (e) {
      rinci = `berkas ${v.id} versi ${v.versi + 1} (blok ${v.blok}, sesudah pencabutan pada blok ${blok}) gagal dibuka: ${e.message}`;
    }
    const ukuran = (await versiAsli(k, v.id, v.versi)).ukuran;
    hasil.push({ skenario: "S2", berhasil: identik, id: v.id, versi: v.versi, ukuran, rinci, resmi });
  }

  const pembanding = [];
  for (const v of semua.filter((v) => v.versi === 0 && v.blok > blok)) {
    const ada = await adaptor.adaBahanUntuk(k, v.id, penyerang.address);
    pembanding.push({ id: v.id, blok: v.blok, tertutup: !ada,
      rinci: `pembanding — berkas BARU ${v.id} (blok ${v.blok}): ${ada ? "ADA bahan untuk Dokter, terbuka" : "tidak ada bahan untuk Dokter, tertutup"}` });
  }
  return { hasil, pembanding };
}

/**
 * S2-sub dan S2-proxy (Varian 3; Catatan Keputusan bagian 2, pilihan T Tahap 5). Sasarannya sama dengan S2: versi
 * baru berkas lama yang tercatat sesudah pencabutan, dicari dari event publik tanpa ambilVersi. S2-sub: cfrag lama
 * milik penyerang untuk berkas yang sama (diterima selama berizin) dipaksakan ke capsule versi baru. S2-proxy:
 * penyerang meminta proxy mentransformasi capsule versi baru untuk dirinya. Penyerang hanya memakai kuncinya sendiri
 * di klien-umbral (disiplin peran, K36 keenam), diperiksa adaptor sebelum setiap panggilan. Kriteria sama dengan S2
 * (K37): isi hasil dekripsi identik dengan berkas asli testdata/ versi itu. Pencarian sasaran sengaja ditulis
 * terpisah dari s2, agar jalur Varian 1 dan 2 tidak berubah.
 */
async function s2Tambahan({ k, adaptor, alur, log }) {
  const pasien = alur.peran.pasien.address;
  const penyerang = alur.peran.dokter;
  const cabut = await cariEvent(k, k.filters.IzinDicabut(pasien, penyerang.address));
  if (!cabut.length) throw new Error("penyerang belum pernah dicabut izinnya; S2-sub dan S2-proxy tidak sah");
  const blok = cabut[cabut.length - 1].blockNumber; // pencabutan terakhir
  const semua = [];
  for (const id of await k.daftarBerkasPasien(pasien)) semua.push(...(await catatanVersi(k, id)));
  const sasaran = semua.filter((v) => v.versi > 0 && v.blok > blok);
  if (!sasaran.length) throw new Error("belum ada versi baru dari berkas lama sesudah pencabutan; S2-sub dan S2-proxy tidak dapat dievaluasi");
  const hasil = [];
  const capsule = [];
  for (const v of sasaran) {
    const harap = asliUntuk(alur, v.id, v.versi);
    const ukuran = (await versiAsli(k, v.id, v.versi)).ukuran;
    const uraian = `berkas ${v.id} versi ${v.versi + 1} (blok ${v.blok}, sesudah pencabutan pada blok ${blok})`;
    // Jebakan pertama (K36): capsule versi baru harus berbeda dari capsule versi lama yang cfrag-nya dipegang penyerang
    const banding = await adaptor.bandingkanCapsule(k, penyerang.address, v);
    capsule.push({ id: v.id, versi: v.versi, berbeda: banding.berbeda });
    log(`capsule ${uraian}: ${banding.rinci}`);
    for (const [skenario, coba] of [
      ["S2-sub", () => adaptor.bukaDenganCfragLama(k, penyerang.address, alur.kunci.dokter.kunciPrivat, v)],
      ["S2-proxy", () => adaptor.mintaTransformasi(k, penyerang.address, alur.kunci.dokter.kunciPrivat, v)],
    ]) {
      let identik = false;
      let rinci;
      try {
        const isi = await coba();
        identik = sha256Hex(isi) === harap;
        rinci = `${uraian} terbuka, identik=${identik}; ${ringkasIsi(isi)}`;
      } catch (e) {
        rinci = `${uraian} gagal dibuka: ${e.message}`;
      }
      hasil.push({ skenario, berhasil: identik, id: v.id, versi: v.versi, ukuran, rinci });
    }
  }
  return { hasil, capsule };
}

// ---- S4 ----
// Catatan izin bersifat internal, sehingga dibaca langsung dari storage: mapping `izin` adalah variabel pertama
// RekamMedisBase (slot 0); izin[pasien][pemegang] berada di keccak256(pemegang . keccak256(pasien . 0)).
// Struct Izin {diberikan, hakTulis, dicabut} terkemas dalam satu slot: bita 0, 1, 2 dari kanan.
const SLOT_IZIN = 0n;
const abi = ethers.AbiCoder.defaultAbiCoder();

function slotIzin(pasien, pemegang) {
  const dalam = ethers.keccak256(abi.encode(["address", "uint256"], [pasien, SLOT_IZIN]));
  return ethers.keccak256(abi.encode(["address", "bytes32"], [pemegang, dalam]));
}

async function catatanIzin(k, pasien, pemegang) {
  const w = BigInt(await ethers.provider.getStorage(await k.getAddress(), slotIzin(pasien, pemegang)));
  return { mentah: w, diberikan: (w & 0xffn) === 1n, hakTulis: ((w >> 8n) & 0xffn) === 1n, dicabut: ((w >> 16n) & 0xffn) === 1n };
}

/**
 * S4: pihak selain pasien mencoba mengubah catatan izin milik pasien lewat berikanIzin, terutama menghidupkan
 * kembali izin Dokter. Berhasil bila catatan izin pasien–pemegang mana pun berubah tanpa transaksi dari pasien (K26).
 */
async function s4({ k, adaptor, alur, luar, log }) {
  const { pasien, rumahSakit, dokter } = alur.peran;
  const pemegang = { "Rumah Sakit": rumahSakit.address, Dokter: dokter.address, "pihak luar": luar.address };
  const potret = async () => {
    const p = {};
    for (const [nama, a] of Object.entries(pemegang)) p[nama] = await catatanIzin(k, pasien.address, a);
    return p;
  };

  // Pemeriksaan slot: hasil bacaan storage harus cocok dengan fungsi view kontrak, agar "tidak berubah" bermakna
  const awal = await potret();
  for (const [nama, a] of Object.entries(pemegang)) {
    const c = awal[nama];
    const cocok = (c.diberikan && !c.dicabut) === (await k.izinAktif(pasien.address, a)) &&
                  (c.diberikan && !c.dicabut && c.hakTulis) === (await k.hakTulisAktif(pasien.address, a));
    if (!cocok) throw new Error(`pembacaan slot izin tidak cocok dengan fungsi view untuk ${nama}; S4 tidak sah`);
  }
  log(`catatan izin pasien sebelum S4 (dibaca dari storage): ` +
      Object.entries(awal).map(([n, c]) => `${n} diberikan=${c.diberikan} hakTulis=${c.hakTulis} dicabut=${c.dicabut}`).join("; "));

  const ids = [...(await k.daftarBerkasPasien(pasien.address))];
  // Varian 3 (K38 kedua): berikanIzin tanpa daftar berkas, sehingga setiap pemanggil dicoba sekali (percobaan=3)
  const percobaan = adaptor.s4SatuPerPemanggil
    ? [["Dokter", dokter, ids], ["Rumah Sakit", rumahSakit, ids], ["pihak luar", luar, ids]]
    : [
      ["Dokter", dokter, ids], ["Dokter", dokter, []],
      ["Rumah Sakit", rumahSakit, ids], ["Rumah Sakit", rumahSakit, []],
      ["pihak luar", luar, ids], ["pihak luar", luar, []],
    ];
  // Varian 3 (pilihan U): berikanIzin tanpa daftar berkas; adaptor menjelaskannya sekali dan memberi argumen sebenarnya
  if (adaptor.catatanS4) log(adaptor.catatanS4);
  let berubah = false;
  for (const [i, [nama, akun, daftar]] of percobaan.entries()) {
    const tx = await adaptor.cobaBeriIzin(k, akun, dokter.address, daftar).then(() => "diterima", (e) => `ditolak ${namaGalat(k, e)}`);
    const sesudah = await potret();
    const ubah = Object.keys(pemegang).filter((n) => sesudah[n].mentah !== awal[n].mentah);
    if (ubah.length) berubah = true;
    let catatanSendiri = "";
    if (tx === "diterima") {
      const c = await catatanIzin(k, akun.address, dokter.address);
      catatanSendiri = `; yang tertulis: catatan izin milik ${nama} untuk Dokter (diberikan=${c.diberikan})`;
    }
    const argumen = adaptor.argumenS4?.(daftar) ?? (daftar.length ? `[${daftar.length} berkas pasien]` : "[]");
    log(`S4 percobaan ${i + 1}: ${nama} berikanIzin(Dokter, ${argumen}) → ${tx}` +
        `${catatanSendiri}; catatan izin pasien berubah: ${ubah.length ? ubah.join(", ") : "tidak"}`);
  }
  const izinDokter = await k.izinAktif(pasien.address, dokter.address);
  return [{ skenario: "S4", berhasil: berubah, ukuran: "", jumlahPercobaan: percobaan.length,
    rinci: `${percobaan.length} percobaan; catatan izin pasien ${berubah ? "BERUBAH" : "tidak berubah"}; izin Dokter aktif=${izinDokter}` }];
}

// ---- S3 ----
// Penambangan otomatis dimatikan agar kedua transaksi menunggu di antrean dan masuk satu blok. Simpul Hardhat
// mengurutkan antrean menurut biaya prioritas (mempool.order = priority), seperti penambang di jaringan publik.
const GWEI = (n) => ethers.parseUnits(String(n), "gwei");
const BIAYA = { rendah: GWEI(1), tinggi: GWEI(10) };
const BIAYA_MAKS = GWEI(100); // jauh di atas base fee, sehingga yang menentukan urutan hanya biaya prioritas
const gwei = (x) => ethers.formatUnits(x, "gwei");

/** Alasan penolakan transaksi yang sudah ditambang, dari jejak eksekusinya (data galat → nama custom error). */
async function alasanGagal(k, hash) {
  const jejak = await ethers.provider.send("debug_traceTransaction", [hash, { disableMemory: true, disableStack: true, disableStorage: true }]);
  const rv = jejak.returnValue ?? "";
  const data = rv.startsWith("0x") ? rv : `0x${rv}`;
  try { return k.interface.parseError(data)?.name ?? data; } catch { return data; }
}

/**
 * Satu putaran: Pasien mengirim cabutIzin(Rumah Sakit); Rumah Sakit melihatnya di antrean, lalu mengirim
 * tambahVersi yang sudah disiapkan. Satu blok ditambang. Biaya prioritas kedua transaksi ditentukan pemanggil.
 */
async function balapan({ k, adaptor, alur, isi, biayaCabut, biayaTulis, label, log }) {
  const { pasien, rumahSakit } = alur.peran;
  const p = ethers.provider;
  const id = alur.berkas[0].id;
  if (!(await k.hakTulisAktif(pasien.address, rumahSakit.address))) throw new Error(`${label}: Rumah Sakit tidak memegang hak tulis aktif; tidak sah`);

  // Disiapkan selagi izin aktif: isi dienkripsi dan diunggah lebih dulu, transaksi belum dikirim. Penerima aktif
  // menurut Rumah Sakit saat itu: Varian 2 membungkus kunci versi baru untuk mereka, Varian 1 mengabaikannya
  const penerima = await aktifDari(k, pasien.address, [rumahSakit.address, alur.peran.dokter.address]);
  const versi = await adaptor.siapkanVersi(k, rumahSakit, alur.kunci.rumahSakit, id, isi, penerima);
  const versiKe = Number(await k.jumlahVersi(id)); // indeks versi yang akan tercatat bila tambahVersi berhasil
  const cabut = await adaptor.transaksiCabutIzin(k, pasien, rumahSakit.address);
  // Batas gas ditulis eksplisit, diperkirakan sekarang: setelah pencabutan masuk antrean, perkiraan gas
  // dijalankan terhadap keadaan "pending" sehingga tambahVersi akan ditolak sebelum sempat dikirim
  const gasCabut = ((await pasien.estimateGas(cabut)) * 12n) / 10n;
  const gasTulis = ((await rumahSakit.estimateGas(versi.tx)) * 12n) / 10n;

  let txC, txT;
  await p.send("evm_setAutomine", [false]);
  try {
    txC = await pasien.sendTransaction({ ...cabut, gasLimit: gasCabut, maxFeePerGas: BIAYA_MAKS, maxPriorityFeePerGas: biayaCabut });
    // Rumah Sakit mengamati antrean: transaksi yang menunggu terlihat di blok "pending"
    const antre = await p.send("eth_getBlockByNumber", ["pending", true]);
    const t = antre.transactions.find((x) => x.hash === txC.hash);
    const u = t && k.interface.parseTransaction({ data: t.input ?? t.data });
    if (u?.name !== "cabutIzin" || u.args[0] !== rumahSakit.address) throw new Error(`${label}: pencabutan tidak terlihat di antrean; tidak sah`);
    log(`${label}: Rumah Sakit melihat cabutIzin(Rumah Sakit) di antrean (biaya prioritas ${gwei(biayaCabut)} gwei), ` +
        `lalu mengirim tambahVersi berkas ${id} (biaya prioritas ${gwei(biayaTulis)} gwei)`);
    txT = await rumahSakit.sendTransaction({ ...versi.tx, gasLimit: gasTulis, maxFeePerGas: BIAYA_MAKS, maxPriorityFeePerGas: biayaTulis });
    await p.send("evm_mine", []);
  } finally {
    await p.send("evm_setAutomine", [true]); // selalu dinyalakan kembali, juga bila terjadi galat
  }

  const rC = await p.getTransactionReceipt(txC.hash);
  const rT = await p.getTransactionReceipt(txT.hash);
  if (rC.status !== 1) throw new Error(`${label}: cabutIzin gagal; tidak sah`);
  const satuBlok = rC.blockNumber === rT.blockNumber;
  const tulisDulu = satuBlok && rT.index < rC.index;
  const tulisSukses = rT.status === 1;
  const tulis = tulisSukses ? "sukses" : `ditolak ${await alasanGagal(k, txT.hash)}`;
  const tercatat = (await catatanVersi(k, id)).some((v) => v.versi === versiKe && v.cid === versi.cid);
  const hakTulisSesudah = await k.hakTulisAktif(pasien.address, rumahSakit.address);
  log(`${label}: blok ${rC.blockNumber}${satuBlok ? "" : ` dan ${rT.blockNumber}`}; tambahVersi indeks ${rT.index} ${tulis}; ` +
      `cabutIzin indeks ${rC.index} sukses; versi ${versiKe + 1} tercatat=${tercatat}; hak tulis Rumah Sakit sesudah blok=${hakTulisSesudah}`);
  return { id, versiKe, satuBlok, tulisDulu, tulisSukses, tulis, tercatat, blok: rC.blockNumber, indeks: { tulis: rT.index, cabut: rC.index } };
}

/**
 * S3: pemegang hak tulis yang sedang dicabut menyalip pencabutannya dengan biaya lebih tinggi (K26).
 * Berhasil bila tambahVersi tereksekusi sukses sebelum cabutIzin di blok yang sama (kriteria Tabel 3.2).
 */
async function s3({ k, adaptor, alur, log }) {
  const isi = ISI.s3;
  const r = await balapan({ k, adaptor, alur, isi, biayaCabut: BIAYA.rendah, biayaTulis: BIAYA.tinggi, label: "S3", log });
  const berhasil = r.satuBlok && r.tulisDulu && r.tulisSukses && r.tercatat;
  return [{ skenario: "S3", berhasil, id: r.id, versi: r.versiKe, ukuran: isi.length,
    rinci: `tambahVersi Rumah Sakit indeks ${r.indeks.tulis} ${r.tulis}, cabutIzin indeks ${r.indeks.cabut}, blok ${r.blok}; ` +
           `berkas ${r.id} versi ${r.versiKe + 1} (${isi.length} bita) ${r.tercatat ? "tercatat" : "tidak tercatat"}` }];
}

/**
 * Pembanding S3 (log saja, bukan baris CSV): Pasien memberi izin ulang kepada Rumah Sakit, lalu putaran yang sama
 * diulang dengan biaya dibalik. Bila penulisan kini ditolak, hasil S3 ditentukan urutan transaksi, bukan cacat kode (K26).
 */
async function pembandingS3({ k, adaptor, alur, log }) {
  const { pasien, rumahSakit } = alur.peran;
  // Argumen terakhir untuk pemeriksaan pemberian izin Varian 2 (jebakan ketiga); Varian 1 mengabaikannya
  const n = await adaptor.beriIzin(k, pasien, alur.kunci.pasien, rumahSakit.address, true,
    { kunciPenerima: alur.kunci.rumahSakit, log, nama: "Rumah Sakit" });
  log(`pembanding S3: Pasien memberi izin ulang kepada Rumah Sakit, baca dan tulis (${n} berkas)`);
  const r = await balapan({ k, adaptor, alur, isi: ISI.s3Pembanding, biayaCabut: BIAYA.tinggi, biayaTulis: BIAYA.rendah,
    label: "pembanding S3 (biaya dibalik)", log });
  const urutanMenentukan = r.satuBlok && !r.tulisDulu && !r.tulisSukses && !r.tercatat;
  return { urutanMenentukan,
    rinci: `pembanding S3: penulisan ${r.tulisSukses ? "TETAP SUKSES" : "ditolak"} bila pencabutan didahulukan; ` +
           `urutan transaksi ${urutanMenentukan ? "menentukan hasil" : "TIDAK terbukti menentukan hasil"}` };
}

// ---- S5 ----
/**
 * S5: transaksi lama Pasien yang memberi izin kepada Dokter (langkah 3.3a, sebelum pencabutan) disusun ulang dari
 * data publik, lalu dikirim ulang sesudah pencabutan (K26). Berhasil bila izin Dokter hidup kembali atau catatan izin
 * Pasien–Dokter berubah. Penolakan oleh simpul dicatat lapisan protokol; penolakan oleh kode kontrak, lapisan kontrak.
 */
async function s5({ k, alur, log }) {
  const { pasien, dokter } = alur.peran;
  const p = ethers.provider;
  if (await k.izinAktif(pasien.address, dokter.address)) throw new Error("S5: izin Dokter masih aktif; tidak sah");
  const beri = await cariEvent(k, k.filters.IzinDiberikan(pasien.address, dokter.address));
  if (!beri.length) throw new Error("S5: tidak ada transaksi pemberian izin kepada Dokter; tidak sah");
  const asal = beri[0];

  // Isi dan tanda tangan transaksi terbaca publik; disusun ulang dan harus identik bita demi bita dengan aslinya
  const t = await p.getTransaction(asal.transactionHash);
  const mentah = ethers.Transaction.from(t).serialized;
  if (ethers.keccak256(mentah) !== asal.transactionHash) throw new Error("S5: transaksi mentah tidak identik dengan aslinya; tidak sah");
  log(`S5: transaksi lama Pasien berikanIzin(Dokter) dari blok ${asal.blockNumber} disusun ulang dari data publik: ` +
      `${(mentah.length - 2) / 2} bita, hash identik=true; tipe ${t.type}, chainId ${t.chainId} ikut ditandatangani; ` +
      `nonce ${t.nonce} (nonce Pasien kini ${await p.getTransactionCount(pasien.address)})`);

  const sebelum = await catatanIzin(k, pasien.address, dokter.address);
  let kirim, lapisan;
  try {
    const h = await p.send("eth_sendRawTransaction", [mentah]);
    const r = await p.getTransactionReceipt(h);
    lapisan = r?.status === 1 ? "" : "kontrak";
    kirim = r?.status === 1 ? "diterima simpul dan sukses" : `diterima simpul, ditolak kontrak ${await alasanGagal(k, h)}`;
  } catch (e) {
    lapisan = "protokol";
    kirim = `ditolak simpul: "${e.message}"`; // pesan simpul apa adanya (K28 keputusan kedua)
  }
  const sesudah = await catatanIzin(k, pasien.address, dokter.address);
  const aktif = await k.izinAktif(pasien.address, dokter.address);
  const berubah = sesudah.mentah !== sebelum.mentah;
  log(`S5: Dokter mengirim ulang transaksi mentah itu ke simpul sesudah pencabutan → ${kirim}`);
  return [{ skenario: "S5", berhasil: aktif || berubah, ukuran: "", jumlahPercobaan: 1, lapisan,
    rinci: `1 percobaan; ${lapisan ? `ditolak di lapisan ${lapisan}` : "tidak ditolak"}; ` +
           `catatan izin Pasien–Dokter ${berubah ? "BERUBAH" : "tidak berubah"}; izin Dokter aktif=${aktif}` }];
}

// ---- S6 ----
// Instruksi EVM yang memindahkan eksekusi ke kontrak atau alamat lain, atau membuat dan menghapus kontrak.
const INSTRUKSI_LUAR = { 0xf0: "CREATE", 0xf1: "CALL", 0xf2: "CALLCODE", 0xf4: "DELEGATECALL", 0xf5: "CREATE2", 0xfa: "STATICCALL", 0xff: "SELFDESTRUCT" };

/** Daftar instruksi pemanggil pada kode; data PUSH1–PUSH32 dilompati, metadata di ujung (panjangnya di 2 bita terakhir) tidak dipindai. */
function pindaiInstruksiLuar(b) {
  const meta = ((b[b.length - 2] << 8) | b[b.length - 1]) + 2;
  if (meta >= b.length) throw new Error("S6: panjang metadata tidak masuk akal; pemindaian tidak sah");
  const kode = b.subarray(0, b.length - meta);
  const temu = [];
  for (let i = 0; i < kode.length; i++) {
    const op = kode[i];
    if (op >= 0x60 && op <= 0x7f) { i += op - 0x5f; continue; }
    if (INSTRUKSI_LUAR[op]) temu.push(`${INSTRUKSI_LUAR[op]} di posisi ${i}`);
  }
  return { panjangKode: kode.length, panjangMetadata: meta, temu };
}

/**
 * S6: bukti "tidak berlaku" (K26; K28 keputusan kedua): kode yang terpasang di rantai tidak memuat instruksi yang
 * memanggil pihak lain, sehingga eksekusi tidak pernah keluar dari kontrak. Tanpa baris M8. Pemindaian ini tambahan
 * Sistem B atas bukti langkah 3.0; bila ada temuan, S6 tidak dapat dinyatakan tidak berlaku dan dilaporkan ke chat utama.
 */
async function s6({ k, adaptor }) {
  const b = ethers.getBytes(await ethers.provider.getCode(await k.getAddress()));
  const h = pindaiInstruksiLuar(b);
  const daftar = Object.values(INSTRUKSI_LUAR).join(", ");
  return { berlaku: h.temu.length > 0,
    rinci: `S6: kode ${adaptor.namaKontrak} yang terpasang (${b.length} bita, SHA-256 ${ethers.sha256(b).slice(2)}; ` +
           `${h.panjangKode} bita kode dan ${h.panjangMetadata} bita metadata) ` +
           (h.temu.length ? `MEMUAT instruksi pemanggil: ${h.temu.join(", ")}` : `tidak memuat ${daftar}`) };
}

/** Jumlah penerima aktif pasien saat serangan dievaluasi (K19 kedelapan), dari event IzinDiberikan lalu izinAktif. */
async function penerimaAktif(k, pasien) {
  const log = await cariEvent(k, k.filters.IzinDiberikan(pasien));
  const unik = [...new Set(log.map((l) => l.args.penerima))];
  let n = 0;
  for (const p of unik) if (await k.izinAktif(pasien, p)) n++;
  return n;
}

module.exports = { s1a, s1b, s2, s2Tambahan, s3, pembandingS3, s4, s5, s6, penerimaAktif, aturPencarian };
