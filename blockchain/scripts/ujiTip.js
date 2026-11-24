// Uji tip dan gerbang P6 Sepolia, langkah (2) Tahap 6 (K39 nomor 7 dan 8; bentuk uji tip K38 tambahan versi 49).
// Bukan data penelitian: hasilnya memilih tip pengukuran dan memeriksa apakah Sepolia menerima batas gas di atas 2^24.
// Uji tip: kiriman 0 ETH dari Account 1 ke alamatnya sendiri (batas gas 21.000), turun 0,003; 0,001; 0,0003; 0,0001
// gwei, tiga kiriman berurutan per tingkat, maxFeePerGas 10 x tip. Lulus bila 3 dari 3 masuk paling lambat 2 blok
// sesudah blok kirim. Uji berhenti pada tingkat pertama yang tidak lulus. Tip terpilih satu tingkat di atas tingkat
// terendah yang lulus (di atas 0,003 adalah 0,01); bila 0,003 tidak lulus, 0,01 gwei.
// Gerbang P6: tiga kiriman yang sama dengan batas gas 70 juta pada tip terpilih. Lulus bila ketiganya diterima dan
// masuk paling lambat 2 blok. Ditolak: berlaku tingkat cadangan K39 nomor 1. Lebih lambat: lapor sebelum pengukuran.
// Kiriman tertunda lebih dari 10 menit dibatalkan menurut K31 versi 37 (0,1/0,2 gwei) dan tingkatnya tidak lulus.
// Batas keras 0,0005 SepoliaETH (versi 49) untuk seluruh jalan, termasuk P6 dan pembatalan. Kiriman 0 ETH ke alamat
// sendiri tidak menjalankan kode, sehingga gas terpakainya paling banyak 21.000 berapa pun batas gasnya; biaya terburuk
// P6 karena itu diperiksa sebagai 21.000 x maxFeePerGas. Saldo tetap harus menutup 70 juta x maxFeePerGas.
// Setiap transaksi lewat PintuSepolia (sepolia46.js, tidak diubah): nonce dikelola sendiri, batas keras diperiksa
// sebelum kiriman, tunggu paling lama 10 menit, dan pencatatan per transaksi (blok kirim, blok masuk, tip, harga, gas).
// Jalankan dari folder blockchain:  npx hardhat run --network sepolia scripts/ujiTip.js
const fs = require("fs");
const path = require("path");
const util = require("util");
const { execFileSync } = require("child_process");
const { ethers, network } = require("hardhat");
const s46 = require("../skenario/sepolia46");

const TINGKAT_GWEI = ["0.003", "0.001", "0.0003", "0.0001"]; // K39 nomor 7, menurun
const DI_ATAS = { "0.003": "0.01", "0.001": "0.003", "0.0003": "0.001", "0.0001": "0.0003" }; // satu tingkat di atas
const PER_TINGKAT = 3;
const MAKS_SELISIH_BLOK = 2; // masuk paling lambat 2 blok sesudah blok kirim
const KALI_MAKS = 10n; // maxFeePerGas = 10 x tip
const GAS_KIRIM = 21000n; // batas gas uji tip; gas terpakai 12.000 bila EIP-2780 berlaku, 21.000 bila tidak
const GAS_P6 = 70_000_000n; // K39 nomor 8: batas gas +- 70 juta
const BATAS_KERAS = ethers.parseEther("0.0005");
const AKAR_REPO = path.join(__dirname, "../..");
const JALUR_DIPERIKSA = ["blockchain/scripts/ujiTip.js", "blockchain/skenario/sepolia46.js", "blockchain/hardhat.config.js"];
const FOLDER = path.join(AKAR_REPO, "results", "tahap6", "uji-tip");
const { gw, eth } = s46;

let sensor = (t) => String(t);
let berkasLog = null;
function cetak(teks) {
  const t = sensor(teks);
  console.log(t);
  if (berkasLog) fs.appendFileSync(berkasLog, `${t}\n`);
}

