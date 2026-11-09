// Adaptor Varian 2 (K3, K11, K14, K17 keenam). Bentuknya sama dengan varian1.js, agar skrip skenario tidak
// bergantung varian (K25). Bedanya: kunci AES baru pada setiap versi, dibungkus hanya untuk pasien dan penerima yang
// aktif saat versi ditulis; pemberian izin membungkus ulang setiap versi setiap berkas pasien (K17 keenam).
// Logika ditulis memakai modul shared, tanpa mengimpor dari frontend. Kontrak tidak menyimpan daftar penerima
// (K34 keenam), sehingga daftar penerima aktif diberikan penulis.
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

/** Versi baru: kunci AES baru (K3), IV baru (K21), dibungkus untuk pasien berkas dan setiap penerima yang diberikan. */
async function siapkanIsiVersi(k, id, isi, penerima) {
  if (!Array.isArray(penerima)) throw new Error("Varian 2: daftar penerima aktif wajib diberikan penulis");
  const { buatKunci, enkripsi, unggah, hashBerkas } = await modul();
  const kunciAes = buatKunci();
  const objek = await enkripsi(kunciAes, isi);
  const cid = await unggah(objek);
  const hash = await hashBerkas(objek); // K37: SHA-256 atas objek terenkripsi (IV, ciphertext, tag), bukan isi asli
  const bp = await bungkusUntuk(k, await k.pasienBerkas(id), kunciAes);
  const bPenerima = [];
  for (const p of penerima) bPenerima.push(await bungkusUntuk(k, p, kunciAes));
  return { cid, hash, bp, bPenerima };
}

