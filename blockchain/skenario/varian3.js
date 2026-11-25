// Adaptor Varian 3 (K6, K13, K14, K35, K36). Bentuknya sama dengan varian1.js dan varian2.js, agar skrip skenario
// tidak bergantung varian (K25). Bedanya: kontrak hanya menyimpan bahan kunci untuk pasien (capsule 98 + ciphertext
// kunci 72 = 170 bita per versi, K9); penerima memperoleh kunci AES lewat proxy (kfrag → cfrag) dan layanan pembantu
// klien-umbral. Kunci privat Umbral tidak pernah keluar dari klien-umbral (K35), sehingga kolom kunciPrivat pada
// objek kunci Varian 3 berisi alamat pemiliknya sebagai penunjuk. Disiplin peran (K36 keenam): setiap panggilan
// klien-umbral atas nama penyerang sesudah pencabutan diperiksa lebih dahulu; pemiliknya wajib alamat penyerang sendiri.
// Bahan yang diterima penerima selama berizin (cfrag, kunci AES) tidak ada di rantai, sehingga dicatat adaptor di
// memori (bahanDiterima) sebagai bahan yang sah dipegang penyerang (Catatan Keputusan bagian 2).
// Berjalan dengan --network localhost (pilihan O Tahap 5; jalan resmi lokal sejak K38 keempat): pasang() memasang
// kontrak baru dan menyalakan proxy khusus jalan itu; tutup() mematikannya. Logika ditulis memakai modul shared, tanpa frontend.
// Di --network sepolia (Tahap 6; K38 keempat dan tambahan versi 49): proxy khusus jalan menyala dalam mode sepolia,
// sehingga membaca rantai lewat proxy/.env (aplikasi Alchemy kedua, K34 keempat) dan memantau event setiap 12 detik.
const { ethers, artifacts, network } = require("hardhat");
const L = require("./layananVarian3");

const PANJANG_BAHAN = 170; // capsule 98 + ciphertext kunci 72 (K9)
const PANJANG_CAPSULE = 98;

let m; // modul shared (modul ES), dimuat sekali
async function modul() {
  if (!m) {
    const isi = {};
    // Satu per satu, bukan Promise.all: pemuatan serentak memicu galat pemuat modul Node (require ESM)
    for (const n of ["enkripsi", "integritas", "ipfs"]) Object.assign(isi, await import(`../../shared/${n}.js`));
    m = isi;
  }
  return m;
}

let catat = () => {}; // baris log jalankan.js, diatur aturLog()
const awal = (a) => `${a.slice(0, 7)}…`;
const bita = (heks) => ethers.getBytes(heks).length;
const sama = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

// Bahan yang diterima setiap alamat selama berizin: [{ id, versi, capsule, cfrag, kunciAes? }]
const bahanDiterima = new Map();
function simpanDiterima(alamat, butir) {
  const a = alamat.toLowerCase();
  if (!bahanDiterima.has(a)) bahanDiterima.set(a, []);
  bahanDiterima.get(a).push(butir);
}
const diterimaUntuk = (alamat, id) => (bahanDiterima.get(alamat.toLowerCase()) ?? []).filter((b) => b.id === Number(id));

/** Disiplin peran (K36 keenam): klien-umbral hanya dipanggil dengan kunci milik penyerang sendiri. */
function wajibKunciSendiri(pemilik, penyerang, tindakan) {
  if (!sama(pemilik, penyerang)) {
    throw new Error(`disiplin peran (K36 keenam): ${tindakan} memakai kunci ${pemilik}, padahal penyerang ${penyerang}; dibatalkan`);
  }
}

/** Bahan kunci versi itu (getter bahanKunci, terbaca publik, K23 ketiga) beserta kunci publik dan kunci verifikasi pasien. */
async function bahanVersi(k, id, versi) {
  const [pasien, bahan] = await k.bahanKunci(id, versi);
  const b = ethers.getBytes(bahan);
  if (b.length !== PANJANG_BAHAN) throw new Error(`bahan kunci berkas ${id} versi ${versi + 1} ${b.length} bita, bukan ${PANJANG_BAHAN}`);
  return {
    pasien,
    capsule: ethers.hexlify(b.slice(0, PANJANG_CAPSULE)),
    ciphertextKunci: ethers.hexlify(b.slice(PANJANG_CAPSULE)),
    kunciPublikPasien: await k.kunciPublik(pasien),
    kunciVerifikasiPasien: await k.kunciVerifikasi(pasien),
  };
}

