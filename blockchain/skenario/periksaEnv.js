// Pemeriksa .env untuk jalan Sepolia (K31 versi 37 dan 38). Hanya membaca: tidak mengirim transaksi apa pun.
// Tidak pernah mencetak nilai variabel. Yang dicetak hanya nama variabel, status, format, alamat sebatas 0x + 5
// karakter, chainId, saldo, dan harga gas. Setiap baris keluaran disaring lebih dahulu (URL RPC dan kunci -> [RAHASIA]).
// Jalankan dari folder blockchain:  node skenario/periksaEnv.js
const fs = require("fs");
const path = require("path");
const util = require("util");
const { ethers } = require("ethers");
const s46 = require("./sepolia46"); // biaya, batas keras, gas simulasi Amsterdam, dan bukti pendanaan (K31 versi 37)

const BERKAS_ENV = path.join(__dirname, "../.env");
const AWALAN_RPC = "https://eth-sepolia.g.alchemy.com/v2/"; // Alchemy, Ethereum Sepolia (K31)
const CHAIN_SEPOLIA = 11155111n;
const AKAR_REPO = path.join(__dirname, "../..");
// Peran dan awalan alamat (lima karakter sesudah 0x; Catatan Tahap 4 bagian 6). Gas per akun: simulasi aturan
// Amsterdam (sepolia46.js), menggantikan angka Hardhat lokal versi 32 yang tidak berlaku sejak Glamsterdam
const PERAN = {
  KUNCI_PASIEN: { kunci: "pasien", nama: "Pasien", awalan: s46.AWALAN.pasien },
  KUNCI_RUMAH_SAKIT: { kunci: "rumahSakit", nama: "Rumah Sakit", awalan: s46.AWALAN.rumahSakit },
  KUNCI_DOKTER: { kunci: "dokter", nama: "Dokter", awalan: s46.AWALAN.dokter },
};
// 20 akun bawaan Hardhat diturunkan dari frasa umum Hardhat; kuncinya diketahui umum, dilarang di Sepolia (K18)
const FRASA_HARDHAT = "test test test test test test test test test test test junk";

let saring = (t) => String(t); // diganti penyaring sepolia46 sesudah .env dibaca: URL, kunci, dan alamat penuh
const sensor = (teks) => saring(teks);
const cetak = (s) => console.log(sensor(s));
const alamatPendek = (a) => `${a.slice(0, 7).toLowerCase()}…`;
const eth = (wei) => Number(ethers.formatEther(wei)).toFixed(6);
const gwei = (wei) => ethers.formatUnits(wei, "gwei"); // angka penuh, tanpa pembulatan

/** Status satu kunci privat: format, alamat turunan, kecocokan peran, dan larangan akun uji Hardhat. */
function periksaKunci(nilai, harapan, alamatHardhat) {
  if (nilai === undefined) return { ok: false, teks: "HILANG" };
  if (nilai.trim() === "") return { ok: false, teks: "KOSONG" };
  const hex = nilai.trim().replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return { ok: false, teks: "ada, FORMAT SALAH (harus 64 karakter heksadesimal, boleh diawali 0x)" };
  const alamat = new ethers.Wallet(`0x${hex}`).address.toLowerCase();
  if (alamatHardhat.has(alamat)) return { ok: false, teks: `ada, alamat ${alamatPendek(alamat)} = AKUN UJI HARDHAT, DILARANG di Sepolia (K18)` };
  if (!alamat.startsWith(harapan.awalan)) {
    return { ok: false, teks: `ada, format sesuai, alamat ${alamatPendek(alamat)} TIDAK COCOK dengan ${harapan.nama} (${harapan.awalan}…)` };
  }
  return { ok: true, alamat, teks: `ada, format sesuai, alamat ${alamatPendek(alamat)} cocok dengan ${harapan.nama}` };
}

function periksaUrl(nilai) {
  if (nilai === undefined) return { ok: false, teks: "HILANG" };
  if (nilai.trim() === "") return { ok: false, teks: "KOSONG" };
  const v = nilai.trim();
  if (!v.startsWith(AWALAN_RPC) || v.length <= AWALAN_RPC.length || /\s/.test(v)) {
    return { ok: false, teks: `ada, FORMAT SALAH (harus diawali ${AWALAN_RPC} dan diikuti kunci API)` };
  }
  return { ok: true, teks: "ada, format sesuai (Alchemy, Ethereum Sepolia)" };
}

