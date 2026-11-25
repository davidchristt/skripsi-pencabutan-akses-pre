// Pendanaan 38 akun turunan pengukuran Tahap 6 dari Account 1 (K39 nomor 5 dan 6; rancangan disetujui peneliti
// 25 November 2026). Dana per akun = gas rancangan RA2 akun itu × maxFeePerGas × 1,5, ditambah cadangan satu transaksi
// terbesarnya (batas gas × 1,015 × maxFeePerGas) dan satu kiriman pengembalian (21.000 × maxFeePerGas). Sisa dana
// dikembalikan ke Account 1 sesudah Tahap 6.
// Urutan: periksa commit, jaringan, Account 1, dan ke-38 akun; cetak rencana; tunggu ketikan "DANAI <jumlah>"; kirim
// berurutan lewat PintuTahap6 (tip 0,0003 gwei, maxFeePerGas 0,003 gwei, batas gas 300.000). Setiap kiriman ke akun
// baru harus terpakai tepat 204.600 gas; kiriman pertama jalan adalah kalibrasi pembuka (K39 nomor 6). Bukan 204.600,
// saldo penerima tidak sama dengan dana, atau tertunda lebih dari 10 menit (dibatalkan 0,1/0,2 gwei): berhenti dan lapor.
// Akun yang saldonya sudah cukup dilewati, sehingga jalan ulang sesudah terputus tidak mendanai dua kali; akun yang
// bersaldo sebagian atau sudah pernah mengirim transaksi membuat skrip berhenti sebelum mengirim apa pun.
// Batas keras jalan ini: biaya gas terburuk rencana (setiap kiriman batas gas × maxFeePerGas, ditambah satu pembatalan).
// Biaya gas pendanaan dihitung ke batas keras pengukuran 0,0044; nilai kiriman tidak, karena tetap milik peneliti.
// Log dan CSV transaksi di results/tahap6/pendanaan/, tanpa URL, kunci, dan alamat penuh.
// Jalankan dari folder blockchain:  node pengukuran/danaiAkun.js
const fs = require("fs");
const path = require("path");
const util = require("util");
const readline = require("readline");
const s6 = require("./sepolia6");

const AKAR_REPO = path.join(__dirname, "..", "..");
const FOLDER = path.join(AKAR_REPO, "results", "tahap6", "pendanaan");
const JALUR_DIPERIKSA = ["blockchain/pengukuran/danaiAkun.js", "blockchain/pengukuran/sepolia6.js",
  "blockchain/pengukuran/akun.js", "blockchain/skenario/sepolia46.js", "blockchain/package.json",
  "blockchain/package-lock.json"];
const { BIAYA, eth, gw, pendek } = s6;
const MAKS = BIAYA.ukur.maks;
const GAS_KIRIM = 300_000n; // batas gas kiriman pendanaan; terpakai harus 204.600

// Gas rancangan RA2 per akun turunan: [seluruh transaksi akun itu, transaksi terbesarnya]. Sumber: model anggaran
// Sistem D (simulasi aturan Amsterdam, Catatan Pengerjaan Tahap 6 bagian 3.3 dan 6.4). Penerima: daftarkanKunciPublik
// sekali per varian (kunci verifikasi Varian 3 hanya didaftarkan pasien).
const GAS_RA2 = {
  "pasien-d1-r0": [802_600_744n, 1_719_463n],
  "pasien-d1-r1": [271_017_212n, 2_279_209n],
  "pasien-d1-r5": [436_865_739n, 4_959_353n],
  "pasien-d1-r10": [683_412_354n, 8_309_533n],
  "pasien-m2-n1": [63_660_320n, 1_719_463n],
  "pasien-m2-n10": [483_655_319n, 6_865_980n],
  "pasien-m2-n50": [2_350_299_759n, 33_792_620n],
  penerima: [1_057_386n, 352_474n],
};
// Kebutuhan Account 1 sendiri pada dasar yang sama (4.716.410.902 gas, transaksi terbesar 67.450.920): sisa saldonya
// sesudah pendanaan harus paling sedikit sebesar ini
const GAS_ACCOUNT1 = [4_716_410_902n, 67_450_920n];