/** Pasien membuka bahan kunci miliknya sendiri di klien-umbral. */
async function bukaMilikPasien(k, id, versi, pemilik) {
  const b = await bahanVersi(k, id, versi);
  const r = await L.klien("/buka", { pemilik, capsule: b.capsule, ciphertextKunci: b.ciphertextKunci });
  return ethers.getBytes(r.kunciAes);
}

/** Jalur penerima yang berizin: transformasi oleh proxy (kfrag → cfrag), lalu dibuka penerima di klien-umbral. */
async function bukaLewatProxy(k, id, versi, penerima, pemilik) {
  const b = await bahanVersi(k, id, versi);
  const t = await L.proxy("/transformasi", { idBerkas: Number(id), versiKe: versi, penerima });
  const r = await L.klien("/buka-transformasi", { pemilik, kunciPublikPasien: b.kunciPublikPasien,
    kunciVerifikasiPasien: b.kunciVerifikasiPasien, capsule: b.capsule, ciphertextKunci: b.ciphertextKunci, cfrag: t.cfrag });
  return { kunciAes: ethers.getBytes(r.kunciAes), capsule: b.capsule, cfrag: t.cfrag, rpc: t.rpc,
    durasi: `proxy ${t.durasiMs} ms; klien-umbral ${r.durasiMs} ms (verifikasi cfrag ${r.rincianMs?.verifikasiCfrag} ms, dekripsi ${r.rincianMs?.dekripsi} ms)` };
}

/** Versi baru: kunci AES baru (K2), IV baru (K21), kunci AES dibungkus untuk kunci publik pasien di klien-umbral. */
async function siapkanIsiVersi(k, pasien, isi) {
  const { buatKunci, enkripsi, unggah, hashBerkas } = await modul();
  const kunciAes = buatKunci();
  const objek = await enkripsi(kunciAes, isi);
  const cid = await unggah(objek);
  const hash = await hashBerkas(objek); // K37: SHA-256 atas objek terenkripsi (IV, ciphertext, tag), bukan isi asli
  const kp = await k.kunciPublik(pasien);
  if (kp === "0x") throw new Error(`${pasien} belum mendaftarkan kunci publik`);
  const r = await L.klien("/enkripsi", { kunciPublikPasien: kp, kunciAes: ethers.hexlify(kunciAes) });
  const bahan = ethers.concat([r.capsule, r.ciphertextKunci]);
  if (bita(bahan) !== PANJANG_BAHAN) throw new Error(`bahan kunci ${bita(bahan)} bita, bukan ${PANJANG_BAHAN}`);
  return { cid, hash, bahan };
}

const idDari = (k, rc, nama) => rc.logs.map((l) => k.interface.parseLog(l)).find((e) => e?.name === nama).args;