/**
 * Pemeriksaan jaringan, hanya membaca (K31 versi 37): chainId, jalan pertama atau ulang, nonce tertunda, bukti
 * pendanaan, batas keras 0,01, saldo, harga gas terhadap maxFeePerGas, dan riwayat tip. Ketentuannya sama dengan
 * pemeriksaan awal jalankan.js, sehingga "SIAP" di sini berarti jalan resmi tidak akan ditolak karena hal ini.
 */
async function periksaJaringan(url, akun) {
  const p = new ethers.JsonRpcProvider(url, undefined, { staticNetwork: ethers.Network.from(CHAIN_SEPOLIA) });
  const hasil = [];
  const tambah = (ok, teks) => hasil.push({ ok, teks });
  try {
    const chainId = BigInt(await p.send("eth_chainId", []));
    const chainOk = chainId === CHAIN_SEPOLIA;
    tambah(chainOk, `chainId ${chainId}${chainOk ? " (Sepolia)" : " BUKAN Sepolia (11155111)"}`);
    const alamat = Object.fromEntries(akun.map((a) => [a.kunci, a.alamat]));

    // Biaya jalan berikut dari jenis jalan tidak dipakai di results/ (K31 versi 37 dan 38); sama dengan jalankan.js
    const kd = s46.keadaanJalan(AKAR_REPO);
    const tidakDipakai = kd.berkas.map((x) => x.berkas);
    tambah(!kd.tolak, kd.tolak
      ? `JALAN DITOLAK: ${kd.tolak.toUpperCase()}`
      : `jalan berikut: percobaan ke-${kd.percobaan}, ${s46.uraianBiaya(kd.status)}; log jalan tidak dipakai: ` +
        `${kd.berkas.length} (lokal ${kd.lokal}, tertunda ${kd.tertunda})`);
    const biaya = s46.BIAYA[kd.status];

    // IPFS (K31 versi 38): sama dengan pemeriksaan awal jalankan.js
    try {
      const ipfs = await s46.periksaIpfs();
      tambah(true, `IPFS: objek uji ${ipfs.bita} bita diunggah dan diunduh utuh (CID ${ipfs.cid})`);
    } catch (e) {
      tambah(false, e.message.toUpperCase());
    }

    for (const [k, x] of Object.entries(await s46.nonceTertunda(p, alamat))) {
      const ok = x.pending === x.latest;
      tambah(ok, `nonce ${s46.NAMA_PERAN[k]}: latest ${x.latest}, pending ${x.pending}${ok ? "" : " ADA TRANSAKSI TERTUNDA"}`);
    }

    // Bukti pendanaan: hash di pendanaan.md dicocokkan dengan rantai
    let pendanaan = null;
    try {
      pendanaan = await s46.periksaPendanaan(p, AKAR_REPO, alamat);
      for (const n of ["1", "2"]) {
        const x = pendanaan[n];
        tambah(x.ok, x.ok
          ? `transfer pendanaan ${n}: blok ${x.t.blok}, ${x.nilai} SepoliaETH ke ${s46.NAMA_PERAN[x.ke]}, biaya ${s46.eth(x.t.biaya)}: cocok dengan rantai`
          : `transfer pendanaan ${n}: ${x.alasan.toUpperCase()}`);
      }
    } catch (e) {
      tambah(false, `pendanaan.md TIDAK TERBACA (${e.code ?? e.message})`);
    }

    // Batas keras 0,01: terpakai (transfer 2 dan jalan tidak dipakai) + perkiraan terburuk jalan berikut
    if (pendanaan?.["2"]?.ok) {
      const { terpakai, rincian } = await s46.hitungTerpakai(p, pendanaan, tidakDipakai);
      const terburuk = s46.GAS_SIMULASI_TOTAL * biaya.maks;
      const ok = terpakai + terburuk <= s46.BATAS_KERAS;
      tambah(ok, `batas keras: terpakai ${s46.eth(terpakai)} (${rincian.join("; ")}) + jalan berikut paling banyak ` +
        `${s46.eth(terburuk)} = ${s46.eth(terpakai + terburuk)}; batas ${s46.eth(s46.BATAS_KERAS)}: ${ok ? "cukup" : "MELAMPAUI"}`);
    }

    // Saldo: gas simulasi per akun × 0,2 gwei, harga terburuk yang mungkin dipakai (jalan ulang), sehingga
    // jalan ulang tidak tertahan karena saldo
    for (const a of akun) {
      const saldo = await p.getBalance(a.alamat);
      const butuh = s46.gasSimulasiAkun(a.nama) * s46.BIAYA.ulang.maks;
      const cukup = saldo >= butuh;
      tambah(cukup, `saldo ${a.nama} ${alamatPendek(a.alamat)}: ${eth(saldo)} SepoliaETH (kebutuhan terburuk ` +
        `${s46.gasSimulasiAkun(a.nama)} gas × ${gwei(s46.BIAYA.ulang.maks)} gwei = ${eth(butuh)}) ${cukup ? "cukup" : "KURANG"}`);
    }

    // Harga: base fee + tip tidak melampaui maxFeePerGas (K31 versi 37)
    const blok = await p.getBlock("latest");
    const total = blok.baseFeePerGas + biaya.tip;
    const hargaOk = total <= biaya.maks;
    tambah(hargaOk, `harga gas blok ${blok.number}: base fee ${gwei(blok.baseFeePerGas)} + tip ${gwei(biaya.tip)} = ${gwei(total)} gwei; ` +
      `batas ${gwei(biaya.maks)} gwei: ${hargaOk ? "di bawah batas" : "DI ATAS BATAS, 4.6 ditunda (K31)"}`);
    // Riwayat tip yang benar-benar dibayar (informasi, bukan syarat)
    tambah(true, await s46.ringkasRiwayatTip(p));
  } catch (e) {
    tambah(false, `galat jaringan: ${util.inspect(e)}`);
  } finally {
    p.destroy();
  }
  return hasil;
}