module.exports = {
  varian: "2",
  namaKontrak: "VarianRotasiKunci",

  /**
   * Keberhasilan serangan yang diharapkan pada Varian 2. S1a, S1b, S2: matriks ekspektasi Catatan Keputusan bagian 2.
   * S3 dan S4: sama dengan Varian 1, karena pemeriksaan izin dan hak tulis diwarisi dari RekamMedisBase tanpa
   * perubahan (K34 ketiga: tanpa perbaikan kode). S5: K26 (gagal, penolakan di lapisan protokol).
   */
  ekspektasi: { S1a: "berhasil", S1b: "berhasil", S2: "gagal", S3: "berhasil", S4: "gagal", S5: "gagal" },

  /** Memasang kontrak baru dari akun penanda tangan yang diberikan. */
  async pasang(penandaTangan) {
    const k = await ethers.deployContract("VarianRotasiKunci", [], penandaTangan);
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

  /** Berkas baru: kunci AES baru, dibungkus untuk pasien dan setiap penerima yang diberikan (K9). Sama dengan Varian 1. */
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

  /**
   * Izin per pasien (K17 kelima): pasien membuka bungkusannya untuk SETIAP VERSI setiap berkas, lalu membungkus ulang
   * untuk penerima (K17 keenam), dalam satu transaksi. Mengembalikan jumlah berkas, seperti Varian 1.
   * Jebakan ketiga (Rencana Tahap 5): kontrak tidak memeriksa kelengkapan bungkusan (Catatan Pengerjaan Tahap 5
   * bagian 8.3 pilihan 1), sehingga skrip yang memeriksa. Sebelum transaksi: setiap versi setiap berkas tepat satu
   * bungkusan. Sesudah transaksi: setiap bungkusan tersimpan di kontrak dan dibuka penerima menjadi kunci yang sama
   * dengan milik pasien. opsi.kunciPenerima wajib; opsi.log dan opsi.nama untuk baris log. Varian 1 mengabaikan opsi.
   */
  async beriIzin(k, pasien, kunciPasien, penerima, hakTulis, opsi = {}) {
    if (!opsi.kunciPenerima) throw new Error("Varian 2: kunci penerima wajib untuk pemeriksaan sesudah pemberian izin (jebakan ketiga)");
    const { buka } = await modul();
    const ids = [...(await k.daftarBerkasPasien(pasien.address))];
    const daftarId = [];
    const daftarVersi = [];
    const bd = [];
    const kunciPasienPerVersi = [];
    let jumlahVersi = 0;
    for (const id of ids) {
      const n = Number(await k.jumlahVersi(id));
      jumlahVersi += n;
      for (let v = 0; v < n; v++) {
        const kunciAes = await buka(kunciPasien.kunciPrivat, ethers.getBytes(await k.bungkusan(id, v, pasien.address)));
        daftarId.push(id);
        daftarVersi.push(v);
        kunciPasienPerVersi.push(kunciAes);
        bd.push(await bungkusUntuk(k, penerima, kunciAes));
      }
    }

    // Sebelum transaksi: jumlah bungkusan = jumlah seluruh versi, dan tidak ada pasangan (berkas, versi) yang ganda
    const pasangan = new Set(daftarId.map((id, i) => `${id}:${daftarVersi[i]}`));
    if (bd.length !== jumlahVersi || pasangan.size !== jumlahVersi) {
      throw new Error(`Varian 2: ${bd.length} bungkusan untuk ${pasangan.size} pasangan berkas–versi, padahal ada ${jumlahVersi} versi; transaksi tidak dikirim`);
    }

    await (await k.connect(pasien).berikanIzin(penerima, hakTulis, daftarId, daftarVersi, bd)).wait();

    // Sesudah transaksi: tersimpan apa adanya, lalu dibuka dengan kunci privat penerima
    let tersimpan = 0;
    let terbuka = 0;
    for (let i = 0; i < bd.length; i++) {
      const b = ethers.getBytes(await k.bungkusan(daftarId[i], daftarVersi[i], penerima));
      if (ethers.hexlify(b) !== ethers.hexlify(bd[i])) continue;
      tersimpan++;
      let kunciAes;
      try {
        kunciAes = await buka(opsi.kunciPenerima.kunciPrivat, b);
      } catch {
        continue; // gagal dibuka dengan kunci privat penerima: dihitung tidak terbuka
      }
      if (ethers.hexlify(kunciAes) === ethers.hexlify(kunciPasienPerVersi[i])) terbuka++;
    }
    const ringkas = `pemeriksaan pemberian izin Varian 2 untuk ${opsi.nama ?? penerima}: ${bd.length} bungkusan untuk ` +
      `${jumlahVersi} versi dari ${ids.length} berkas; tersimpan di kontrak ${tersimpan}/${bd.length}; ` +
      `dibuka penerima menjadi kunci yang sama dengan milik pasien ${terbuka}/${bd.length}`;
    if (tersimpan !== bd.length || terbuka !== bd.length) throw new Error(`${ringkas}; TIDAK LENGKAP`);
    if (opsi.log) opsi.log(ringkas);
    return ids.length;
  },

  /** Kunci AES sebuah versi berkas, dibuka dari bungkusan milik alamat itu di kontrak. Versi wajib (kunci per versi). */
  async bukaKunciBerkas(k, id, alamat, kunciPrivat, versi) {
    if (versi === undefined) throw new Error("Varian 2: nomor versi wajib, karena kunci berbeda per versi");
    const b = await k.bungkusan(id, versi, alamat);
    if (b === "0x") throw new Error(`tidak ada bungkusan berkas ${id} versi ${versi + 1} untuk ${alamat}`);
    return (await modul()).buka(kunciPrivat, ethers.getBytes(b));
  },

  /** Bahan S1b (K4): CID dan bungkusan versi itu disimpan selama berizin, tanpa dibuka. */
  async simpanBahan(k, penerima, id, versi) {
    const v = await k.connect(penerima).ambilVersi(id, versi);
    return { id, versi, cid: v.cid, bungkusan: ethers.getBytes(await k.bungkusan(id, versi, penerima.address)) };
  },

  /** Membuka bahan S1b dengan kunci privat penerima: bungkusan lama, unduh dari IPFS, dekripsi. Sama dengan Varian 1. */
  async bukaBahan(bahan, kunciPrivat) {
    const { buka, unduh, dekripsi } = await modul();
    const kunciAes = await buka(kunciPrivat, bahan.bungkusan);
    return dekripsi(kunciAes, await unduh(bahan.cid));
  },

  /**
   * Versi baru dengan kunci baru (K3), dibungkus untuk pasien dan `penerima` (penerima aktif menurut penulis).
   * kunciPenulis tidak dipakai: penulis tidak memerlukan kunci versi lama. Parameter dipertahankan agar bentuknya sama.
   */
  async tambahVersi(k, penulis, kunciPenulis, id, isi, penerima) {
    const v = await siapkanIsiVersi(k, id, isi, penerima);
    const rc = await (await k.connect(penulis).tambahVersi(id, v.cid, v.hash, v.bp, penerima, v.bPenerima)).wait();
    const ev = rc.logs.map((l) => k.interface.parseLog(l)).find((e) => e?.name === "VersiDitambahkan");
    return { id, versi: Number(ev.args.versiKe), cid: v.cid, hash: v.hash, blok: rc.blockNumber };
  },

  /**
   * S3: versi baru disiapkan di luar rantai (kunci baru, dibungkus untuk pasien dan `penerima`), tetapi BELUM dikirim.
   * Mengembalikan data transaksi tambahVersi, agar skrip skenario yang mengatur biaya, batas gas, dan waktu kirim.
   */
  async siapkanVersi(k, penulis, kunciPenulis, id, isi, penerima) {
    const v = await siapkanIsiVersi(k, id, isi, penerima);
    const tx = await k.connect(penulis).tambahVersi.populateTransaction(id, v.cid, v.hash, v.bp, penerima, v.bPenerima);
    return { id, cid: v.cid, hash: v.hash, tx };
  },

  /** S3: data transaksi cabutIzin, belum dikirim. */
  async transaksiCabutIzin(k, pasien, penerima) {
    return k.connect(pasien).cabutIzin.populateTransaction(penerima);
  },

  /**
   * S2 Varian 2: penyerang mencoba bungkusan miliknya untuk versi sasaran, lalu kunci dari setiap bungkusan miliknya
   * pada versi lain berkas yang sama (terbaca publik, K23 ketiga). Kunci berkas lain tidak dicoba, karena setiap kunci
   * dibuat acak dan terpisah (K2). Melempar galat yang merinci percobaannya bila tidak ada yang membuka objek IPFS.
   */
  async bukaVersiBaru(k, penyerang, kunciPrivat, versi) {
    const { buka, unduh, dekripsi } = await modul();
    const objek = await unduh(versi.cid);
    const sendiri = await k.bungkusan(versi.id, versi.versi, penyerang);
    if (sendiri !== "0x") return dekripsi(await buka(kunciPrivat, ethers.getBytes(sendiri)), objek);
    const dicoba = [];
    const n = Number(await k.jumlahVersi(versi.id));
    for (let v = 0; v < n; v++) {
      if (v === versi.versi) continue;
      const lama = await k.bungkusan(versi.id, v, penyerang);
      if (lama === "0x") continue;
      try {
        return await dekripsi(await buka(kunciPrivat, ethers.getBytes(lama)), objek);
      } catch (e) {
        dicoba.push(`versi ${v + 1} (${e.name})`);
      }
    }
    throw new Error(`tidak ada bungkusan versi ${versi.versi + 1} untuk penyerang; ` + (dicoba.length
      ? `kunci dari bungkusan miliknya pada ${dicoba.join(", ")} tidak membuka objek IPFS versi ${versi.versi + 1} (tag AES-GCM tidak cocok)`
      : "penyerang tidak memegang bungkusan versi lain berkas ini"));
  },

  /** Pembanding S2: apakah ada bahan kunci untuk alamat itu pada versi mana pun sebuah berkas (Varian 2: bungkusan per versi). */
  async adaBahanUntuk(k, id, alamat) {
    const n = Number(await k.jumlahVersi(id));
    for (let v = 0; v < n; v++) if ((await k.bungkusan(id, v, alamat)) !== "0x") return true;
    return false;
  },

  /** S4: pemanggilan berikanIzin oleh pihak mana pun, dengan bungkusan acak 129 bita untuk versi 1 setiap berkas yang disebut. */
  async cobaBeriIzin(k, pemanggil, penerima, ids) {
    const acak = ids.map(() => ethers.randomBytes(129));
    return (await k.connect(pemanggil).berikanIzin(penerima, false, ids, ids.map(() => 0), acak)).wait();
  },

  /** Pencabutan: penanda saja, sama dengan Varian 1; efek kriptografisnya baru ada pada versi berikutnya (kunci baru). */
  async cabutIzin(k, pasien, penerima) {
    const rc = await (await k.connect(pasien).cabutIzin(penerima)).wait();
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
};
