// Layanan pembantu Varian 3 untuk skrip skenario dan skrip pemasangan (Tahap 5, langkah 5.8): klien-umbral (K35,
// K36 keenam) di 127.0.0.1:8602 dan proxy (K34 keempat, K36 ketujuh) di 127.0.0.1:8601. Seluruh bita dikirim
// heksadesimal berawalan 0x. Permintaan dari Node tidak membawa Origin, sehingga diterima penjaga asal kedua layanan.
// Proxy khusus jalan skenario (pilihan O): konfigurasi kontrak skenario ditulis ke folder sementara di luar repositori
// dan dibaca proxy lewat PROXY_KONFIGURASI; kfrag tetap disimpan di proxy/data/, dalam ruang nama alamat kontrak itu.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");

const URL_KLIEN = "http://127.0.0.1:8602";
const URL_PROXY = "http://127.0.0.1:8601";
const FOLDER_PROXY = path.join(__dirname, "../../proxy");
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

/** Galat yang dikembalikan layanan: status HTTP dan kode galat (mis. 403 IzinTidakAktif), tanpa isi badan permintaan. */
class GalatLayanan extends Error {
  constructor(layanan, jalur, status, galat, pesan) {
    super(`${layanan} ${jalur}: ${status} ${galat}${pesan ? ` (${pesan})` : ""}`);
    Object.assign(this, { layanan, jalur, status, galat });
  }
}

async function panggil(url, layanan, jalur, badan) {
  const opsi = badan === undefined ? {}
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(badan) };
  let r;
  try {
    r = await fetch(url + jalur, opsi);
  } catch (e) {
    throw new Error(`${layanan} tidak terjangkau di ${url} (${e.cause?.code ?? e.message})`);
  }
  const isi = await r.json().catch(() => ({}));
  if (!r.ok) throw new GalatLayanan(layanan, jalur, r.status, isi.galat ?? "?", isi.pesan);
  return isi;
}
const klien = (jalur, badan) => panggil(URL_KLIEN, "klien-umbral", jalur, badan);
const proxy = (jalur, badan) => panggil(URL_PROXY, "proxy", jalur, badan);

/** klien-umbral wajib sudah menyala (Setup bagian 2); skrip tidak menyalakannya. */
async function periksaKlien() {
  try {
    return await klien("/status");
  } catch (e) {
    throw new Error(`${e.message}; nyalakan klien-umbral lebih dahulu (Setup bagian 2)`);
  }
}

/** SHA-256 heksadesimal tanpa 0x atas bita sebuah untai heksadesimal berawalan 0x. */
const sidikHeks = (heks) => crypto.createHash("sha256").update(Buffer.from(heks.slice(2), "hex")).digest("hex");

/**
 * Sidik kode terpasang yang diharapkan (K34 keempat): SHA-256 deployedBytecode hasil kompilasi, sama dengan cara
 * proxy menghitung sidik kode di alamat kontrak (proxy/rantai.py, sidik_kode). VarianPRE tidak memiliki immutable,
 * sehingga kode terpasang sama dengan deployedBytecode.
 */
const sidikKode = (artefak) => sidikHeks(artefak.deployedBytecode);

/**
 * Lima medan konfigurasi proxy (K34 keempat): jaringan, chainId, alamat VarianPRE, blok pemasangan, dan sidik kode
 * terpasang yang diharapkan. Sebelum ditulis, sidik kode di alamat itu dicocokkan dengan hasil kompilasi.
 */
async function isiKonfigurasi({ provider, artefak, alamat, blokPemasangan, jaringan = "localhost" }) {
  const sidik = sidikKode(artefak);
  let kode = await provider.getCode(alamat);
  // Sepolia (Tahap 6): simpul penyedia RPC yang tertinggal dapat belum memuat kode kontrak yang baru terpasang, sehingga
  // kode kosong dibaca ulang sebentar (paling banyak 5 kali, jeda 3 detik); kode yang ada tetapi berbeda tetap ditolak
  for (let i = 0; kode === "0x" && jaringan === "sepolia" && i < 5; i++) {
    await tidur(3000);
    kode = await provider.getCode(alamat);
  }
  if (sidikHeks(kode) !== sidik) {
    throw new Error(`kode di ${alamat} berbeda dengan hasil kompilasi VarianPRE; konfigurasi proxy tidak ditulis`);
  }
  const chainId = Number((await provider.getNetwork()).chainId);
  return { jaringan, chainId, alamatKontrak: alamat, blokPemasangan, sidikKode: sidik };
}