/** Kiriman diberi nama sesuai bagian uji; pembatalan tetap "pembatalan". Biaya terburuk P6 lihat kepala berkas. */
class PintuUjiTip extends s46.PintuSepolia {
  uraikan() {
    return this._membatalkan ? "pembatalan" : this.label;
  }
  async batalkan(nonce) {
    this._membatalkan = true;
    try { return await super.batalkan(nonce); } finally { this._membatalkan = false; }
  }
  async sendTransaction(tx, opsi = {}) {
    if (BigInt(tx.gasLimit) <= GAS_KIRIM) return super.sendTransaction(tx, opsi);
    const a = this.bersama.anggaran;
    const maks = (opsi.biaya ?? this.biaya).maks;
    const terburuk = GAS_KIRIM * maks;
    if (a.terpakai + terburuk > a.batas) {
      throw new s46.GalatBatasKeras(`batas keras: ${this.label} tidak dikirim; terpakai ${eth(a.terpakai)} + terburuk ` +
        `${eth(terburuk)} (${GAS_KIRIM} gas x ${gw(maks)} gwei) > ${eth(a.batas)} SepoliaETH`);
    }
    const lebih = (BigInt(tx.gasLimit) - GAS_KIRIM) * maks; // batas gas di atas 21.000 tidak dapat terpakai
    a.batas += lebih;
    try { return await super.sendTransaction(tx, opsi); } finally { a.batas -= lebih; }
  }
}

async function periksaNonce(p, alamat, saat) {
  const t = await s46.nonceTertunda(p, { pasien: alamat });
  if (t.pasien.pending !== t.pasien.latest) {
    throw new Error(`${saat}: ada transaksi tertunda pada Account 1 (nonce latest ${t.pasien.latest}, pending ` +
      `${t.pasien.pending}); berhenti dan lapor`);
  }
}

/**
 * Tiga kiriman 0 ETH ke alamat sendiri, berurutan. Lulus bila ketiganya masuk paling lambat 2 blok sesudah blok kirim.
 * Kiriman yang ditolak saat dikirim atau tertunda lebih dari 10 menit (lalu dibatalkan): tidak lulus, sisa kiriman
 * bagian itu tidak dikirim. Galat sesudah transaksi terkirim tidak ditafsirkan: diteruskan, jalan berhenti.
 */
async function tigaKiriman(pintu, { label, tip, maks, gasLimit }) {
  pintu.label = label;
  const h = { selisih: [], gas: [], sebab: null, ditolak: false, lulus: false };
  for (let i = 1; i <= PER_TINGKAT; i++) {
    const terkirimSebelum = pintu.bersama.terkirim;
    try {
      await pintu.sendTransaction({ to: pintu.address, value: 0n, data: "0x", gasLimit }, { biaya: { tip, maks } });
      const c = pintu.bersama.catatan.at(-1);
      h.selisih.push(c.blokMasuk - c.blokKirim);
      h.gas.push(c.gas);
    } catch (e) {
      if (e instanceof s46.GalatTertunda) {
        h.sebab = `kiriman ${i} tertunda > 10 menit, nonce ${e.nonce} dibatalkan (K31 versi 37)`;
        cetak(`TERTUNDA: ${label} kiriman ${i}; pembatalan nonce ${e.nonce} dengan 0,1/0,2 gwei`);
        try {
          await pintu.batalkan(e.nonce);
        } catch (e2) {
          if (e2 instanceof s46.GalatTertunda) {
            throw new Error(`pembatalan nonce ${e.nonce} juga tertunda > 10 menit; berhenti dan laporkan ke chat utama`);
          }
          throw e2;
        }
        break;
      }
      if (e instanceof s46.GalatBatasKeras || pintu.bersama.terkirim !== terkirimSebelum) throw e;
      h.ditolak = true;
      h.sebab = `kiriman ${i} ditolak saat dikirim: ${e.shortMessage ?? e.message}`;
      cetak(`DITOLAK: ${label} kiriman ${i}: ${e.shortMessage ?? e.message}`);
      break;
    }
  }
  h.lulus = !h.sebab && h.selisih.length === PER_TINGKAT && h.selisih.every((s) => s <= MAKS_SELISIH_BLOK);
  return h;
}

