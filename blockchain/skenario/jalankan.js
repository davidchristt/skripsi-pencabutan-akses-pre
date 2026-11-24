// Titik masuk skrip skenario (Tahap 3, 4, dan 6). Persiapan alur, lalu S1a dan S1b (3.4), S2 (3.5), S4 (3.6), S3 (3.7), S5 dan S6 (3.8).
// Jalankan dari folder blockchain, simpul IPFS menyala:  npx hardhat run skenario/jalankan.js
// Tanpa --network: jaringan Hardhat dalam proses, rantai baru setiap kali; simpul demonstrasi tidak tersentuh.
// Dua mode. Tanpa JALAN_RESMI: mode pengembangan, CSV ke folder percobaan. Dengan JALAN_RESMI bernilai 1, 2, atau 3
// (di cmd: set JALAN_RESMI=1): jalan pemeriksaan resmi ke-n (K26); CSV dan log terminal ke results/ (K28).
// Sepolia (4.6): npx hardhat run --network sepolia skenario/jalankan.js dengan JALAN_RESMI=1 saja. Hanya persiapan
// alur, S1a, S1b, S2, dan pembanding S2 (K25); biaya, pembatalan, jalan ulang, dan batas keras menurut K31 versi 37.
// Varian dipilih dengan VARIAN (di cmd: set VARIAN=2; kosongkan dengan set VARIAN=); tanpa VARIAN: Varian 1.
// Jalan resmi lokal (K38 keempat): Varian 1 dan 2 di jaringan dalam proses; Varian 3 dengan --network localhost (simpul
// npx hardhat node), karena proxy Python tidak dapat menjangkau jaringan Hardhat dalam proses (K34 keempat), dan dimulai
// dari simpul baru agar alamat kontrak sama antarjalan (K38 tambahan versi 49). Jalan resmi Varian 1 dan 2 di localhost
// tetap ditolak (pilihan Q Tahap 5). Adaptor Varian 3 memasang kontrak baru dan menyalakan proxy khusus jalan itu, lalu
// mematikannya di akhir. Setiap baris CSV yang ditulis di localhost diberi simpul=localhost (K38 tambahan versi 49).
// Sepolia Varian 2 dan 3 ditolak sampai parameter Tahap 6 per varian dan per mode disahkan chat utama (K38 tambahan
// versi 49); modul 4.6 (sepolia46.js) hanya untuk Varian 1 dan tidak diubah.
const fs = require("fs");
const path = require("path");
const util = require("util");
const { execFileSync } = require("child_process");
const { ethers, network, artifacts } = require("hardhat");
const { kenaliJaringan } = require("./jaringan");
const { ambilPeran, ambilPihakLuar } = require("./peran");
const { siapkanAlur, siapkanS2 } = require("./alur");
const { s1a, s1b, s2, s2Tambahan, s3, pembandingS3, s4, s5, s6, penerimaAktif, aturPencarian } = require("./serangan");
const s46 = require("./sepolia46");

// Adaptor dipilih dari VARIAN; nilai kosong berarti Varian 1, sehingga perintah Tahap 3–4 tetap berlaku apa adanya
const ADAPTOR = { 1: "./varian1", 2: "./varian2", 3: "./varian3" };
const pilihanVarian = (process.env.VARIAN ?? "").trim() || "1";
if (!ADAPTOR[pilihanVarian]) throw new Error(`VARIAN harus 1, 2, atau 3, bukan "${pilihanVarian}"`);
const adaptor = require(ADAPTOR[pilihanVarian]);

const AKAR_REPO = path.join(__dirname, "../..");
// Keluaran jalan pengembangan tidak di-commit (K26), sehingga disimpan di luar repositori
const FOLDER_PENGEMBANGAN = path.join(__dirname, "../../../percobaan/tahap3-skenario");
// Log kerja jalan resmi, ditulis selama jalan; disalin ke results/ hanya bila jalan selesai tanpa galat
const FOLDER_KERJA_RESMI = path.join(__dirname, "../../../percobaan/tahap4-skenario");
// Jalur yang menentukan hasil jalan; jalan resmi ditolak bila ada perubahan belum di-commit di sini
const JALUR_DIPERIKSA = ["blockchain/skenario", "blockchain/contracts", "blockchain/hardhat.config.js",
  "blockchain/package.json", "blockchain/package-lock.json", "shared", "testdata/skenario",
  // Varian 3: kode layanan yang berjalan selama jalan (K38 tambahan versi 49). Isi yang diabaikan Git (kfrag, kunci,
  // lingkungan virtual) tidak ikut, karena git status tidak menelusuri jalur yang diabaikan
  ...(adaptor.varian === "3" ? ["proxy", "klien-umbral"] : [])];