async function main() {
  cetak("\n=== Pemeriksaan .env (K31 versi 37 dan 38): nilai tidak pernah dicetak ===");
  try {
    process.loadEnvFile(BERKAS_ENV);
  } catch (e) {
    cetak(`     berkas sistem\\blockchain\\.env TIDAK DITEMUKAN atau tidak terbaca (${e.code ?? "galat"})`);
    process.exitCode = 1;
    return;
  }
  // Notepad lama dapat menyimpan UTF-8 dengan BOM, sehingga nama variabel pertama tidak dikenali
  if (fs.readFileSync(BERKAS_ENV).subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))) {
    cetak("     berkas .env diawali BOM: simpan ulang sebagai UTF-8 tanpa BOM");
  }
  saring = s46.buatSensor(process.env);
  cetak("     berkas sistem\\blockchain\\.env: ada");

  const akar = ethers.HDNodeWallet.fromPhrase(FRASA_HARDHAT, undefined, "m/44'/60'/0'/0");
  const alamatHardhat = new Set(Array.from({ length: 20 }, (_, i) => akar.deriveChild(i).address.toLowerCase()));

  let semuaOk = true;
  const url = periksaUrl(process.env.SEPOLIA_RPC_URL);
  cetak(`     SEPOLIA_RPC_URL: ${url.teks}`);
  semuaOk &&= url.ok;
  const akun = [];
  for (const [nama, harapan] of Object.entries(PERAN)) {
    const k = periksaKunci(process.env[nama], harapan, alamatHardhat);
    cetak(`     ${nama}: ${k.teks}`);
    semuaOk &&= k.ok;
    if (k.ok) akun.push({ ...harapan, alamat: k.alamat });
  }

  if (url.ok && akun.length === 3) {
    cetak("\n=== Pemeriksaan jaringan Sepolia (hanya membaca) ===");
    for (const h of await periksaJaringan(process.env.SEPOLIA_RPC_URL.trim(), akun)) {
      cetak(`     ${h.teks}`);
      semuaOk &&= h.ok;
    }
  } else {
    cetak("     pemeriksaan jaringan dilewati: perbaiki isian .env lebih dahulu");
  }
  cetak(`  >> KESIMPULAN: ${semuaOk ? "SIAP untuk 4.6" : "BELUM SIAP (lihat baris bertanda huruf kapital di atas)"}`);
  process.exitCode = semuaOk ? 0 : 1;
}

if (require.main === module) main().catch((e) => { console.error(sensor(util.inspect(e))); process.exitCode = 1; });
module.exports = { main, periksaKunci, periksaUrl, periksaJaringan, sensor, PERAN };
