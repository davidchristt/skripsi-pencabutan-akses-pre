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
// Sepolia Varian 2 dan 3 (Tahap 6): hanya kombinasi varian dan mode yang parameternya disahkan chat utama
// (sepoliaTahap6.js): jalan uji Varian 3 dengan set JALAN_UJI=1 (K38 tambahan versi 49; tidak dipakai, bukan data;
// keluaran ke results/tahap6/jalan-uji/varian3/) dan jalan resmi 1 Varian 2 dan 3 dengan set JALAN_RESMI=1 (K39 nomor 13).
// Transaksi ditandatangani dompet akun K27 dari .env lewat PintuTahap6 (pengukuran/sepolia6.js). Modul 4.6
// (sepolia46.js) hanya untuk Varian 1 dan tidak diubah; jalur 4.6 di skrip ini juga tidak berubah.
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
const T6 = require("./sepoliaTahap6");
const sep6 = require("../pengukuran/sepolia6");

// Adaptor dipilih dari VARIAN; nilai kosong berarti Varian 1, sehingga perintah Tahap 3–4 tetap berlaku apa adanya
const ADAPTOR = { 1: "./varian1", 2: "./varian2", 3: "./varian3" };
const pilihanVarian = (process.env.VARIAN ?? "").trim() || "1";
if (!ADAPTOR[pilihanVarian]) throw new Error(`VARIAN harus 1, 2, atau 3, bukan "${pilihanVarian}"`);
const adaptor = require(ADAPTOR[pilihanVarian]);
// Jalur Sepolia Tahap 6: Varian 2 dan 3 di Sepolia; Varian 1 di Sepolia tetap jalur 4.6
const TAHAP6_SEPOLIA = network.name === "sepolia" && adaptor.varian !== "1";

const AKAR_REPO = path.join(__dirname, "../..");
// Keluaran jalan pengembangan tidak di-commit (K26), sehingga disimpan di luar repositori
const FOLDER_PENGEMBANGAN = path.join(__dirname, "../../../percobaan/tahap3-skenario");
// Log kerja jalan resmi, ditulis selama jalan; disalin ke results/ hanya bila jalan selesai tanpa galat
const FOLDER_KERJA_RESMI = path.join(__dirname, "../../../percobaan/tahap4-skenario");
// Log kerja jalan Sepolia Tahap 6 (uji dan resmi); disalin ke results/ saat jalan tuntas atau terhenti
const FOLDER_KERJA_TAHAP6 = path.join(__dirname, "../../../percobaan/tahap6-skenario");
// Jalur yang menentukan hasil jalan; jalan resmi ditolak bila ada perubahan belum di-commit di sini
const JALUR_DIPERIKSA = ["blockchain/skenario", "blockchain/contracts", "blockchain/hardhat.config.js",
  "blockchain/package.json", "blockchain/package-lock.json", "shared", "testdata/skenario",
  // Varian 3: kode layanan yang berjalan selama jalan (K38 tambahan versi 49). Isi yang diabaikan Git (kfrag, kunci,
  // lingkungan virtual) tidak ikut, karena git status tidak menelusuri jalur yang diabaikan
  ...(adaptor.varian === "3" ? ["proxy", "klien-umbral"] : []),
  // Sepolia Tahap 6: pintu transaksi dan penanda tangan ada di pengukuran/sepolia6.js
  ...(TAHAP6_SEPOLIA ? ["blockchain/pengukuran"] : [])];