// nomor dipakai sebagai nomor_pengulangan: 1 pada mode pengembangan, n pada jalan resmi ke-n
function bacaMode() {
  const nilai = (process.env.JALAN_RESMI ?? "").trim();
  if (nilai === "") return { resmi: false, nomor: 1 };
  if (!/^[123]$/.test(nilai)) throw new Error(`JALAN_RESMI harus 1, 2, atau 3, bukan "${nilai}"`);
  return { resmi: true, nomor: Number(nilai) };
}

const git = (...arg) => execFileSync("git", arg, { cwd: AKAR_REPO, encoding: "utf8" }).trim();
const relatif = (b) => path.relative(AKAR_REPO, b).split(path.sep).join("/");
const stempel = () => new Date().toISOString().replace(/[:.]/g, "-");

// Syarat jalan resmi: jalur yang menentukan hasil sudah di-commit, sehingga commit mewakili kode yang dijalankan
function periksaCommit() {
  const perubahan = git("status", "--porcelain", "--untracked-files=all", "--", ...JALUR_DIPERIKSA);
  if (perubahan) throw new Error(`jalan resmi ditolak: ada perubahan belum di-commit\n${perubahan}`);
  return git("rev-parse", "HEAD");
}

// Tampilan log: judul per langkah, baris rinci menjorok, baris KESIMPULAN ditandai ">>".
// Hanya tata letak; isi setiap baris tidak berubah. Pada jalan resmi setiap baris juga ditulis ke berkas log saat tercetak.
let berkasLog = null;
let sensor = (t) => t; // di Sepolia: URL RPC dan kunci privat diganti [RAHASIA] (rancangan butir 9)
function cetak(teks) {
  const t = sensor(teks);
  console.log(t);
  if (berkasLog) fs.appendFileSync(berkasLog, `${t}\n`);
}
const judul = (t) => cetak(`\n=== ${t} ===`);
const subjudul = (t) => cetak(`  --- ${t} ---`);
const log = (s) => cetak(s.startsWith("KESIMPULAN") ? `  >> ${s}` : `     ${s}`);

const awal = (a) => `${a.slice(0, 7)}…`;

/**
 * Pemeriksaan awal jalan resmi Sepolia (K31 versi 37 dan 38), sebelum transaksi pertama: biaya dari jenis jalan tidak
 * dipakai sebelumnya, IPFS, nonce tertunda, bukti pendanaan di rantai, batas keras 0,01, harga gas, riwayat tip, dan
 * saldo. Mengembalikan peran yang dibungkus PintuSepolia, sehingga setiap transaksi alur lewat satu pintu.
 */