// Proses proxy khusus jalan skenario, keluarannya, dan folder sementara konfigurasinya
let anak = null;
let keluaran = [];
let folderSementara = null;

function hapusSementara() {
  if (folderSementara) fs.rmSync(folderSementara, { recursive: true, force: true });
  folderSementara = null;
}

// Pengaman: proses proxy tidak tertinggal bila skrip berhenti tanpa melewati matikanProxy()
process.on("exit", () => {
  if (anak && anak.exitCode === null) anak.kill();
  hapusSementara();
});

/**
 * Port 8601 tetap di kode dan penjaga Host proxy, sehingga harus kosong sebelum proxy khusus jalan skenario dinyalakan:
 * proxy demonstrasi dimatikan lebih dahulu (pilihan O). Program apa pun yang menjawab di port itu dianggap menempatinya.
 */
async function pastikanPortProxyKosong() {
  const lain = await fetch(`${URL_PROXY}/status`).then((r) => r.json().catch(() => ({})), () => null);
  if (lain) {
    throw new Error(`port 8601 sudah dipakai${lain.alamatKontrak ? ` proxy lain (kontrak ${lain.alamatKontrak})` : ""}; ` +
      "matikan proxy demonstrasi dulu, karena skenario Varian 3 menyalakan proxy sendiri (pilihan O)");
  }
}