const cadangan = (t) => ((t * 1015n + 999n) / 1000n) * MAKS; // batas gas transaksi terbesar × 1,015 × maxFeePerGas
const dasarDana = ([g, t]) => (g * MAKS * 3n) / 2n + cadangan(t);
const dana = (nama) => dasarDana(GAS_RA2[nama.startsWith("penerima-") ? "penerima" : nama]) + 21_000n * MAKS;
const KEBUTUHAN_ACCOUNT1 = dasarDana(GAS_ACCOUNT1);

let sensor = (t) => String(t);
let berkasLog = null;
const tunda = []; // baris sebelum berkas log ada; ditulis ke log sesudah konfirmasi
function cetak(teks) {
  const t = sensor(teks);
  console.log(t);
  if (berkasLog) fs.appendFileSync(berkasLog, `${t}\n`);
  else tunda.push(t);
}

function tanya(pertanyaan) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((selesai) => {
    rl.on("close", () => selesai(null));
    rl.on("SIGINT", () => rl.close());
    rl.question(pertanyaan, (jawab) => { selesai(jawab); rl.close(); });
  });
}

/** Keadaan satu akun turunan: "danai", "lewati", atau masalah (string) yang menghentikan skrip. */
async function keadaan(p, x) {
  const a = x.dompet.address;
  const [saldo, latest, pending, kode] = await Promise.all([p.getBalance(a),
    p.send("eth_getTransactionCount", [a, "latest"]), p.send("eth_getTransactionCount", [a, "pending"]), p.getCode(a)]);
  const target = dana(x.nama);
  const k = { x, saldo, target, nonce: BigInt(latest), tertunda: BigInt(pending) };
  if (kode !== "0x") return { ...k, masalah: "berkode" };
  if (k.nonce > 0n || k.tertunda > 0n) return { ...k, masalah: `sudah mengirim transaksi (nonce ${k.nonce}, tertunda ${k.tertunda})` };
  if (saldo >= target) return { ...k, status: "lewati" };
  if (saldo > 0n) return { ...k, masalah: `saldo sebagian ${eth(saldo)} dari ${eth(target)}` };
  return { ...k, status: "danai" };
}