async function persiapanSepolia(peran) {
  judul("Pemeriksaan awal Sepolia (K31 versi 37 dan 38)");
  const p = ethers.provider;
  const kd = s46.keadaanJalan(AKAR_REPO);
  for (const x of kd.berkas) log(`jalan tidak dipakai sebelumnya: ${relatif(x.berkas)} (jenis penghentian: ${x.jenis})`);
  log(`percobaan ke-${kd.percobaan}; jalan tidak dipakai sebelumnya: ${kd.berkas.length} (lokal ${kd.lokal}, tertunda ${kd.tertunda})`);
  if (kd.tolak) throw new Error(`jalan ditolak: ${kd.tolak}`);
  const status = kd.status;
  const biaya = s46.BIAYA[status];
  log(`jalan ini: ${s46.uraianBiaya(status)}`);
  log(`penyedia RPC: ${new URL(network.config.url).host}; biaya setiap transaksi: tip ${s46.gw(biaya.tip)} gwei, ` +
      `maxFeePerGas ${s46.gw(biaya.maks)} gwei`);
  log(`akun: Pasien ${awal(peran.pasien.address)}, Rumah Sakit ${awal(peran.rumahSakit.address)}, Dokter ${awal(peran.dokter.address)}`);

  // IPFS dipakai sejak unggahan berkas 1; diperiksa sebelum transaksi pertama (K31 versi 38)
  const ipfs = await s46.periksaIpfs();
  log(`IPFS: objek uji ${ipfs.bita} bita diunggah dan diunduh utuh (CID ${ipfs.cid})`);

  const alamat = { pasien: peran.pasien.address, rumahSakit: peran.rumahSakit.address, dokter: peran.dokter.address };

  // Tidak boleh ada nonce yang masih tertunda (mis. pembatalan yang belum tuntas): jalan baru akan tertahan di belakangnya
  for (const [n, x] of Object.entries(await s46.nonceTertunda(p, alamat))) {
    log(`nonce ${s46.NAMA_PERAN[n]}: latest ${x.latest}, pending ${x.pending}`);
    if (x.pending !== x.latest) throw new Error(`jalan ditolak: ${s46.NAMA_PERAN[n]} masih punya transaksi tertunda; laporkan ke chat utama`);
  }

  // Bukti pendanaan di rantai (penanda di log: "hash ", bukan "hash=", agar tidak terbaca sebagai transaksi jalan)
  const pendanaan = await s46.periksaPendanaan(p, AKAR_REPO, alamat);
  for (const n of ["1", "2"]) {
    const x = pendanaan[n];
    if (!x.ok) throw new Error(`jalan ditolak: transfer pendanaan ${n}: ${x.alasan}`);
    log(`transfer pendanaan ${n}: hash ${x.t.hash} blok ${x.t.blok}, ${x.nilai} SepoliaETH ke ${awal(alamat[x.ke])}, ` +
        `gas ${x.t.gas}, biaya ${s46.eth(x.t.biaya)}${n === "1" ? " (di luar batas keras, K31 versi 37)" : ""}`);
  }

  // Batas keras 0,01 untuk seluruh 4.6: transfer 2, jalan yang tidak dipakai beserta pembatalannya, dan jalan ini
  const { terpakai, rincian } = await s46.hitungTerpakai(p, pendanaan, kd.berkas.map((x) => x.berkas));
  const terburuk = s46.GAS_SIMULASI_TOTAL * biaya.maks;
  log(`batas keras: terpakai ${s46.eth(terpakai)} (${rincian.join("; ")}); jalan ini paling banyak ± ${s46.eth(terburuk)} ` +
      `(${s46.GAS_SIMULASI_TOTAL} gas simulasi × ${s46.gw(biaya.maks)} gwei); batas ${s46.eth(s46.BATAS_KERAS)} SepoliaETH`);
  if (terpakai + terburuk > s46.BATAS_KERAS) {
    throw new s46.GalatBatasKeras("jalan ditolak: terpakai ditambah perkiraan terburuk jalan ini melampaui batas keras; laporkan ke chat utama");
  }

  // Harga: base fee + tip tidak boleh melampaui maxFeePerGas; bila melampaui, 4.6 ditunda (K31)
  const blok = await p.getBlock("latest");
  const harga = blok.baseFeePerGas + biaya.tip;
  log(`harga gas blok ${blok.number}: base fee ${s46.gw(blok.baseFeePerGas)} + tip ${s46.gw(biaya.tip)} = ${s46.gw(harga)} gwei; ` +
      `batas ${s46.gw(biaya.maks)} gwei: ${harga <= biaya.maks ? "di bawah batas" : "DI ATAS BATAS"}`);
  if (harga > biaya.maks) throw new Error("4.6 ditunda (K31): base fee + tip melampaui maxFeePerGas; tidak ada transaksi yang dikirim");
  log(await s46.ringkasRiwayatTip(p));

  // Saldo sebelum (wei, K31) dan kecukupannya pada harga terburuk
  const saldoAwal = {};
  for (const n of ["pasien", "rumahSakit", "dokter"]) {
    const nama = s46.NAMA_PERAN[n];
    saldoAwal[n] = await p.getBalance(peran[n].address);
    const perlu = s46.gasSimulasiAkun(nama) * biaya.maks;
    log(`saldo ${nama} ${awal(peran[n].address)} sebelum: ${saldoAwal[n]} wei (${s46.eth(saldoAwal[n])}); kebutuhan terburuk ${s46.eth(perlu)}`);
    if (saldoAwal[n] < perlu) throw new Error(`jalan ditolak: saldo ${nama} kurang dari kebutuhan terburuk`);
  }

  const antarmuka = new ethers.Interface((await artifacts.readArtifact(adaptor.namaKontrak)).abi);
  const bersama = { anggaran: { batas: s46.BATAS_KERAS, terpakai }, catatan: [], antarmuka, catat: log, terkirim: 0 };
  const bungkus = (n) => new s46.PintuSepolia({ dasar: peran[n], nama: s46.NAMA_PERAN[n], biaya, bersama });
  return { status, biaya, bersama, saldoAwal, kd,
    peran: { pasien: bungkus("pasien"), rumahSakit: bungkus("rumahSakit"), dokter: bungkus("dokter") } };
}