/** Menyalakan proxy khusus jalan skenario untuk satu kontrak (pilihan O). Mengembalikan isi GET /status. */
async function nyalakanProxy(konfigurasi) {
  await pastikanPortProxyKosong();
  const python = process.platform === "win32"
    ? path.join(FOLDER_PROXY, ".venv", "Scripts", "python.exe")
    : path.join(FOLDER_PROXY, ".venv", "bin", "python");
  if (!fs.existsSync(python)) throw new Error(`lingkungan Python proxy tidak ditemukan: ${python}`);
  folderSementara = fs.mkdtempSync(path.join(os.tmpdir(), "skenario-varian3-"));
  const jalur = path.join(folderSementara, "konfigurasi.json");
  fs.writeFileSync(jalur, `${JSON.stringify(konfigurasi, null, 2)}\n`);
  // PYTHONIOENCODING (pilihan V): di Windows Python menulis ke pipa dengan kode halaman ANSI (cp1252), sehingga "…"
  // tiba sebagai bita 0x85 yang bukan UTF-8 sah dan terbaca sebagai karakter pengganti U+FFFD
  const env = { ...process.env, JARINGAN_PROXY: konfigurasi.jaringan, PROXY_KONFIGURASI: jalur, PYTHONUNBUFFERED: "1",
    PYTHONIOENCODING: "utf-8" };
  for (const n of ["PROXY_DATA", "PROXY_ENV", "PROXY_SELANG_PEMANTAU"]) delete env[n]; // nilai bawaan proxy yang berlaku
  keluaran = [];
  anak = spawn(python, ["-m", "uvicorn", "layanan:app", "--host", "127.0.0.1", "--port", "8601"],
    { cwd: FOLDER_PROXY, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let sisa = "";
  const tampung = (potongan) => {
    const baris = (sisa + potongan).split(/\r?\n/);
    sisa = baris.pop();
    keluaran.push(...baris.filter((b) => b.trim()));
  };
  // setEncoding: karakter multibita yang terpotong di antara dua potongan tetap utuh
  anak.stdout.setEncoding("utf8");
  anak.stderr.setEncoding("utf8");
  anak.stdout.on("data", tampung);
  anak.stderr.on("data", tampung);
  let kodeKeluar = null;
  anak.on("exit", (kode) => { kodeKeluar = kode ?? "sinyal"; });
  for (let i = 0; i < 120; i++) { // ± 30 detik
    if (kodeKeluar !== null) {
      hapusSementara();
      anak = null;
      throw new Error(`proxy berhenti saat menyala (kode ${kodeKeluar}):\n${[...keluaran, sisa].filter(Boolean).join("\n")}`);
    }
    const st = await fetch(`${URL_PROXY}/status`).then((r) => (r.ok ? r.json().catch(() => null) : null), () => null);
    if (st) return st;
    await tidur(250);
  }
  throw new Error("proxy tidak siap dalam 30 detik");
}

// Pemeriksaan proxy/.env untuk Sepolia (Tahap 6): kode proxy sendiri membaca berkasnya (rantai.url_rpc) dan meminta
// eth_chainId lewat URL itu (Rantai.chain_id), tanpa menyalakan layanan. Yang dicetak program Python hanya chainId atau
// nama galat; pesan RuntimeError rantai.url_rpc tidak memuat URL. Skrip Node tidak membaca isi proxy/.env (K16, K34).
const PERIKSA_ENV_PROXY = [
  "import json",
  "from pathlib import Path",
  "import rantai",
  "try:",
  "    if Path('.env').is_file() and Path('.env').read_bytes()[:3] == b'\\xef\\xbb\\xbf':",
  "        raise RuntimeError('proxy/.env diawali BOM; simpan ulang sebagai UTF-8 tanpa BOM')",
  "    url = rantai.url_rpc('sepolia', Path('.env'))",
  "    hasil = {'chainId': rantai.Rantai(url, '0x' + '00' * 20).chain_id()}",
  "except RuntimeError as galat:",
  "    hasil = {'galat': 'RuntimeError', 'pesan': str(galat)}",
  "except rantai.RantaiTidakTerjangkau:",
  "    hasil = {'galat': 'RantaiTidakTerjangkau', 'pesan': 'simpul RPC tidak terjangkau'}",
  "except Exception as galat:",
  "    hasil = {'galat': type(galat).__name__}",
  "print(json.dumps(hasil))",
].join("\n");

/** Sepolia (Tahap 6): proxy/.env ada, terbaca kode proxy, dan URL-nya menjawab; mengembalikan chainId-nya. */
async function periksaEnvProxy() {
  const python = process.platform === "win32"
    ? path.join(FOLDER_PROXY, ".venv", "Scripts", "python.exe")
    : path.join(FOLDER_PROXY, ".venv", "bin", "python");
  if (!fs.existsSync(python)) throw new Error(`lingkungan Python proxy tidak ditemukan: ${python}`);
  const env = { ...process.env, PYTHONIOENCODING: "utf-8" };
  for (const n of ["PROXY_DATA", "PROXY_ENV", "PROXY_KONFIGURASI", "PROXY_SELANG_PEMANTAU", "JARINGAN_PROXY"]) delete env[n];
  // Program dibaca Python dari stdin ("-"), bukan argumen -c, agar tidak bergantung aturan kutip baris perintah Windows;
  // folder kerja proxy menjadi sys.path[0], sehingga modul rantai.py milik proxy yang dipakai
  const r = spawnSync(python, ["-"], { cwd: FOLDER_PROXY, env, input: PERIKSA_ENV_PROXY, encoding: "utf8", timeout: 60000,
    windowsHide: true });
  const baris = (r.stdout ?? "").trim().split(/\r?\n/).pop() ?? "";
  let hasil = null;
  try { hasil = JSON.parse(baris); } catch {}
  if (!hasil) throw new Error(`pemeriksaan proxy/.env gagal dijalankan (kode keluar ${r.status ?? r.signal ?? r.error?.code})`);
  if (hasil.galat) throw new Error(`proxy/.env tidak dapat dipakai: ${hasil.galat}${hasil.pesan ? ` (${hasil.pesan})` : ""}`);
  return { chainId: BigInt(hasil.chainId) };
}

/** Mematikan proxy khusus jalan skenario dan menghapus konfigurasi sementaranya; mengembalikan baris keluarannya. */
async function matikanProxy() {
  if (!anak) return null;
  const a = anak;
  anak = null;
  if (a.exitCode === null) {
    const selesai = new Promise((r) => a.once("exit", r));
    a.kill();
    await Promise.race([selesai, tidur(5000)]);
  }
  hapusSementara();
  return keluaran;
}

module.exports = { klien, proxy, periksaKlien, sidikKode, isiKonfigurasi, pastikanPortProxyKosong, nyalakanProxy, matikanProxy,
  periksaEnvProxy, GalatLayanan };