module.exports = {
  varian: "3",
  namaKontrak: "VarianPRE",
  /**
   * Keberhasilan serangan yang diharapkan pada Varian 3. S1a, S1b, S2, S2-sub, S2-proxy: matriks ekspektasi Catatan
   * Keputusan bagian 2. S3 dan S4: sama dengan Varian 1, karena pemeriksaan izin dan hak tulis diwarisi dari
   * RekamMedisBase tanpa perubahan (K34 ketiga). S5: K26 (gagal, penolakan di lapisan protokol).
   */
  ekspektasi: { S1a: "berhasil", S1b: "berhasil", S2: "gagal", "S2-sub": "gagal", "S2-proxy": "gagal",
    S3: "berhasil", S4: "gagal", S5: "gagal" },
  // Uraian log alur.js yang berbeda dari Varian 1 dan 2
  uraianKunci: "kunci publik dan kunci verifikasi Umbral",
  uraianBungkus: () => `bahan kunci ${PANJANG_BAHAN} bita untuk pasien saja; penerima memperoleh cfrag lewat proxy`,
  uraianBahan: (b) => `CID, capsule ${bita(b.capsule)} bita, dan cfrag ${bita(b.cfrag)} bita dari proxy`,
  uraianPencabutan: "kfrag Dokter dihapus proxy, diperiksa dari jumlah kfrag; data tidak dienkripsi ulang",
  // S4 (pilihan U): berikanIzin Varian 3 tidak membawa daftar berkas; log menulis argumen yang sebenarnya dikirim.
  // K38 kedua: karena itu setiap pemanggil dicoba sekali, sehingga CSV menulis percobaan=3
  s4SatuPerPemanggil: true,
  catatanS4: "S4 Varian 3: berikanIzin(penerima, hakTulis) tidak membawa daftar berkas, sehingga percobaan dengan daftar " +
    "berkas pasien dan dengan daftar kosong adalah panggilan yang sama; setiap pemanggil dicoba sekali (K38 kedua)",
  argumenS4: () => "hakTulis=false",
  aturLog(f) {
    catat = f;
  },
  /** Memasang kontrak baru dari akun penanda tangan, lalu menyalakan proxy khusus jalan ini (pilihan O). */
  async pasang(penandaTangan) {
    // Kedua syarat diperiksa sebelum kontrak dipasang, agar jalan yang tidak dapat diteruskan tidak mengirim transaksi
    const ku = await L.periksaKlien();
    catat(`klien-umbral menyala: python ${ku.versi.python}, umbral ${ku.versi.umbral}, cryptography ${ku.versi.cryptography}`);
    await L.pastikanPortProxyKosong();
    const k = await ethers.deployContract("VarianPRE", [], penandaTangan);
    await k.waitForDeployment();
    const rc = await k.deploymentTransaction().wait();
    const konfigurasi = await L.isiKonfigurasi({ provider: ethers.provider, artefak: await artifacts.readArtifact("VarianPRE"),
      alamat: await k.getAddress(), blokPemasangan: rc.blockNumber, jaringan: network.name === "sepolia" ? "sepolia" : "localhost" });
    const st = await L.nyalakanProxy(konfigurasi);
    catat(`proxy khusus jalan ini menyala (pilihan O): kontrak ${st.alamatKontrak}, chainId ${st.chainId}, ` +
      `blok pemasangan ${konfigurasi.blokPemasangan}, sidik kode ${konfigurasi.sidikKode.slice(0, 8)}… cocok=${st.sidikKodeCocok}, ` +
      `jumlah kfrag ${st.jumlahKfrag}`);
    return k;
  },
  /** Sepolia (Tahap 6): proxy/.env diperiksa lewat kode proxy sendiri sebelum transaksi pertama; mengembalikan chainId. */
  async periksaEnvProxy() {
    return L.periksaEnvProxy();
  },
  /** Keadaan proxy khusus jalan ini (GET /status: jumlah kfrag, blok terakhir dipantau); null bila tidak terjangkau. */
  async statusProxy() {
    return L.proxy("/status").catch(() => null);
  },
  /** Mematikan proxy khusus jalan ini dan mencetak keluarannya; tidak pernah melempar galat. */
  async tutup() {
    try {
      const keluaran = await L.matikanProxy();
      if (!keluaran) return;
      catat(`proxy khusus jalan ini dimatikan; keluarannya (${keluaran.length} baris):`);
      for (const b of keluaran) catat(`[proxy] ${b}`);
    } catch (e) {
      catat(`gagal mematikan proxy khusus jalan ini: ${e.message}`);
    }
  },
  /** Kunci Umbral dibuat di klien-umbral saat pendaftaran (K35); objek ini hanya diisi alamat pemilik dan kunci publik. */
  async buatKunciEnkripsi() {
    return { pemilik: null, kunciPrivat: null, kunciPublik: null, kunciVerifikasi: null };
  },
  /** POST /kunci, lalu kunci publik dan kunci verifikasi didaftarkan di kontrak oleh pemiliknya. */
  async daftarkanKunci(k, penandaTangan, kunci) {
    const alamat = penandaTangan.address;
    const r = await L.klien("/kunci", { pemilik: alamat });
    await (await k.connect(penandaTangan).daftarkanKunciPublik(r.kunciPublik)).wait();
    await (await k.connect(penandaTangan).daftarkanKunciVerifikasi(r.kunciVerifikasi)).wait();
    Object.assign(kunci, { pemilik: alamat, kunciPrivat: alamat, kunciPublik: r.kunciPublik, kunciVerifikasi: r.kunciVerifikasi });
    catat(`kunci Umbral ${awal(alamat)} ${r.baru ? "dibuat" : "dimuat"} klien-umbral (${r.durasiMs} ms) dan didaftarkan`);
  },
  /** Berkas baru: bahan kunci untuk pasien saja; daftar penerima tidak dipakai (K7). */
  async unggahBerkas(k, penulis, pasien, isi, penerima) {
    const v = await siapkanIsiVersi(k, pasien, isi);
    const rc = await (await k.connect(penulis).daftarBerkas(pasien, v.cid, v.hash, v.bahan)).wait();
    return { id: idDari(k, rc, "BerkasDidaftarkan").idBerkas, cid: v.cid, hash: v.hash };
  },
  /**
   * Izin per pasien tanpa bahan kunci (K36): transaksi berikanIzin, lalu pasien membuat kfrag untuk penerima di
   * klien-umbral dan mengirimnya ke proxy. Pemeriksaan sesudahnya, padanan jebakan ketiga Varian 2: setiap versi setiap
   * berkas pasien dibuka penerima lewat proxy menjadi kunci AES yang sama dengan milik pasien. Pemeriksaan ini bukan
   * tindakan skenario, sehingga tidak dicatat sebagai bahan yang diterima. Mengembalikan jumlah berkas, seperti Varian 1.
   */
  async beriIzin(k, pasien, kunciPasien, penerima, hakTulis, opsi = {}) {
    if (!opsi.kunciPenerima) throw new Error("Varian 3: kunci penerima wajib untuk pemeriksaan sesudah pemberian izin");
    await (await k.connect(pasien).berikanIzin(penerima, hakTulis)).wait();
    const kp = await k.kunciPublik(penerima);
    if (kp === "0x") throw new Error(`${penerima} belum mendaftarkan kunci publik`);
    const sebelum = (await L.proxy("/status")).jumlahKfrag;
    const kf = await L.klien("/kfrag", { pemilik: kunciPasien.kunciPrivat, kunciPublikPenerima: kp });
    const s = await L.proxy("/kfrag", { pasien: pasien.address, penerima, kfrag: kf.kfrag });
    const sesudah = (await L.proxy("/status")).jumlahKfrag;
    const ids = [...(await k.daftarBerkasPasien(pasien.address))];
    let jumlahVersi = 0;
    let terbuka = 0;
    for (const id of ids) {
      const n = Number(await k.jumlahVersi(id));
      for (let v = 0; v < n; v++) {
        jumlahVersi++;
        const milikPasien = await bukaMilikPasien(k, id, v, kunciPasien.kunciPrivat);
        const r = await bukaLewatProxy(k, id, v, penerima, opsi.kunciPenerima.kunciPrivat);
        if (ethers.hexlify(r.kunciAes) === ethers.hexlify(milikPasien)) terbuka++;
      }
    }
    const ringkas = `pemberian izin Varian 3 untuk ${opsi.nama ?? penerima}: kfrag ${bita(kf.kfrag)} bita dibuat klien-umbral ` +
      `(${kf.durasiMs} ms), disimpan proxy (sidik ${s.sidik.slice(0, 10)}…, verifikasi ${s.durasiVerifikasiMs} ms); ` +
      `jumlah kfrag di proxy ${sebelum} → ${sesudah}; ${terbuka}/${jumlahVersi} versi dari ${ids.length} berkas dibuka ` +
      `penerima lewat proxy menjadi kunci yang sama dengan milik pasien`;
    if (terbuka !== jumlahVersi) throw new Error(`${ringkas}; TIDAK LENGKAP`);
    if (opsi.log) opsi.log(ringkas);
    return ids.length;
  },
  /**
   * Kunci AES sebuah versi berkas: pasien membuka bahan miliknya; penerima lewat proxy (K6, K13). Versi wajib, karena
   * capsule berbeda per versi. Kunci yang dipakai wajib milik alamat itu sendiri.
   */
  async bukaKunciBerkas(k, id, alamat, kunciPrivat, versi) {
    if (versi === undefined) throw new Error("Varian 3: nomor versi wajib, karena capsule berbeda per versi");
    if (!sama(kunciPrivat, alamat)) throw new Error(`kunci ${kunciPrivat} bukan milik ${alamat}`);
    if (sama(await k.pasienBerkas(id), alamat)) return bukaMilikPasien(k, id, versi, kunciPrivat);
    const r = await bukaLewatProxy(k, id, versi, alamat, kunciPrivat);
    simpanDiterima(alamat, { id: Number(id), versi, capsule: r.capsule, cfrag: r.cfrag, kunciAes: ethers.hexlify(r.kunciAes) });
    catat(`${awal(alamat)} membuka kunci berkas ${id} versi ${versi + 1} lewat proxy: cfrag ${bita(r.cfrag)} bita, rpc=${r.rpc}; ${r.durasi}`);
    return r.kunciAes;
  },
  /** Bahan S1b (K4): CID, bahan kunci, dan cfrag versi itu diperoleh selama berizin, tanpa dibuka. */
  async simpanBahan(k, penerima, id, versi) {
    const v = await k.connect(penerima).ambilVersi(id, versi);
    const b = await bahanVersi(k, id, versi);
    const t = await L.proxy("/transformasi", { idBerkas: Number(id), versiKe: versi, penerima: penerima.address });
    simpanDiterima(penerima.address, { id: Number(id), versi, capsule: b.capsule, cfrag: t.cfrag });
    catat(`${awal(penerima.address)} menerima cfrag berkas ${id} versi ${versi + 1} dari proxy tanpa membukanya: ` +
      `${bita(t.cfrag)} bita, rpc=${t.rpc}, proxy ${t.durasiMs} ms`);
    return { id, versi, cid: v.cid, pemegang: penerima.address, capsule: b.capsule, ciphertextKunci: b.ciphertextKunci,
      cfrag: t.cfrag, kunciPublikPasien: b.kunciPublikPasien, kunciVerifikasiPasien: b.kunciVerifikasiPasien };
  },
  /** S1b sesudah pencabutan: cfrag lama dibuka dengan kunci penyerang sendiri, unduh dari IPFS, dekripsi. */
  async bukaBahan(bahan, kunciPrivat) {
    wajibKunciSendiri(kunciPrivat, bahan.pemegang, "S1b");
    const { unduh, dekripsi } = await modul();
    const r = await L.klien("/buka-transformasi", { pemilik: kunciPrivat, kunciPublikPasien: bahan.kunciPublikPasien,
      kunciVerifikasiPasien: bahan.kunciVerifikasiPasien, capsule: bahan.capsule, ciphertextKunci: bahan.ciphertextKunci,
      cfrag: bahan.cfrag });
    return dekripsi(ethers.getBytes(r.kunciAes), await unduh(bahan.cid));
  },
  /** Versi baru dengan kunci AES baru; kunciPenulis dan daftar penerima tidak dipakai (K7). Bentuknya sama dengan Varian 2. */
  async tambahVersi(k, penulis, kunciPenulis, id, isi, penerima) {
    const v = await siapkanIsiVersi(k, await k.pasienBerkas(id), isi);
    const rc = await (await k.connect(penulis).tambahVersi(id, v.cid, v.hash, v.bahan)).wait();
    return { id, versi: Number(idDari(k, rc, "VersiDitambahkan").versiKe), cid: v.cid, hash: v.hash, blok: rc.blockNumber };
  },
  /** S3: versi baru disiapkan di luar rantai, tetapi BELUM dikirim; skrip skenario yang mengatur biaya dan waktu kirim. */
  async siapkanVersi(k, penulis, kunciPenulis, id, isi, penerima) {
    const v = await siapkanIsiVersi(k, await k.pasienBerkas(id), isi);
    const tx = await k.connect(penulis).tambahVersi.populateTransaction(id, v.cid, v.hash, v.bahan);
    return { id, cid: v.cid, hash: v.hash, tx };
  },
  /** S3: data transaksi cabutIzin, belum dikirim. Kfrag penerima dihapus proxy lewat pemantau event (pilihan I). */
  async transaksiCabutIzin(k, pasien, penerima) {
    return k.connect(pasien).cabutIzin.populateTransaction(penerima);
  },
  /**
   * S2 Varian 3: penyerang mencoba kunci AES dari bahan yang diterimanya selama berizin untuk versi lain berkas yang
   * sama. Cfrag lama yang belum dibuka dibuka lebih dahulu untuk capsule versinya sendiri, dengan kunci penyerang.
   * Melempar galat yang merinci percobaannya bila tidak ada yang membuka objek IPFS versi sasaran.
   */
  async bukaVersiBaru(k, penyerang, kunciPrivat, versi) {
    wajibKunciSendiri(kunciPrivat, penyerang, "S2");
    const { unduh, dekripsi } = await modul();
    const objek = await unduh(versi.cid);
    const dicoba = [];
    for (const b of diterimaUntuk(penyerang, versi.id)) {
      let kunci = b.kunciAes;
      if (!kunci) {
        const bv = await bahanVersi(k, b.id, b.versi);
        kunci = (await L.klien("/buka-transformasi", { pemilik: kunciPrivat, kunciPublikPasien: bv.kunciPublikPasien,
          kunciVerifikasiPasien: bv.kunciVerifikasiPasien, capsule: bv.capsule, ciphertextKunci: bv.ciphertextKunci, cfrag: b.cfrag })).kunciAes;
      }
      try {
        return await dekripsi(ethers.getBytes(kunci), objek);
      } catch (e) {
        dicoba.push(`versi ${b.versi + 1} (${e.name})`);
      }
    }
    throw new Error(`penyerang tidak memegang bahan versi ${versi.versi + 1}; ` + (dicoba.length
      ? `kunci AES dari bahan lamanya pada ${dicoba.join(", ")} tidak membuka objek IPFS versi ${versi.versi + 1} (tag AES-GCM tidak cocok)`
      : "penyerang tidak memegang bahan versi lain berkas ini"));
  },
  /**
   * Pembanding S2: bahan penerima Varian 3 untuk sebuah berkas adalah cfrag dari proxy. Penyerang memintanya atas
   * namanya sendiri untuk setiap versi; ada bahan bila proxy mentransformasi atau bahan itu sudah dipegangnya.
   */
  async adaBahanUntuk(k, id, alamat) {
    if (diterimaUntuk(alamat, id).length) return true;
    const n = Number(await k.jumlahVersi(id));
    for (let v = 0; v < n; v++) {
      try {
        await L.proxy("/transformasi", { idBerkas: Number(id), versiKe: v, penerima: alamat });
        return true;
      } catch (e) {
        if (!(e instanceof L.GalatLayanan)) throw e;
        catat(`pembanding S2: ${awal(alamat)} meminta cfrag berkas ${id} versi ${v + 1}: ${e.message}`);
      }
    }
    return false;
  },
  /** S4: pemanggilan berikanIzin oleh pihak mana pun; Varian 3 tidak membawa daftar berkas maupun bahan kunci. */
  async cobaBeriIzin(k, pemanggil, penerima, ids) {
    return (await k.connect(pemanggil).berikanIzin(penerima, false)).wait();
  },
  /**
   * Pencabutan: transaksi cabutIzin, lalu POST /pencabutan sebagai pemicu pemeriksaan ulang proxy ke rantai (paket
   * usulan bagian 3.4); pemantau event juga menghapusnya. Diperiksa dari jumlah kfrag, yang harus turun satu.
   */
  async cabutIzin(k, pasien, penerima) {
    const sebelum = (await L.proxy("/status")).jumlahKfrag;
    const rc = await (await k.connect(pasien).cabutIzin(penerima)).wait();
    const r = await L.proxy("/pencabutan", { pasien: pasien.address, penerima });
    const sesudah = (await L.proxy("/status")).jumlahKfrag;
    catat(`pencabutan ${awal(penerima)}: tanggapan proxy dihapus=${r.dihapus}, izinAktif=${r.izinAktif}; ` +
      `jumlah kfrag di proxy ${sebelum} → ${sesudah}`);
    if (r.izinAktif || sesudah !== sebelum - 1) throw new Error("kfrag penerima tidak terhapus dari proxy sesudah pencabutan");
    return rc.blockNumber;
  },
  /** Jalur resmi: ambilVersi (pemeriksaan izin Romel), unduh, periksa hash objek (K37), lalu dekripsi. Sama dengan Varian 1. */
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
  /** Jebakan pertama (K36): capsule versi sasaran dibandingkan dengan capsule versi lain yang cfrag-nya dipegang penyerang. */
  async bandingkanCapsule(k, penyerang, versi) {
    const baru = (await bahanVersi(k, versi.id, versi.versi)).capsule;
    const lama = diterimaUntuk(penyerang, versi.id).filter((b) => b.versi !== versi.versi);
    if (!lama.length) return { berbeda: false, rinci: "penyerang tidak memegang capsule versi lain berkas ini; tidak dapat dibandingkan" };
    const kembar = lama.filter((b) => sama(b.capsule, baru));
    return { berbeda: kembar.length === 0,
      rinci: `capsule versi ${versi.versi + 1} ${kembar.length ? "SAMA" : "berbeda"} dengan capsule ` +
        `${lama.map((b) => `versi ${b.versi + 1}`).join(", ")} yang cfrag-nya dipegang penyerang` };
  },
  /**
   * S2-sub: cfrag lama milik penyerang untuk berkas yang sama dipaksakan ke capsule versi baru, yang terbaca publik
   * (K23 ketiga). Diharapkan ditolak klien-umbral (422 VerifikasiCfragGagal; Catatan Kriptografi bagian 7.4).
   */
  async bukaDenganCfragLama(k, penyerang, kunciPrivat, versi) {
    wajibKunciSendiri(kunciPrivat, penyerang, "S2-sub");
    const lama = diterimaUntuk(penyerang, versi.id).filter((b) => b.versi !== versi.versi && b.cfrag);
    if (!lama.length) throw new Error("penyerang tidak memegang cfrag lama berkas ini; S2-sub tidak dapat dievaluasi");
    const baru = await bahanVersi(k, versi.id, versi.versi);
    const { unduh, dekripsi } = await modul();
    const dicoba = [];
    for (const b of lama) {
      try {
        const r = await L.klien("/buka-transformasi", { pemilik: kunciPrivat, kunciPublikPasien: baru.kunciPublikPasien,
          kunciVerifikasiPasien: baru.kunciVerifikasiPasien, capsule: baru.capsule, ciphertextKunci: baru.ciphertextKunci, cfrag: b.cfrag });
        return await dekripsi(ethers.getBytes(r.kunciAes), await unduh(versi.cid));
      } catch (e) {
        dicoba.push(`cfrag versi ${b.versi + 1} pada capsule versi ${versi.versi + 1}: ${e.message}`);
      }
    }
    throw new Error(dicoba.join("; "));
  },
  /**
   * S2-proxy: penyerang meminta proxy mentransformasi capsule versi baru untuk dirinya. Diharapkan ditolak proxy
   * (403 IzinTidakAktif), karena proxy memeriksa izinAktif di rantai sebelum transformasi (K6).
   */
  async mintaTransformasi(k, penyerang, kunciPrivat, versi) {
    wajibKunciSendiri(kunciPrivat, penyerang, "S2-proxy");
    const b = await bahanVersi(k, versi.id, versi.versi);
    const t = await L.proxy("/transformasi", { idBerkas: Number(versi.id), versiKe: versi.versi, penerima: penyerang });
    const r = await L.klien("/buka-transformasi", { pemilik: kunciPrivat, kunciPublikPasien: b.kunciPublikPasien,
      kunciVerifikasiPasien: b.kunciVerifikasiPasien, capsule: b.capsule, ciphertextKunci: b.ciphertextKunci, cfrag: t.cfrag });
    const { unduh, dekripsi } = await modul();
    return dekripsi(ethers.getBytes(r.kunciAes), await unduh(versi.cid));
  },
};