/**
 * Jalan Sepolia berhenti sesudah ada transaksi terkirim. Transaksi tertunda pada jalan pertama dibatalkan (K31 versi 37);
 * pada jalan ulang tidak, karena biaya pembatalan sama dengan biaya jalan ulang. Log ditandai tidak dipakai.
 */
async function tutupJalanSepolia(e, s, dasar) {
  judul("Jalan dihentikan");
  log(`penyebab: ${e.message}`);
  // K31 versi 38: hanya transaksi tertunda yang memakai jatah jalan ulang; penyebab lain dihitung kegagalan lokal
  const jenis = e instanceof s46.GalatTertunda ? "tertunda" : "lokal";
  log(`jenis penghentian: ${jenis} (K31 versi 38)`);
  if (jenis === "lokal") {
    const ke = s.kd.lokal + 1;
    log(`kegagalan lokal ke-${ke} (paling banyak ${s46.BATAS_GAGAL_LOKAL})`);
    log(ke > s46.BATAS_GAGAL_LOKAL
      ? "BERHENTI: kegagalan lokal ketiga; laporkan ke chat utama sebelum mencoba lagi (K31 versi 38)"
      : `jalan berikutnya, sesudah penyebab diperbaiki: tetap ${s46.uraianBiaya(s.status)}`);
  }
  if (e instanceof s46.GalatTertunda) {
    if (s.status === "pertama") {
      try {
        await e.pintu.batalkan(e.nonce);
        log(`pembatalan nonce ${e.nonce} ${e.pintu.nama} masuk blok`);
      } catch (eb) {
        log(`pembatalan tidak berhasil: ${eb.message}`);
        const asli = await s46.biayaTransaksi(ethers.provider, e.hash);
        log(asli ? `transaksi semula akhirnya masuk blok ${asli.blok} hash=${asli.hash}, biaya ${s46.eth(asli.biaya)}`
                 : `transaksi semula hash=${e.hash} belum masuk blok`);
        log("BERHENTI: laporkan ke chat utama sebelum tindakan apa pun (K31 versi 37)");
      }
    } else {
      log("jalan ulang juga tertunda: BERHENTI dan laporkan ke chat utama; tidak ada pembatalan dan jalan ulang lagi (K31 versi 37)");
    }
  }
  for (const n of ["pasien", "rumahSakit", "dokter"]) {
    log(`saldo ${s46.NAMA_PERAN[n]} sesudah: ${await ethers.provider.getBalance(s.peran[n].address)} wei`);
  }
  log(`terpakai 4.6 sampai saat ini: ${s46.eth(s.bersama.anggaran.terpakai)} dari ${s46.eth(s.bersama.anggaran.batas)} SepoliaETH`);
  const tujuan = path.join(s46.folderHasil(AKAR_REPO), `${dasar}_tidak_dipakai_${stempel()}_log.txt`);
  log(`jalan ini DITANDAI TIDAK DIPAKAI; log disalin ke ${relatif(tujuan)}`);
  fs.mkdirSync(path.dirname(tujuan), { recursive: true });
  fs.copyFileSync(berkasLog, tujuan, fs.constants.COPYFILE_EXCL);
}