// nomor dipakai sebagai nomor_pengulangan: 1 pada mode pengembangan dan jalan uji, n pada jalan resmi ke-n.
// JALAN_UJI=1: jalan uji Sepolia Tahap 6 (K38 tambahan versi 49); tidak boleh bersamaan dengan JALAN_RESMI.
function bacaMode() {
  const nilai = (process.env.JALAN_RESMI ?? "").trim();
  const uji = (process.env.JALAN_UJI ?? "").trim();
  if (uji !== "") {
    if (uji !== "1") throw new Error(`JALAN_UJI hanya boleh bernilai 1, bukan "${uji}"`);
    if (nilai !== "") throw new Error("JALAN_UJI dan JALAN_RESMI tidak boleh diisi bersamaan; kosongkan salah satunya (set JALAN_RESMI=)");
    return { resmi: false, uji: true, nomor: 1 };
  }
  if (nilai === "") return { resmi: false, uji: false, nomor: 1 };
  if (!/^[123]$/.test(nilai)) throw new Error(`JALAN_RESMI harus 1, 2, atau 3, bukan "${nilai}"`);
  return { resmi: true, uji: false, nomor: Number(nilai) };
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
let jenisJalan = "resmi"; // untuk pesan galat akhir; "uji" pada jalan uji Sepolia Tahap 6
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

/**
 * Pemeriksaan awal jalan Sepolia Tahap 6 (Varian 2 dan 3), sebelum transaksi pertama. Urutannya mengikuti 4.6 (K31
 * versi 37 dan 38): keadaan percobaan dari log, IPFS, nonce tertunda, batas keras, harga gas, riwayat tip, dan saldo.
 * Tanpa bukti pendanaan, karena jalan ini memakai akun K27 tanpa pendanaan baru (K38 tambahan versi 49). Varian 3:
 * proxy/.env diperiksa lewat kode proxy sendiri. Penanda tangan: dompet akun K27 dari .env, dibungkus PintuTahap6;
 * setiap transaksi ditunggu T6.KONFIRMASI blok sesudah masuk blok.
 */
async function persiapanTahap6(p6) {
  judul(`Pemeriksaan awal Sepolia Tahap 6 (${p6.dasarHukum})`);
  const provider = sep6.buatPenyedia(process.env);
  await sep6.periksaJaringan(provider);
  const kd = T6.keadaanJalan(AKAR_REPO, p6);
  for (const x of kd.berkas) log(`percobaan terhenti sebelumnya: ${relatif(x.berkas)} (jenis penghentian: ${x.jenis})`);
  log(`percobaan ke-${kd.percobaan}; terhenti sebelumnya: ${kd.berkas.length} (lokal ${kd.lokal}, tertunda ${kd.tertunda})`);
  if (kd.tolak) throw new Error(`jalan ditolak: ${kd.tolak}`);
  const status = kd.status;
  const biaya = p6.biaya[status];
  log(`jalan ini: ${T6.uraianBiaya(p6, status)}; pembatalan nonce yang macet: tip ${s46.gw(p6.biaya.batal.tip)} gwei, ` +
      `maxFeePerGas ${s46.gw(p6.biaya.batal.maks)} gwei (K31 versi 37)`);
  log(`penyedia RPC: ${new URL(process.env.SEPOLIA_RPC_URL.trim()).host}; penanda tangan: dompet akun K27 dari .env lewat PintuTahap6`);
  const dompet = T6.dompetPeran(process.env);
  const alamat = { pasien: dompet.pasien.address, rumahSakit: dompet.rumahSakit.address, dokter: dompet.dokter.address };
  log(`akun: Pasien ${awal(alamat.pasien)}, Rumah Sakit ${awal(alamat.rumahSakit)}, Dokter ${awal(alamat.dokter)}`);

  // Varian 3: proxy khusus jalan membaca rantai lewat proxy/.env; diperiksa sebelum kontrak dipasang
  if (adaptor.periksaEnvProxy) {
    const st = await adaptor.periksaEnvProxy();
    log(`proxy/.env: ada dan terbaca kode proxy; URL-nya menjawab chainId ${st.chainId} (URL tidak dicetak)`);
    if (st.chainId !== sep6.CHAIN_ID) throw new Error(`jalan ditolak: URL di proxy/.env menjawab chainId ${st.chainId}, bukan Sepolia`);
  }

  // IPFS dipakai sejak unggahan berkas 1; diperiksa sebelum transaksi pertama (K31 versi 38)
  const ipfs = await s46.periksaIpfs();
  log(`IPFS: objek uji ${ipfs.bita} bita diunggah dan diunduh utuh (CID ${ipfs.cid})`);

  for (const [n, x] of Object.entries(await s46.nonceTertunda(provider, alamat))) {
    log(`nonce ${s46.NAMA_PERAN[n]}: latest ${x.latest}, pending ${x.pending}`);
    if (x.pending !== x.latest) throw new Error(`jalan ditolak: ${s46.NAMA_PERAN[n]} masih punya transaksi tertunda; laporkan ke chat utama`);
  }

  // Batas keras: seluruh percobaan sebelumnya (transaksi dan pembatalan) ditambah perkiraan terburuk jalan ini
  const { terpakai, rincian } = await T6.hitungTerpakai(provider, [...kd.berkas.map((x) => x.berkas), ...kd.tuntas]);
  const gasSim = T6.gasSimulasiTotal(p6);
  const terburuk = gasSim * biaya.maks;
  log(`batas keras: terpakai ${s46.eth(terpakai)} (${rincian.length ? rincian.join("; ") : "belum ada percobaan sebelumnya"}); ` +
      `jalan ini paling banyak ± ${s46.eth(terburuk)} (${gasSim} gas simulasi × ${s46.gw(biaya.maks)} gwei); ` +
      `batas ${s46.eth(p6.batasKeras)} SepoliaETH`);
  if (terpakai + terburuk > p6.batasKeras) {
    throw new s46.GalatBatasKeras("jalan ditolak: terpakai ditambah perkiraan terburuk jalan ini melampaui batas keras; laporkan ke chat utama");
  }

  // Harga: base fee + tip tidak boleh melampaui maxFeePerGas; bila melampaui, jalan ditunda (K31)
  const blok = await provider.getBlock("latest");
  const harga = blok.baseFeePerGas + biaya.tip;
  log(`harga gas blok ${blok.number}: base fee ${s46.gw(blok.baseFeePerGas)} + tip ${s46.gw(biaya.tip)} = ${s46.gw(harga)} gwei; ` +
      `batas ${s46.gw(biaya.maks)} gwei: ${harga <= biaya.maks ? "di bawah batas" : "DI ATAS BATAS"}`);
  if (harga > biaya.maks) throw new Error("jalan ditunda (K31): base fee + tip melampaui maxFeePerGas; tidak ada transaksi yang dikirim");
  log(await s46.ringkasRiwayatTip(provider));

  // Saldo sebelum, dibaca pada satu blok, agar selisihnya dengan saldo sesudah dapat dicocokkan dengan biaya per akun
  const saldoAwal = {};
  for (const n of ["pasien", "rumahSakit", "dokter"]) {
    const nama = s46.NAMA_PERAN[n];
    saldoAwal[n] = await sep6.ulangi(`saldo ${nama}`, () => provider.getBalance(alamat[n], blok.number));
    const perlu = T6.gasSimulasiAkun(p6, nama) * biaya.maks;
    log(`saldo ${nama} ${awal(alamat[n])} sebelum (blok ${blok.number}): ${saldoAwal[n]} wei (${s46.eth(saldoAwal[n])}); ` +
        `kebutuhan terburuk ${s46.eth(perlu)}`);
    if (saldoAwal[n] < perlu) throw new Error(`jalan ditolak: saldo ${nama} kurang dari kebutuhan terburuk`);
  }
  log(`setiap transaksi ditunggu ${T6.KONFIRMASI} blok sesudah masuk blok sebelum langkah berikutnya, karena proxy dan ` +
      "skrip membaca keadaan rantai terbaru lewat simpul penyedia RPC yang dapat tertinggal");

  const antarmuka = new ethers.Interface((await artifacts.readArtifact(adaptor.namaKontrak)).abi);
  const bersama = { anggaran: { batas: p6.batasKeras, terpakai }, catatan: [], antarmuka, catat: log, terkirim: 0,
    simulasi: T6.GAS_SIMULASI[p6.varian] };
  const bungkus = (n) => new sep6.PintuTahap6({ dompet: dompet[n], provider, nama: s46.NAMA_PERAN[n], biaya, bersama,
    konfirmasi: T6.KONFIRMASI });
  return { tahap6: true, p6, provider, status, biaya, bersama, saldoAwal, blokAwal: blok.number, kd,
    peran: { pasien: bungkus("pasien"), rumahSakit: bungkus("rumahSakit"), dokter: bungkus("dokter") } };
}

/**
 * Jalan Sepolia Tahap 6 berhenti sesudah ada transaksi terkirim (K31 versi 37 dan 38, seperti 4.6): transaksi tertunda
 * pada jalan pertama dibatalkan; pada jalan ulang tidak. Varian 3: proxy dimatikan lebih dahulu agar keluarannya ikut
 * tersimpan. Log disalin ke folder hasil sebagai percobaan terhenti (jalan uji) atau jalan tidak dipakai (jalan resmi).
 */
async function tutupJalanTahap6(e, s) {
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
      : `jalan berikutnya, sesudah penyebab diperbaiki: tetap ${T6.uraianBiaya(s.p6, s.status)}`);
  }
  if (e instanceof s46.GalatTertunda) {
    if (s.status === "pertama") {
      try {
        await e.pintu.batalkan(e.nonce);
        log(`pembatalan nonce ${e.nonce} ${e.pintu.nama} masuk blok`);
        log(`jalan berikutnya: ${T6.uraianBiaya(s.p6, "ulang")}`);
      } catch (eb) {
        log(`pembatalan tidak berhasil: ${eb.message}`);
        const asli = await s46.biayaTransaksi(s.provider, e.hash);
        log(asli ? `transaksi semula akhirnya masuk blok ${asli.blok} hash=${asli.hash}, biaya ${s46.eth(asli.biaya)}`
                 : `transaksi semula hash=${e.hash} belum masuk blok`);
        log("BERHENTI: laporkan ke chat utama sebelum tindakan apa pun (K31 versi 37)");
      }
    } else {
      log("jalan ulang juga tertunda: BERHENTI dan laporkan ke chat utama; tidak ada pembatalan dan jalan ulang lagi (K31 versi 37)");
    }
  }
  for (const n of ["pasien", "rumahSakit", "dokter"]) {
    log(`saldo ${s46.NAMA_PERAN[n]} sesudah: ${await s.provider.getBalance(s.peran[n].address)} wei`);
  }
  log(`terpakai sampai saat ini: ${s46.eth(s.bersama.anggaran.terpakai)} dari ${s46.eth(s.bersama.anggaran.batas)} SepoliaETH`);
  if (adaptor.tutup) await adaptor.tutup(); // Varian 3: keluaran proxy ikut masuk log sebelum log disalin
  const tujuan = path.join(s.kd.folder, T6.namaTerhenti(s.p6, stempel()));
  log(`jalan ini ${s.p6.mode === "uji" ? "TERHENTI (jalan uji, tidak dipakai)" : "DITANDAI TIDAK DIPAKAI"}; ` +
      `log disalin ke ${relatif(tujuan)}`);
  fs.mkdirSync(path.dirname(tujuan), { recursive: true });
  fs.copyFileSync(berkasLog, tujuan, fs.constants.COPYFILE_EXCL);
}