function ringkas(judul, h) {
  const tepat = h.selisih.filter((s) => s <= MAKS_SELISIH_BLOK).length;
  const gas = [...new Set(h.gas.map(String))].join("/") || "-";
  return `${judul}: ${h.lulus ? "LULUS" : "TIDAK LULUS"} (${tepat} dari ${PER_TINGKAT} masuk <= ${MAKS_SELISIH_BLOK} blok; ` +
    `selisih blok ${h.selisih.join(", ") || "-"}; gas terpakai ${gas}${h.sebab ? `; ${h.sebab}` : ""})`;
}

/** K39 nomor 7. `hasil` menurun dan berhenti pada tingkat pertama yang tidak lulus, sehingga yang lulus berada di depan. */
function pilihTip(hasil) {
  const lulus = hasil.filter((h) => h.lulus);
  return lulus.length === 0 ? "0.01" : DI_ATAS[lulus.at(-1).tingkat];
}

async function main() {
  if (network.name !== "sepolia") throw new Error("jalankan dengan --network sepolia");
  sensor = s46.buatSensor();
  const git = (...a) => execFileSync("git", a, { cwd: AKAR_REPO, encoding: "utf8" }).trim();
  const perubahan = git("status", "--porcelain", "--untracked-files=all", "--", ...JALUR_DIPERIKSA);
  if (perubahan) throw new Error(`uji tip ditolak: ada perubahan belum di-commit\n${perubahan}`);
  const commit = git("rev-parse", "HEAD");

  const [pasien] = await ethers.getSigners();
  if (!pasien.address.toLowerCase().startsWith(s46.AWALAN.pasien)) {
    throw new Error(`akun pertama .env bukan Account 1 (${s46.AWALAN.pasien}…)`);
  }
  const p = ethers.provider;
  const chainId = BigInt(await p.send("eth_chainId", []));
  if (chainId !== 11155111n) throw new Error(`chainId ${chainId}, bukan Sepolia`);
  await periksaNonce(p, pasien.address, "sebelum uji");
  const kode = await p.getCode(pasien.address);
  if (kode !== "0x") throw new Error(`Account 1 memiliki kode (${(kode.length - 2) / 2} bita); uji ditolak`);

  fs.mkdirSync(FOLDER, { recursive: true });
  const cap = new Date().toISOString().replace(/[:.]/g, "-");
  berkasLog = path.join(FOLDER, `uji_tip_${cap}_log.txt`);
  const berkasCsv = path.join(FOLDER, `uji_tip_${cap}_transaksi.csv`);
  const saldoAwal = await p.getBalance(pasien.address);
  const blokAwal = await p.getBlock("latest");
  cetak(`=== Uji tip dan gerbang P6 Sepolia, langkah (2) Tahap 6 — ${new Date().toISOString()} ===`);
  cetak(`commit ${commit}; Account 1 ${pasien.address}; saldo awal ${saldoAwal} wei; blok ${blokAwal.number}; ` +
    `batas gas blok ${blokAwal.gasLimit}; base fee ${gw(blokAwal.baseFeePerGas)} gwei`);
  cetak(`uji tip: tingkat ${TINGKAT_GWEI.join(", ")} gwei; ${PER_TINGKAT} kiriman per tingkat; maxFeePerGas ${KALI_MAKS} x tip; ` +
    `batas gas ${GAS_KIRIM}; lulus <= ${MAKS_SELISIH_BLOK} blok. P6: batas gas ${GAS_P6} pada tip terpilih. ` +
    `Batas keras ${eth(BATAS_KERAS)} SepoliaETH; batas tunda 10 menit`);
  cetak(await s46.ringkasRiwayatTip(p));

  // Baris per transaksi dari PintuSepolia menyebut "terpakai 4.6"; di sini yang dimaksud terpakai langkah (2)
  const catat = (s) => cetak(String(s).replace("terpakai 4.6", "terpakai langkah (2)"));
  const bersama = { anggaran: { batas: BATAS_KERAS, terpakai: 0n }, catatan: [], antarmuka: null, catat, terkirim: 0 };
  const pintu = new PintuUjiTip({ dasar: pasien, nama: "Pasien", biaya: null, bersama });
  const hasil = [];
  let berhenti = null;
  let terpilih = null;
  let p6 = null;
  try {
    for (const tingkat of TINGKAT_GWEI) {
      const tip = ethers.parseUnits(tingkat, "gwei");
      const maks = tip * KALI_MAKS;
      const base = (await p.getBlock("latest")).baseFeePerGas;
      if (base + tip > maks) {
        berhenti = `base fee ${gw(base)} gwei + tip ${tingkat} gwei > maxFeePerGas ${gw(maks)} gwei; di luar aturan`;
        break;
      }
      cetak(`--- uji tip ${tingkat} gwei, maxFeePerGas ${gw(maks)} gwei ---`);
      const h = await tigaKiriman(pintu, { label: "kiriman-uji-tip", tip, maks, gasLimit: GAS_KIRIM });
      h.tingkat = tingkat;
      hasil.push(h);
      cetak(ringkas(`tingkat ${tingkat} gwei`, h));
      if (!h.lulus) break;
    }
    if (berhenti) return;
    terpilih = pilihTip(hasil);
    cetak(`tip terpilih (K39 nomor 7): ${terpilih} gwei`);

    await periksaNonce(p, pasien.address, "sebelum P6");
    const tip = ethers.parseUnits(terpilih, "gwei");
    const maks = tip * KALI_MAKS;
    const saldo = await p.getBalance(pasien.address);
    const base = (await p.getBlock("latest")).baseFeePerGas;
    if (saldo < GAS_P6 * maks) {
      berhenti = `saldo ${eth(saldo)} < ${GAS_P6} x ${gw(maks)} gwei = ${eth(GAS_P6 * maks)} SepoliaETH; P6 tidak dijalankan`;
      return;
    }
    if (base + tip > maks) {
      berhenti = `base fee ${gw(base)} gwei + tip ${terpilih} gwei > maxFeePerGas ${gw(maks)} gwei; P6 tidak dijalankan`;
      return;
    }
    cetak(`--- gerbang P6: tip ${terpilih} gwei, maxFeePerGas ${gw(maks)} gwei, batas gas ${GAS_P6} ---`);
    p6 = await tigaKiriman(pintu, { label: "kiriman-p6", tip, maks, gasLimit: GAS_P6 });
    cetak(ringkas(`P6 ${terpilih} gwei`, p6));
  } finally {
    fs.writeFileSync(berkasCsv, s46.transaksiKeCsv(bersama.catatan));
    const saldoAkhir = await p.getBalance(pasien.address);
    cetak("=== ringkasan ===");
    for (const h of hasil) cetak(ringkas(`tingkat ${h.tingkat} gwei`, h));
    if (berhenti) cetak(`BERHENTI: ${berhenti}; laporkan ke chat utama`);
    if (terpilih) cetak(`tip terpilih (K39 nomor 7): ${terpilih} gwei; maxFeePerGas ${gw(ethers.parseUnits(terpilih, "gwei") * KALI_MAKS)} gwei`);
    if (p6) {
      cetak(ringkas(`gerbang P6 ${terpilih} gwei`, p6));
      cetak(p6.lulus ? "P6 LULUS: batas gas di atas 2^24 diterima dan masuk <= 2 blok"
        : p6.ditolak ? "P6 DITOLAK: menurut K39 nomor 8 berlaku tingkat cadangan nomor 1; laporkan isi penolakan"
          : "P6 TIDAK LULUS (diterima tetapi lebih lambat atau tertunda): lapor sebelum pengukuran");
    } else {
      cetak("gerbang P6 tidak dijalankan");
    }
    cetak(`terpakai ${bersama.anggaran.terpakai} wei (${eth(bersama.anggaran.terpakai)} SepoliaETH) dari batas ` +
      `${eth(BATAS_KERAS)}; saldo akhir ${saldoAkhir} wei; selisih saldo ${saldoAwal - saldoAkhir} wei`);
    cetak(`berkas: ${path.relative(AKAR_REPO, berkasLog)}; ${path.relative(AKAR_REPO, berkasCsv)}`);
  }
}

main().catch((e) => {
  const t = sensor(util.inspect(e));
  console.error(t);
  if (berkasLog) fs.appendFileSync(berkasLog, `GALAT: ${t}\n`);
  process.exitCode = 1;
});