async function main() {
  const { peserta } = s6.muatPeserta();
  sensor = s6.buatSensor(process.env, peserta);
  const commit = s6.periksaCommit(AKAR_REPO, JALUR_DIPERIKSA);
  const p = s6.buatPenyedia();
  await s6.periksaJaringan(p);
  const [account1, ...turunan] = peserta;
  if (turunan.length !== 38) throw new Error(`akun turunan ${turunan.length}, bukan 38`);

  const a1 = account1.dompet.address;
  if ((await p.getCode(a1)) !== "0x") throw new Error("Account 1 memiliki kode; ditolak");
  const n1 = (await s6.nonceTertunda(p, { account1: a1 })).account1;
  if (n1.pending !== n1.latest) {
    throw new Error(`ada transaksi tertunda pada Account 1 (nonce latest ${n1.latest}, pending ${n1.pending}); berhenti dan lapor`);
  }

  cetak(`=== Pendanaan akun turunan Tahap 6 (K39 nomor 5 dan 6) — ${new Date().toISOString()} ===`);
  cetak(`commit ${commit}; chainId ${s6.CHAIN_ID}; Account 1 ${pendek(a1)}`);
  const daftar = [];
  for (const x of turunan) daftar.push(await keadaan(p, x));
  for (const k of daftar) {
    cetak(`  ${String(k.x.i).padStart(2)}  ${k.x.nama.padEnd(14)} ${pendek(k.x.dompet.address)}  dana ${eth(k.target).padEnd(20)} ` +
      (k.masalah ? `MASALAH: ${k.masalah}` : k.status === "lewati" ? `lewati (saldo ${eth(k.saldo)})` : "danai"));
  }
  const masalah = daftar.filter((k) => k.masalah);
  if (masalah.length > 0) {
    throw new Error(`${masalah.length} akun tidak dalam keadaan yang diharapkan; tidak ada transaksi dikirim. Laporkan ke chat utama`);
  }
  const danai = daftar.filter((k) => k.status === "danai");
  const lewati = daftar.length - danai.length;
  if (danai.length === 0) {
    cetak(`semua ${lewati} akun sudah berdana; tidak ada transaksi`);
    return;
  }

  const jumlahDana = danai.reduce((s, k) => s + k.target, 0n);
  const batasGas = BigInt(danai.length) * GAS_KIRIM * MAKS + s6.GAS_BATAL * BIAYA.batal.maks; // + satu pembatalan
  const blok = await p.getBlock("latest");
  const saldoAwal = await p.getBalance(a1, blok.number); // saldo awal dan akhir dibaca pada blok tertentu
  const sisa = saldoAwal - jumlahDana - batasGas;
  cetak(`rencana: ${danai.length} akun didanai, ${lewati} dilewati; jumlah dana ${eth(jumlahDana)} SepoliaETH; biaya gas ` +
    `terburuk ${eth(batasGas)} (batas keras jalan ini); tip ${gw(BIAYA.ukur.tip)} gwei, maxFeePerGas ${gw(MAKS)} gwei, ` +
    `batas gas ${GAS_KIRIM}`);
  cetak(`saldo Account 1 ${eth(saldoAwal)}; sisa terburuk sesudah pendanaan ${eth(sisa)}; kebutuhan Account 1 sendiri ` +
    `${eth(KEBUTUHAN_ACCOUNT1)} SepoliaETH`);
  cetak(`blok ${blok.number}; batas gas blok ${blok.gasLimit}; base fee ${gw(blok.baseFeePerGas)} gwei`);
  if (sisa < KEBUTUHAN_ACCOUNT1) throw new Error("sisa saldo Account 1 di bawah kebutuhannya sendiri; tidak ada transaksi dikirim");
  if (blok.baseFeePerGas + BIAYA.ukur.tip > MAKS) {
    throw new Error(`base fee ${gw(blok.baseFeePerGas)} gwei + tip > maxFeePerGas ${gw(MAKS)} gwei; di luar aturan, tidak ada transaksi dikirim`);
  }

  const kata = `DANAI ${danai.length}`;
  const jawab = await tanya(`Ketik ${kata} lalu Enter untuk mengirim ${danai.length} kiriman (selain itu: batal): `);
  if ((jawab ?? "").trim() !== kata) {
    console.log("dibatalkan; tidak ada transaksi dikirim");
    return;
  }

  fs.mkdirSync(FOLDER, { recursive: true });
  const cap = new Date().toISOString().replace(/[:.]/g, "-");
  berkasLog = path.join(FOLDER, `pendanaan_${cap}_log.txt`);
  const berkasCsv = path.join(FOLDER, `pendanaan_${cap}_transaksi.csv`);
  fs.writeFileSync(berkasLog, tunda.map((t) => `${t}\n`).join(""));
  cetak(`konfirmasi "${kata}" diterima ${new Date().toISOString()}`);
  cetak(await s6.ringkasRiwayatTip(p));

  const bersama = { anggaran: { batas: batasGas, terpakai: 0n }, catatan: [], antarmuka: null, catat: cetak, terkirim: 0 };
  const pintu = new s6.PintuTahap6({ dompet: account1.dompet, provider: p, nama: "account1", bersama });
  let berhenti = null;
  let berhasil = 0;
  try {
    for (const [j, k] of danai.entries()) {
      const a = k.x.dompet.address;
      if ((await p.getBalance(a)) !== 0n) { berhenti = `saldo ${k.x.nama} tidak lagi 0 sebelum dikirim`; break; }
      try {
        await pintu.sendTransaction({ to: a, value: k.target, data: "0x", gasLimit: GAS_KIRIM },
          { fungsi: "pendanaan", ke: k.x.nama });
      } catch (e) {
        if (!(e instanceof s6.GalatTertunda)) throw e;
        cetak(`TERTUNDA: kiriman ke ${k.x.nama}; pembatalan nonce ${e.nonce} dengan 0,1/0,2 gwei (K31 versi 37)`);
        try {
          await pintu.batalkan(e.nonce);
        } catch (e2) {
          if (e2 instanceof s6.GalatTertunda) throw new Error(`pembatalan nonce ${e.nonce} juga tertunda > 10 menit`);
          throw e2;
        }
        berhenti = `kiriman ke ${k.x.nama} tertunda lebih dari 10 menit dan dibatalkan`;
        break;
      }
      const c = bersama.catatan.at(-1);
      const kal = j === 0 ? "kalibrasi pembuka (K39 nomor 6)" : "kalibrasi";
      if (c.gas !== s6.GAS_AKUN_BARU) {
        berhenti = `${kal}: gas terpakai ${c.gas}, bukan ${s6.GAS_AKUN_BARU} (kiriman ke ${k.x.nama})`;
        break;
      }
      const saldo = await s6.ulangi(`saldo ${k.x.nama}`, () => p.getBalance(a, c.blokMasuk));
      if (saldo !== k.target) { berhenti = `saldo ${k.x.nama} di blok ${c.blokMasuk} ${saldo} wei, bukan ${k.target}`; break; }
      berhasil += 1;
      cetak(`  ${kal} sesuai: ${k.x.nama} gas ${c.gas}; saldo ${eth(saldo)} SepoliaETH (${berhasil}/${danai.length})`);
    }
  } finally {
    fs.writeFileSync(berkasCsv, s6.transaksiKeCsv(bersama.catatan));
    const blokAkhir = bersama.catatan.reduce((m, c) => (c.blokMasuk > m ? c.blokMasuk : m), blok.number);
    const saldoAkhir = await s6.ulangi("saldo akhir Account 1", () => p.getBalance(a1, blokAkhir));
    const masuk = bersama.catatan.filter((c) => c.status === 1);
    const nilai = masuk.reduce((s, c) => s + c.nilai, 0n);
    const gas = bersama.catatan.reduce((s, c) => s + c.biaya, 0n);
    cetak("=== ringkasan ===");
    if (berhenti) cetak(`BERHENTI: ${berhenti}; laporkan ke chat utama`);
    const kiriman = masuk.filter((c) => c.fungsi === "pendanaan").length;
    cetak(`kiriman pendanaan masuk blok ${kiriman}, lolos pemeriksaan ${berhasil}, dari ${danai.length} rencana ` +
      `(dilewati ${lewati}); nilai terkirim ${nilai} wei ` +
      `(${eth(nilai)} SepoliaETH); biaya gas ${gas} wei (${eth(gas)} SepoliaETH), dihitung ke batas keras pengukuran ` +
      `${eth(s6.BATAS_KERAS.pengukuran)} SepoliaETH`);
    cetak(`saldo Account 1: awal ${saldoAwal} wei (blok ${blok.number}), akhir ${saldoAkhir} wei (blok ${blokAkhir}); ` +
      `selisih ${saldoAwal - saldoAkhir} wei ` +
      `${saldoAwal - saldoAkhir === nilai + gas ? "= nilai + biaya gas" : `≠ nilai + biaya gas (${nilai + gas}); periksa`}`);
    cetak(`berkas: ${path.relative(AKAR_REPO, berkasLog)}; ${path.relative(AKAR_REPO, berkasCsv)}`);
  }
  if (berhenti) process.exitCode = 1;
}

main().catch((e) => {
  const t = sensor(util.inspect(e));
  console.error(t);
  if (berkasLog) fs.appendFileSync(berkasLog, `GALAT: ${t}\n`);
  process.exitCode = 1;
});