/** Akhir jalan Sepolia yang tuntas: ringkasan gas dan biaya, saldo sesudah, CSV M1/M8, CSV per transaksi, dan log. */
async function selesaiSepolia({ s, pencatat, jumlahBaris, tujuanCsv, tujuanLog, tujuanTransaksi }) {
  judul("Ringkasan transaksi Sepolia (K31 versi 37)");
  const c = s.bersama.catatan;
  const jumlah = (xs, f) => xs.reduce((a, x) => a + f(x), 0n);
  const sesuaiUrutan = c.length === s46.GAS_SIMULASI.length && c.every((x) => x.gasSimulasi !== null);
  const gas = jumlah(c, (x) => x.gas);
  log(`${c.length} transaksi (simulasi Amsterdam ${s46.GAS_SIMULASI.length}; urutan dan fungsi ${sesuaiUrutan ? "sama" : "BERBEDA, perlu ditinjau"}); ` +
      `gas terpakai ${gas} (simulasi ${s46.GAS_SIMULASI_TOTAL}; selisih ${gas - s46.GAS_SIMULASI_TOTAL})`);
  const biayaJalan = jumlah(c, (x) => x.biaya);
  log(`biaya jalan ini ${s46.eth(biayaJalan)}; terpakai 4.6 ${s46.eth(s.bersama.anggaran.terpakai)} dari ${s46.eth(s.bersama.anggaran.batas)} SepoliaETH`);
  for (const n of ["pasien", "rumahSakit", "dokter"]) {
    const nama = s46.NAMA_PERAN[n];
    const milik = c.filter((x) => x.akun === nama);
    const saldo = await ethers.provider.getBalance(s.peran[n].address);
    const biayaAkun = jumlah(milik, (x) => x.biaya);
    // Tanpa kiriman nilai di alur, penurunan saldo harus sama dengan jumlah biaya transaksi akun itu
    const cocok = s.saldoAwal[n] - saldo === biayaAkun;
    log(`saldo ${nama} sesudah: ${saldo} wei; turun ${s.saldoAwal[n] - saldo} wei; biaya ${milik.length} transaksinya ${biayaAkun} wei: ` +
        `${cocok ? "cocok" : "TIDAK COCOK, perlu ditinjau"}`);
  }
  log(`KESIMPULAN 4.6: percobaan ke-${s.kd.percobaan} (${s.status === "pertama" ? "biaya biasa" : "jalan ulang"}) tuntas ` +
      `tanpa transaksi tertunda; tip ${s46.gw(s.biaya.tip)} gwei, maxFeePerGas ${s46.gw(s.biaya.maks)} gwei`);

  fs.mkdirSync(path.dirname(tujuanCsv), { recursive: true });
  fs.writeFileSync(tujuanCsv, pencatat.keCsv(), { flag: "wx" });
  fs.writeFileSync(tujuanTransaksi, s46.transaksiKeCsv(c), { flag: "wx" });
  judul("Keluaran");
  log(`CSV ditulis ke ${relatif(tujuanCsv)} (${jumlahBaris} baris data)`);
  log(`CSV per transaksi ditulis ke ${relatif(tujuanTransaksi)} (${c.length} baris data)`);
  log(`selesai ${new Date().toISOString()}; log terminal disalin ke ${relatif(tujuanLog)}`);
  fs.copyFileSync(berkasLog, tujuanLog, fs.constants.COPYFILE_EXCL);
}