/**
 * Akhir jalan Sepolia Tahap 6 yang tuntas: ringkasan gas dan biaya, saldo sesudah, pemantau event proxy (Varian 3),
 * keluaran proxy, CSV M1/M8, CSV per transaksi (format 4.6), dan log.
 */
async function selesaiTahap6({ s, pencatat, jumlahBaris, tujuanCsv, tujuanLog, tujuanTransaksi, blokPencabutan }) {
  judul(`Ringkasan transaksi Sepolia Tahap 6 (${s.p6.dasarHukum})`);
  const c = s.bersama.catatan;
  const sim = T6.GAS_SIMULASI[s.p6.varian];
  const jumlah = (xs, f) => xs.reduce((a, x) => a + f(x), 0n);
  const sesuaiUrutan = c.length === sim.length && c.every((x) => x.gasSimulasi !== null);
  const gas = jumlah(c, (x) => x.gas);
  const gasSim = T6.gasSimulasiTotal(s.p6);
  log(`${c.length} transaksi (simulasi Amsterdam ${sim.length}; urutan dan fungsi ${sesuaiUrutan ? "sama" : "BERBEDA, perlu ditinjau"}); ` +
      `gas terpakai ${gas} (simulasi ${gasSim}; selisih ${gas - gasSim})`);
  const biayaJalan = jumlah(c, (x) => x.biaya);
  log(`biaya jalan ini ${s46.eth(biayaJalan)}; terpakai ${s46.eth(s.bersama.anggaran.terpakai)} dari ` +
      `${s46.eth(s.bersama.anggaran.batas)} SepoliaETH`);
  // Saldo sesudah dibaca pada blok transaksi terakhir jalan ini; tanpa kiriman nilai di alur, penurunannya harus sama
  // dengan jumlah biaya transaksi akun itu
  const blokAkhir = c.reduce((a, x) => (x.blokMasuk > a ? x.blokMasuk : a), s.blokAwal);
  let semuaCocok = true;
  for (const n of ["pasien", "rumahSakit", "dokter"]) {
    const nama = s46.NAMA_PERAN[n];
    const milik = c.filter((x) => x.akun === nama);
    const saldo = await sep6.ulangi(`saldo ${nama}`, () => s.provider.getBalance(s.peran[n].address, blokAkhir));
    const biayaAkun = jumlah(milik, (x) => x.biaya);
    const cocok = s.saldoAwal[n] - saldo === biayaAkun;
    semuaCocok &&= cocok;
    log(`saldo ${nama} sesudah (blok ${blokAkhir}): ${saldo} wei (${s46.eth(saldo)}); turun ${s.saldoAwal[n] - saldo} wei; ` +
        `biaya ${milik.length} transaksinya ${biayaAkun} wei: ${cocok ? "cocok" : "TIDAK COCOK, perlu ditinjau"}`);
  }
  // Varian 3: pemantau event IzinDicabut proxy di Sepolia (K36 ketujuh), lalu proxy dimatikan agar keluarannya ikut
  // masuk log sebelum log disalin
  if (adaptor.statusProxy) {
    const st = await adaptor.statusProxy();
    const kepala = await s.provider.getBlockNumber();
    const lewat = !!st && st.blokTerakhirDipantau !== null && st.blokTerakhirDipantau >= blokPencabutan;
    log(`pemantau event proxy (jaringan ${st?.jaringan ?? "?"}): blok terakhir dipantau ${st?.blokTerakhirDipantau ?? "?"}, ` +
        `blok pencabutan ${blokPencabutan}, blok terbaru ${kepala}, jumlah kfrag ${st?.jumlahKfrag ?? "?"}: ` +
        `${lewat ? "blok pencabutan sudah dipindai" : "BLOK PENCABUTAN BELUM DIPINDAI, perlu ditinjau"}`);
  }
  if (adaptor.tutup) await adaptor.tutup();
  const jenis = s.p6.mode === "uji" ? "jalan uji (tidak dipakai, bukan data; K38 tambahan versi 49)" : `jalan resmi Varian ${s.p6.varian}`;
  log(`KESIMPULAN Sepolia Tahap 6: ${jenis}, percobaan ke-${s.kd.percobaan} ` +
      `(${s.status === "pertama" ? "biaya biasa" : "jalan ulang"}) tuntas tanpa transaksi tertunda; tip ${s46.gw(s.biaya.tip)} gwei, ` +
      `maxFeePerGas ${s46.gw(s.biaya.maks)} gwei; saldo ${semuaCocok ? "cocok" : "TIDAK COCOK"} dengan biaya`);

  fs.mkdirSync(path.dirname(tujuanCsv), { recursive: true });
  fs.writeFileSync(tujuanCsv, pencatat.keCsv(), { flag: "wx" });
  fs.writeFileSync(tujuanTransaksi, s46.transaksiKeCsv(c), { flag: "wx" });
  judul("Keluaran");
  log(`CSV ditulis ke ${relatif(tujuanCsv)} (${jumlahBaris} baris data${s.p6.mode === "uji" ? "; status=jalan-uji, bukan data" : ""})`);
  log(`CSV per transaksi (format 4.6) ditulis ke ${relatif(tujuanTransaksi)} (${c.length} baris data)`);
  log(`selesai ${new Date().toISOString()}; log terminal disalin ke ${relatif(tujuanLog)}`);
  fs.copyFileSync(berkasLog, tujuanLog, fs.constants.COPYFILE_EXCL);
}