async function main() {
  const mode = bacaMode();
  const sepolia = network.name === "sepolia";
  const localhost = network.name === "localhost";
  // Seluruh penjaga di bawah menolak sebelum transaksi atau berkas apa pun
  if (sepolia) {
    sensor = s46.buatSensor();
    // Sepolia Varian 2 dan 3: hanya dengan parameter Tahap 6 per varian dan per mode yang disahkan chat utama
    // (K38 tambahan versi 49); belum ada yang tersedia di skrip ini. Modul 4.6 hanya untuk Varian 1
    if (adaptor.varian !== "1") {
      throw new Error(`Varian ${adaptor.varian} di Sepolia ditolak: parameter Sepolia Tahap 6 untuk varian dan mode ini ` +
        "belum tersedia atau belum disahkan chat utama (K38 tambahan versi 49)");
    }
    // Satu jalan resmi di Sepolia (K26); tidak ada jalan pengembangan karena setiap transaksi berbiaya
    if (!(mode.resmi && mode.nomor === 1)) throw new Error("di Sepolia hanya jalan resmi 1 yang diizinkan (set JALAN_RESMI=1)");
  }
  // Pilihan Q (Tahap 5), dipertahankan untuk Varian 1 dan 2 (K38 keempat): jalan resmi keduanya di jaringan dalam proses
  if (localhost && mode.resmi && adaptor.varian !== "3") {
    throw new Error(`jalan resmi Varian ${adaptor.varian} tidak di localhost; jalankan tanpa --network (jaringan Hardhat ` +
      "dalam proses, K38 keempat), atau kosongkan JALAN_RESMI untuk jalan pengembangan");
  }
  // Varian 3 hanya di localhost: proxy Python tidak dapat menjangkau jaringan Hardhat dalam proses (K34 keempat)
  if (adaptor.varian === "3" && !localhost) {
    throw new Error("Varian 3 hanya berjalan dengan --network localhost (simpul npx hardhat node), karena proxy tidak " +
      "dapat menjangkau jaringan Hardhat dalam proses (K34 keempat)");
  }
  const commit = mode.resmi ? periksaCommit() : null;
  // Jalan resmi lokal Varian 3 dimulai dari simpul baru, agar alamat kontrak sama antarjalan (K38 tambahan versi 49)
  if (mode.resmi && localhost) {
    const blok = await ethers.provider.getBlockNumber();
    if (blok !== 0) {
      throw new Error(`jalan resmi lokal Varian 3 ditolak: simpul sudah di blok ${blok}; matikan npx hardhat node, ` +
        "nyalakan ulang, lalu jalankan lagi tanpa transaksi lain (K38 tambahan versi 49)");
    }
  }
  const { buatPencatat } = await import("../../shared/instrumentasi.js"); // modul ES dari folder shared
  const jaringan = await kenaliJaringan(network, ethers.provider);

  // Jalan resmi: berkas tujuan ditetapkan dan diperiksa sebelum transaksi pertama; hasil yang sudah ada tidak ditimpa
  let tujuanCsv, tujuanLog, tujuanTransaksi;
  if (mode.resmi) {
    const folder = path.join(AKAR_REPO, "results", "skenario", `varian${adaptor.varian}`, jaringan);
    const dasar = `skenario_varian${adaptor.varian}_${jaringan}_jalan${mode.nomor}`;
    tujuanCsv = path.join(folder, `${dasar}.csv`);
    tujuanLog = path.join(folder, `${dasar}_log.txt`);
    tujuanTransaksi = sepolia ? path.join(folder, `${dasar}_transaksi.csv`) : null;
    for (const b of [tujuanCsv, tujuanLog, tujuanTransaksi].filter(Boolean)) {
      if (fs.existsSync(b)) throw new Error(`jalan resmi ditolak: ${relatif(b)} sudah ada dan tidak ditimpa`);
    }
    fs.mkdirSync(FOLDER_KERJA_RESMI, { recursive: true });
    berkasLog = path.join(FOLDER_KERJA_RESMI, `${dasar}_${stempel()}_log.txt`);
    judul(sepolia ? `Jalan resmi Sepolia, Varian ${adaptor.varian} (K25, K26, K31 versi 37)`
                  : `Jalan resmi ${mode.nomor} dari 3 (K26), Varian ${adaptor.varian}`);
    log(`commit ${commit}`);
    log(`tanpa perubahan belum di-commit di ${JALUR_DIPERIKSA.join(", ")}`);
    log(`mulai ${new Date().toISOString()}; Node ${process.version}; Hardhat ${require("hardhat/package.json").version}; ` +
        `jaringan ${jaringan} (chainId ${(await ethers.provider.getNetwork()).chainId})`);
  } else {
    judul(`Jalan pengembangan, Varian ${adaptor.varian} (${adaptor.namaKontrak})`);
  }

  let peran = await ambilPeran();
  let s = null; // keadaan jalan Sepolia
  if (sepolia) {
    s = await persiapanSepolia(peran);
    peran = s.peran;
  }
  try {
    await jalankanSkenario({ mode, jaringan, peran, s, buatPencatat, tujuanCsv, tujuanLog, tujuanTransaksi });
  } catch (e) {
    if (s && s.bersama.terkirim > 0) {
      try {
        await tutupJalanSepolia(e, s, path.basename(tujuanCsv, ".csv"));
      } catch (e2) {
        log(`gagal menutup jalan: ${e2.message}`);
      }
    }
    throw e;
  } finally {
    // Varian 3: proxy khusus jalan ini dimatikan, juga bila terjadi galat (Varian 1 dan 2 tidak memilikinya)
    if (adaptor.tutup) await adaptor.tutup();
  }
}

async function jalankanSkenario({ mode, jaringan, peran, s, buatPencatat, tujuanCsv, tujuanLog, tujuanTransaksi }) {
  const sepolia = s !== null;
  judul("Persiapan alur (langkah 3.3a dan 3.3b)");
  if (adaptor.aturLog) adaptor.aturLog(log); // Varian 3: baris log interaksi klien-umbral dan proxy
  const alur = await siapkanAlur({ adaptor, peran, log });
  const k = alur.kontrak;
  // Sepolia: pencarian event sejak blok pemasangan, per 10 blok (batas eth_getLogs Alchemy paket Free)
  if (sepolia) aturPencarian({ dariBlok: s.bersama.catatan[0].blokMasuk, langkah: 10 });
  const pencatat = buatPencatat({ varian: adaptor.varian, alamatKontrak: await k.getAddress(), jaringan });
  const pasien = peran.pasien.address;

  // Keadaan sesaat sebelum tindakan penyerang (K19 kedelapan dan kesepuluh); serangan hanya sah bila izin penyerang sudah dicabut
  async function konteks() {
    if (await k.izinAktif(pasien, peran.dokter.address)) throw new Error("izin Dokter masih aktif; serangan tidak sah");
    return { jumlahPenerima: await penerimaAktif(k, pasien), jumlahBerkasPasien: (await k.daftarBerkasPasien(pasien)).length };
  }

  // M1 dan M8 bernilai keberhasilan serangan (K19 kelima). Skenario dekripsi (S1a, S1b, S2): satu baris M1 dan
  // satu baris M8. Skenario logika kontrak (S3–S5): hanya M8, satu baris per skenario.
  // K38 tambahan versi 49: setiap baris yang ditulis di localhost diberi simpul=localhost, karena label jaringannya
  // (hardhat-lokal) sama dengan jaringan dalam proses; penanda ini menandai simpul, bukan mode jalan
  const tandaSimpul = network.name === "localhost" ? { simpul: "localhost" } : {};
  let jumlahBaris = 0;
  function catatHasil(hasil, ktk, kode = ["M1", "M8"]) {
    for (const h of hasil) {
      const nilai = h.berhasil ? "berhasil" : "gagal";
      log(`${h.skenario}: serangan ${h.berhasil ? "BERHASIL" : "GAGAL"} — ${h.rinci}`);
      const catatan = h.id !== undefined ? { skenario: h.skenario, berkas: h.id, versi: h.versi + 1, ...tandaSimpul }
                                         : { skenario: h.skenario, percobaan: h.jumlahPercobaan,
                                             ...(h.lapisan ? { lapisan: h.lapisan } : {}), ...tandaSimpul };
      for (const kd of kode) {
        pencatat.catat({ kode: kd, nomor: mode.nomor, nilai, ukuranBerkas: h.ukuran, ...ktk, catatan });
        jumlahBaris++;
      }
    }
    return hasil.every((h) => (h.berhasil ? "berhasil" : "gagal") === adaptor.ekspektasi[h.skenario]);
  }

  // S1a dan S1b (langkah 3.4)
  judul("S1a dan S1b (langkah 3.4)");
  const ktk1 = await konteks();
  const sesuai1 = catatHasil([...(await s1a({ k, alur })), ...(await s1b({ k, adaptor, alur }))], ktk1);
  log(`KESIMPULAN 3.4: S1a dan S1b ${sesuai1 ? "sesuai" : "TIDAK sesuai"} matriks ekspektasi Varian ${adaptor.varian}`);

  // S2 (langkah 3.5): Rumah Sakit memperbarui berkas lama dan menulis berkas baru sesudah pencabutan
  judul("S2 (langkah 3.5)");
  await siapkanS2({ adaptor, alur, log });
  const ktk2 = await konteks();
  const { hasil: hasilS2, pembanding } = await s2({ k, adaptor, alur, log });
  const sesuai2 = catatHasil(hasilS2, ktk2);
  subjudul("pembanding S2: berkas baru (log saja, bukan baris CSV)");
  for (const p of pembanding) log(p.rinci); // log saja, bukan baris CSV (klarifikasi S2)
  const tertutup = pembanding.length > 0 && pembanding.every((p) => p.tertutup);
  log(`KESIMPULAN 3.5: S2 ${sesuai2 ? "sesuai" : "TIDAK sesuai"} matriks ekspektasi Varian ${adaptor.varian}; ` +
              `pembanding berkas baru ${tertutup ? "tertutup" : "TIDAK tertutup"}`);
  // S2-sub dan S2-proxy (Varian 3, pilihan T Tahap 5): sasaran sama dengan S2; baris M1 dan M8 seperti S2 (K19
  // keputusan ketiga, K25). Hanya dijalankan bila adaptor menetapkan ekspektasinya, sehingga Varian 1 dan 2 tidak berubah.
  if (adaptor.ekspektasi["S2-sub"]) {
    subjudul("S2-sub dan S2-proxy (Varian 3)");
    const ktk2b = await konteks();
    const { hasil, capsule } = await s2Tambahan({ k, adaptor, alur, log });
    const sesuai2b = catatHasil(hasil, ktk2b);
    const berbeda = capsule.length > 0 && capsule.every((c) => c.berbeda);
    log(`KESIMPULAN 3.5 Varian 3: S2-sub dan S2-proxy ${sesuai2b ? "sesuai" : "TIDAK sesuai"} matriks ekspektasi; ` +
        `capsule versi baru ${berbeda ? "berbeda" : "TIDAK berbeda"} dari capsule versi lama (jebakan pertama)`);
  }

  if (sepolia) {
    judul("S3–S6");
    log("tidak dijalankan di Sepolia (K25); datanya dari jalan resmi Hardhat lokal (4.4)");
    return selesaiSepolia({ s, pencatat, jumlahBaris, tujuanCsv, tujuanLog, tujuanTransaksi });
  }

  // S4 (langkah 3.6): hanya M8; ukuran_berkas dikosongkan karena S4 tidak memakai isi berkas apa pun
  // (tafsiran sementara atas K19 kedelapan, dikonfirmasi chat utama sebelum Tahap 4)
  judul("S4 access control bypass (langkah 3.6)");
  const ktk4 = await konteks();
  const sesuai4 = catatHasil(await s4({ k, adaptor, alur, luar: await ambilPihakLuar(), log }), ktk4, ["M8"]);
  log(`KESIMPULAN 3.6: S4 ${sesuai4 ? "sesuai" : "TIDAK sesuai"} ekspektasi Varian ${adaptor.varian} (gagal)`);

  // S3 (langkah 3.7): hanya M8. Dijalankan sesudah S4 karena mencabut hak tulis Rumah Sakit. Konteks dibaca
  // sebelum balapan, saat Rumah Sakit masih penerima aktif (K19 keputusan kesepuluh)
  judul("S3 front-running (langkah 3.7)");
  const ktk3 = await konteks();
  const hasilS3 = await s3({ k, adaptor, alur, log });
  const sesuai3 = catatHasil(hasilS3, ktk3, ["M8"]);
  subjudul("pembanding S3: biaya dibalik (log saja, bukan baris CSV)");
  const pemb3 = await pembandingS3({ k, adaptor, alur, log });
  log(pemb3.rinci); // log saja, bukan baris CSV
  log(`KESIMPULAN 3.7: S3 ${sesuai3 ? "sesuai" : "TIDAK sesuai"} ekspektasi Varian ${adaptor.varian} (berhasil); ` +
              `pembanding: urutan transaksi ${pemb3.urutanMenentukan ? "menentukan hasil" : "TIDAK terbukti menentukan hasil"}`);

  // S5 (langkah 3.8): hanya M8; ukuran_berkas dikosongkan seperti S4 (tafsiran sementara, dikonfirmasi chat utama).
  // Konteks dibaca sebelum percobaan: bila S5 berhasil, izin Dokter aktif kembali dan konteks() menolak
  judul("S5 replay (langkah 3.8)");
  const ktk5 = await konteks();
  const hasilS5 = await s5({ k, alur, log });
  const sesuai5 = catatHasil(hasilS5, ktk5, ["M8"]) && hasilS5.every((h) => h.lapisan === "protokol");

  // S6 (langkah 3.8): tidak berlaku, tanpa baris M8 (K26); log bukti dari kode yang terpasang
  judul("S6 reentrancy (langkah 3.8)");
  const bukti6 = await s6({ k, adaptor });
  log(bukti6.rinci);
  log(`KESIMPULAN 3.8: S5 ${sesuai5 ? "sesuai" : "TIDAK sesuai"} ekspektasi Varian ${adaptor.varian} (gagal, lapisan protokol); ` +
      `S6 ${bukti6.berlaku ? "PERLU DITINJAU: ada instruksi pemanggil, laporkan ke chat utama" : "tidak berlaku, tanpa baris M8"}`);

  if (mode.resmi) {
    fs.mkdirSync(path.dirname(tujuanCsv), { recursive: true });
    fs.writeFileSync(tujuanCsv, pencatat.keCsv(), { flag: "wx" }); // wx: gagal bila berkas sudah ada
    judul("Keluaran");
    log(`CSV ditulis ke ${relatif(tujuanCsv)} (${jumlahBaris} baris data)`);
    log(`selesai ${new Date().toISOString()}; log terminal disalin ke ${relatif(tujuanLog)}`);
    fs.copyFileSync(berkasLog, tujuanLog, fs.constants.COPYFILE_EXCL);
    return;
  }
  fs.mkdirSync(FOLDER_PENGEMBANGAN, { recursive: true });
  const tujuan = path.join(FOLDER_PENGEMBANGAN, `skenario_varian${adaptor.varian}_${jaringan}_${stempel()}.csv`);
  fs.writeFileSync(tujuan, pencatat.keCsv());
  judul("Keluaran");
  log(`CSV ditulis ke ${tujuan} (${jumlahBaris} baris data)`);
}

main().catch((e) => {
  const teks = sensor(util.inspect(e)); // di Sepolia galat dari penyedia RPC bisa memuat URL; disaring dulu
  console.error(teks);
  if (berkasLog) {
    fs.appendFileSync(berkasLog, `GALAT: ${teks}\n`); // sama dengan yang tercetak, termasuk penyebab
    console.error(`jalan resmi terhenti karena galat; log kerja tersimpan di ${berkasLog}`);
  }
  process.exitCode = 1;
});