async function main() {
  const mode = bacaMode();
  const sepolia = network.name === "sepolia";
  const localhost = network.name === "localhost";
  let p6 = null; // parameter jalan Sepolia Tahap 6 (sepoliaTahap6.js)
  // Seluruh penjaga di bawah menolak sebelum transaksi atau berkas apa pun
  if (mode.uji && !sepolia) throw new Error("JALAN_UJI hanya untuk Sepolia (K38 tambahan versi 49); kosongkan dengan set JALAN_UJI=");
  if (TAHAP6_SEPOLIA) {
    // Sepolia Varian 2 dan 3: hanya kombinasi varian dan mode yang parameternya disahkan chat utama (K38 tambahan
    // versi 49; K39 nomor 13); kombinasi lain ditolak di sini
    sensor = sep6.buatSensor(process.env);
    p6 = T6.parameter(adaptor.varian, mode);
    jenisJalan = p6.mode;
  } else if (sepolia) {
    sensor = s46.buatSensor();
    // Satu jalan resmi di Sepolia (K26); tidak ada jalan pengembangan karena setiap transaksi berbiaya
    if (!(mode.resmi && mode.nomor === 1)) throw new Error("di Sepolia hanya jalan resmi 1 yang diizinkan (set JALAN_RESMI=1)");
  }
  // Pilihan Q (Tahap 5), dipertahankan untuk Varian 1 dan 2 (K38 keempat): jalan resmi keduanya di jaringan dalam proses
  if (localhost && mode.resmi && adaptor.varian !== "3") {
    throw new Error(`jalan resmi Varian ${adaptor.varian} tidak di localhost; jalankan tanpa --network (jaringan Hardhat ` +
      "dalam proses, K38 keempat), atau kosongkan JALAN_RESMI untuk jalan pengembangan");
  }
  // Varian 3 hanya di localhost atau Sepolia: proxy Python tidak dapat menjangkau jaringan Hardhat dalam proses (K34 keempat)
  if (adaptor.varian === "3" && !localhost && !sepolia) {
    throw new Error("Varian 3 hanya berjalan dengan --network localhost (simpul npx hardhat node) atau --network sepolia " +
      "(Tahap 6), karena proxy tidak dapat menjangkau jaringan Hardhat dalam proses (K34 keempat)");
  }
  const commit = mode.resmi || mode.uji ? periksaCommit() : null;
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
  if (TAHAP6_SEPOLIA) {
    ({ csv: tujuanCsv, log: tujuanLog, transaksi: tujuanTransaksi } = T6.tujuan(AKAR_REPO, p6, stempel()));
    for (const b of [tujuanCsv, tujuanLog, tujuanTransaksi]) {
      if (fs.existsSync(b)) throw new Error(`jalan ditolak: ${relatif(b)} sudah ada dan tidak ditimpa`);
    }
    fs.mkdirSync(FOLDER_KERJA_TAHAP6, { recursive: true });
    berkasLog = path.join(FOLDER_KERJA_TAHAP6, `${p6.dasar}_${stempel()}_log.txt`);
    judul(p6.judul);
    log(`commit ${commit}`);
    log(`tanpa perubahan belum di-commit di ${JALUR_DIPERIKSA.join(", ")}`);
    log(`mulai ${new Date().toISOString()}; Node ${process.version}; Hardhat ${require("hardhat/package.json").version}; ` +
        `jaringan ${jaringan} (chainId ${(await ethers.provider.getNetwork()).chainId})`);
  } else if (mode.resmi) {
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
  if (TAHAP6_SEPOLIA) {
    s = await persiapanTahap6(p6);
    peran = s.peran;
  } else if (sepolia) {
    s = await persiapanSepolia(peran);
    peran = s.peran;
  }
  try {
    await jalankanSkenario({ mode, jaringan, peran, s, buatPencatat, tujuanCsv, tujuanLog, tujuanTransaksi });
  } catch (e) {
    if (s && s.bersama.terkirim > 0) {
      try {
        if (s.tahap6) await tutupJalanTahap6(e, s);
        else await tutupJalanSepolia(e, s, path.basename(tujuanCsv, ".csv"));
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
  // Jalan uji Sepolia Tahap 6 tidak dipakai dan bukan data (K38 tambahan versi 49), sehingga setiap barisnya ditandai,
  // seperti status=demonstrasi pada data demonstrasi (K10)
  const tandaUji = mode.uji ? { status: "jalan-uji" } : {};
  let jumlahBaris = 0;
  function catatHasil(hasil, ktk, kode = ["M1", "M8"]) {
    for (const h of hasil) {
      const nilai = h.berhasil ? "berhasil" : "gagal";
      log(`${h.skenario}: serangan ${h.berhasil ? "BERHASIL" : "GAGAL"} — ${h.rinci}`);
      const catatan = h.id !== undefined ? { skenario: h.skenario, berkas: h.id, versi: h.versi + 1, ...tandaSimpul, ...tandaUji }
                                         : { skenario: h.skenario, percobaan: h.jumlahPercobaan,
                                             ...(h.lapisan ? { lapisan: h.lapisan } : {}), ...tandaSimpul, ...tandaUji };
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
    if (s.tahap6) {
      log("tidak dijalankan di Sepolia (K25); datanya dari jalan resmi lokal Tahap 6 (K38 keempat)");
      return selesaiTahap6({ s, pencatat, jumlahBaris, tujuanCsv, tujuanLog, tujuanTransaksi, blokPencabutan: alur.blokPencabutan });
    }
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
    console.error(`jalan ${jenisJalan} terhenti karena galat; log kerja tersimpan di ${berkasLog}`);
  }
  process.exitCode = 1;
});
