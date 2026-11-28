// Pembaca laporan audit perangkat, langkah 4.1–4.3 (Sistem B).
// Menghasilkan baris M7 (K19 keputusan kelima dan kedelapan) dan tabel penelaahan (K28 keputusan kelima)
// dari laporan mentah Slither, Mythril, dan Echidna jalan 1 (K29) di results/audit/varian<N>/.
// Tidak memakai pustaka baru; CSV M7 ditulis dengan shared/instrumentasi.js, sama dengan M1/M8.
//
// Dijalankan dari sistem\blockchain:   node audit\bacaAudit.js --varian 1 --commit 13a33f3
//   --commit = commit kode yang diaudit (ditulis ke kolom catatan M7, K19 kedelapan)
// Varian 2 dan 3 (Tahap 6, K29 tambahan versi 52):
//   node audit\bacaAudit.js --varian 2 --commit e4b74f6 --commit-echidna e2cc83d
//   --commit = commit tempat Slither dan Mythril dijalankan; --commit-echidna = commit jalan 1 Echidna.
//   Dengan --commit-echidna, log memuat sidik bytecode dan bukti bahwa sumber kontrak sama di kedua commit.
//
// Tafsiran yang dipakai (disetujui peneliti 3 November 2026; diajukan ke chat utama lewat Laporan 4.7):
//   1. satu baris per label asli perangkat: Slither 5, Mythril 3, Echidna 1; dikali mentah dan terkonfirmasi
//   2. Echidna tanpa label tingkat: tingkat=properti_dilanggar, skala=tinggi
//   3. kolom jaringan dikosongkan, seperti empat kolom konteks M7 lain
//   4. kolom waktu = saat pembacaan (diisi instrumentasi.js)
//   5. nilai di kolom catatan huruf kecil, mengikuti contoh K19 kelima
//   6. commit = commit yang dijalankan saat audit (argumen --commit); bila --commit-echidna diisi, baris
//      Echidna memakai commit itu (K29 tambahan versi 52: commit per perangkat)
//
// Bila ada temuan: jalan pertama menulis tabel penelaahan dengan status kosong lalu berhenti (kode 2).
// Peneliti mengisi status_penelaahan (terkonfirmasi atau ditolak; ditolak wajib beralasan) dengan
// penyunting teks, bukan Excel, lalu meng-commit-nya dan menjalankan ulang skrip ini.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const AKAR = path.resolve(__dirname, "..", ".."); // folder sistem (akar repositori)

// K19 kedelapan: skala bersama. Kunci = label asli perangkat (huruf kecil).
const SKALA = {
  slither: { high: "tinggi", medium: "sedang", low: "rendah", informational: "informasional", optimization: "informasional" },
  mythril: { high: "tinggi", medium: "sedang", low: "rendah" },
  echidna: { properti_dilanggar: "tinggi" },
};
const URUTAN_SKALA = ["tinggi", "sedang", "rendah", "informasional"];
const PROPERTI_ECHIDNA = ["I1", "I2", "I3", "I4", "I5"]; // invarian K26
const KONTRAK_VARIAN = { 1: "VarianStatis", 2: "VarianRotasiKunci", 3: "VarianPRE" };
const KOLOM_TELAAH = ["id", "perangkat", "detektor_atau_properti", "tingkat_asli", "skala", "lokasi", "status_penelaahan", "alasan"];
const STATUS_TELAAH = ["terkonfirmasi", "ditolak"];

class GalatAudit extends Error {}
const galat = (pesan) => { throw new GalatAudit(pesan); };

function git(...args) {
  return execFileSync("git", ["-C", AKAR, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}
function gitBerhasil(...args) {
  try { git(...args); return true; } catch { return false; }
}

function bacaArgumen(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!["--varian", "--commit", "--commit-echidna"].includes(argv[i]) || argv[i + 1] === undefined) galat(`argumen tidak dikenal: ${argv.slice(i).join(" ")}`);
    a[argv[i].slice(2)] = argv[i + 1];
  }
  if (!/^[123]$/.test(a.varian ?? "")) galat("--varian harus 1, 2, atau 3");
  if (!/^[0-9a-f]{7,40}$/.test(a.commit ?? "")) galat("--commit harus hash commit (7–40 karakter heksadesimal)");
  const ce = a["commit-echidna"];
  if (ce !== undefined && !/^[0-9a-f]{7,40}$/.test(ce)) galat("--commit-echidna harus hash commit (7–40 karakter heksadesimal)");
  return { varian: Number(a.varian), commit: a.commit, commitEchidna: ce };
}

// Berkas harus terlacak Git dan tanpa perubahan yang belum di-commit.
function wajibTercatat(rel) {
  if (!gitBerhasil("ls-files", "--error-unmatch", "--", rel)) galat(`${rel} belum terlacak Git; commit dulu`);
  if (git("status", "--porcelain", "--", rel) !== "") galat(`${rel} punya perubahan yang belum di-commit`);
}

// ---------- Pembaca laporan ----------

function bacaSlither(teks) {
  const d = JSON.parse(teks);
  if (d.success !== true || d.error !== null) galat(`laporan Slither tidak sukses (success=${d.success}, error=${JSON.stringify(d.error)})`);
  const kunci = Object.keys(d.results ?? {});
  if (kunci.some((k) => k !== "detectors")) galat(`results Slither memuat kunci yang tidak dikenal: ${kunci.join(", ")}`);
  const det = d.results.detectors ?? []; // tanpa temuan, Slither tidak menulis kunci detectors sama sekali
  if (!Array.isArray(det)) galat("results.detectors Slither bukan larik");
  return det.map((x) => {
    const tingkat = String(x.impact).toLowerCase();
    if (!(tingkat in SKALA.slither)) galat(`tingkat Slither tidak dikenal: ${x.impact} (${x.check})`);
    return { id: `slither:${x.id}`, perangkat: "slither", detektor: x.check, tingkatAsli: x.impact,
      tingkat, skala: SKALA.slither[tingkat], lokasi: x.first_markdown_element ?? "" };
  });
}

function bacaMythril(teks) {
  const d = JSON.parse(teks);
  if (!Array.isArray(d) || d.length !== 1) galat("laporan Mythril jsonv2 harus berisi tepat satu objek");
  const o = d[0];
  if (!Array.isArray(o.issues)) galat("issues Mythril bukan larik");
  if (Array.isArray(o.meta?.logs) && o.meta.logs.length > 0) galat(`Mythril mencatat ${o.meta.logs.length} log; periksa laporan`);
  const terpakai = new Map();
  const temuan = o.issues.map((x) => {
    const tingkat = String(x.severity).toLowerCase();
    if (!(tingkat in SKALA.mythril)) galat(`tingkat Mythril tidak dikenal: ${x.severity} (${x.swcID})`);
    // Lokasi ditulis mentah: indeks berkas pada sourceMap jsonv2 tidak selalu menunjuk ke sourceList
    // (UjiRentan: sourceMap 46:1:2 dengan sourceList satu berkas), sehingga tidak diterjemahkan ke baris.
    const sm = (x.locations ?? []).map((l) => l.sourceMap).join(" ");
    const dasar = `mythril:${x.swcID}:${sm}`;
    const n = (terpakai.get(dasar) ?? 0) + 1;
    terpakai.set(dasar, n);
    return { id: n === 1 ? dasar : `${dasar}#${n}`, perangkat: "mythril", detektor: `${x.swcID} ${x.swcTitle}`,
      tingkatAsli: x.severity, tingkat, skala: SKALA.mythril[tingkat], lokasi: sm ? `sourceMap ${sm}` : "" };
  });
  return { temuan, sourceList: o.sourceList ?? [] };
}

function bacaEchidna(teks) {
  const baris = teks.split(/\r?\n/);
  const analisis = baris.find((b) => b.startsWith("Analyzing contract: "));
  if (!analisis) galat("baris 'Analyzing contract:' tidak ditemukan di keluaran Echidna");
  const sasaran = analisis.slice("Analyzing contract: ".length);
  const i = sasaran.indexOf("contracts/");
  const harness = i >= 0 ? sasaran.slice(i) : sasaran; // jalur relatif terhadap blockchain, tanpa jalur absolut laptop
  const properti = new Map();
  for (const b of baris) {
    const m = b.match(/^(echidna_[A-Za-z0-9_]+): (.*)$/);
    if (!m) continue;
    if (properti.has(m[1])) galat(`properti Echidna muncul dua kali: ${m[1]}`);
    properti.set(m[1], m[2].trim());
  }
  const nama = [...properti.keys()];
  if (nama.length !== PROPERTI_ECHIDNA.length) galat(`Echidna: ${nama.length} properti, seharusnya ${PROPERTI_ECHIDNA.length} (I1–I5)`);
  for (const p of PROPERTI_ECHIDNA)
    if (nama.filter((n) => n.startsWith(`echidna_${p}_`)).length !== 1) galat(`Echidna: properti ${p} tidak ditemukan tepat sekali`);
  const hasil = nama.map((n) => {
    const s = properti.get(n);
    if (s === "passing") return { nama: n, status: s, dilanggar: false };
    if (/^failed/.test(s)) return { nama: n, status: s, dilanggar: true };
    galat(`status Echidna tidak dikenal untuk ${n}: "${s}"`);
  }).sort((a, b) => a.nama.localeCompare(b.nama));
  const angka = (label) => {
    const b = baris.find((x) => x.startsWith(`${label}: `));
    if (!b || !/^\d+$/.test(b.slice(label.length + 2))) galat(`baris '${label}' tidak ditemukan di keluaran Echidna`);
    return Number(b.slice(label.length + 2));
  };
  const temuan = hasil.filter((h) => h.dilanggar).map((h) => ({ id: `echidna:${h.nama}`, perangkat: "echidna",
    detektor: h.nama, tingkatAsli: "properti_dilanggar", tingkat: "properti_dilanggar", skala: "tinggi", lokasi: `${harness}:${h.nama}` }));
  return { temuan, hasil, harness, panggilan: angka("Total calls"), seed: angka("Seed") };
}

// ---------- CSV tabel penelaahan (RFC 4180) ----------

const selCsv = (v) => { const s = String(v ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const keCsv = (baris) => baris.map((b) => b.map(selCsv).join(",")).join("\n") + "\n";

function uraiCsv(teks) {
  const baris = []; let sel = ""; let b = []; let kutip = false;
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (kutip) {
      if (c === '"' && teks[i + 1] === '"') { sel += '"'; i++; }
      else if (c === '"') kutip = false;
      else sel += c;
    } else if (c === '"') kutip = true;
    else if (c === ",") { b.push(sel); sel = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && teks[i + 1] === "\n") i++;
      b.push(sel); baris.push(b); b = []; sel = "";
    } else sel += c;
  }
  if (kutip) galat("tabel penelaahan: tanda kutip tidak tertutup");
  if (sel !== "" || b.length) { b.push(sel); baris.push(b); }
  return baris;
}

const barisTelaah = (t) => [t.id, t.perangkat, t.detektor, t.tingkatAsli, t.skala, t.lokasi];

// Tabel yang sudah diisi peneliti harus memuat tepat temuan yang sama dengan laporan.
function bacaKeputusan(teks, temuan) {
  const [kepala, ...isi] = uraiCsv(teks);
  if (kepala?.join(",") !== KOLOM_TELAAH.join(",")) galat("kepala tabel penelaahan berubah");
  if (isi.length !== temuan.length) galat(`tabel penelaahan memuat ${isi.length} temuan, laporan memuat ${temuan.length}`);
  const keputusan = new Map();
  isi.forEach((r, k) => {
    if (r.length !== KOLOM_TELAAH.length) galat(`tabel penelaahan baris ${k + 2}: jumlah kolom ${r.length}`);
    const harap = barisTelaah(temuan[k]);
    harap.forEach((v, j) => { if (r[j] !== String(v)) galat(`tabel penelaahan baris ${k + 2}: kolom ${KOLOM_TELAAH[j]} tidak sama dengan laporan`); });
    const [status, alasan] = [r[6], r[7]];
    if (!STATUS_TELAAH.includes(status)) galat(`tabel penelaahan baris ${k + 2}: status_penelaahan harus terkonfirmasi atau ditolak`);
    if (status === "ditolak" && alasan.trim() === "") galat(`tabel penelaahan baris ${k + 2}: temuan ditolak wajib beralasan`);
    keputusan.set(r[0], status);
  });
  return keputusan;
}

// ---------- Ringkasan ----------

function tabelRingkas(temuan, keputusan) {
  const sel = (p, s) => {
    if (!Object.values(SKALA[p]).includes(s)) return "-";
    const m = temuan.filter((t) => t.perangkat === p && t.skala === s);
    return `${m.filter((t) => keputusan.get(t.id) === "terkonfirmasi").length} (${m.length})`;
  };
  const jumlah = (s) => {
    const m = temuan.filter((t) => t.skala === s);
    return `${m.filter((t) => keputusan.get(t.id) === "terkonfirmasi").length} (${m.length})`;
  };
  const kepala = ["", ...URUTAN_SKALA];
  const isi = [["Slither", ...URUTAN_SKALA.map((s) => sel("slither", s))], ["Mythril", ...URUTAN_SKALA.map((s) => sel("mythril", s))],
    ["Echidna", ...URUTAN_SKALA.map((s) => sel("echidna", s))], ["Jumlah", ...URUTAN_SKALA.map(jumlah)]];
  return [kepala, ...isi].map((r) => r.map((c, j) => (j === 0 ? c.padEnd(9) : c.padStart(14))).join("")).join("\n");
}

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

// ---------- Sidik kontrak antar-commit (K29 tambahan versi 52) ----------

// Blob Git atas teks sumber dengan akhir baris LF, sama dengan cara Git menyimpan berkas (core.autocrlf).
function blobGit(teks) {
  return execFileSync("git", ["-C", AKAR, "hash-object", "--no-filters", "--stdin"],
    { input: Buffer.from(teks.replace(/\r\n/g, "\n"), "utf8"), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
}

// Bukti bahwa kontrak yang diaudit Slither dan Mythril (commitA) sama dengan yang diuji Echidna (commitB):
// sumber kontrak varian, kontrak induk, dan setelan kompilasi sama di kedua commit; harness ada di commitB;
// artefak yang dibaca dikompilasi dari sumber itu; kode pemasangan kontrak tertanam di bytecode harness.
function sidikKontrak(varian, commitA, commitB, harness) {
  const nama = KONTRAK_VARIAN[varian];
  const sumber = ["blockchain/contracts/RekamMedisBase.sol", `blockchain/contracts/${nama}.sol`];
  const baris = [];
  const blobDi = (c, rel) => { try { return git("rev-parse", `${c}:${rel}`); } catch { return galat(`${rel} tidak ada di commit ${c}`); } };
  for (const rel of [...sumber, "blockchain/hardhat.config.js"]) {
    const [a, b] = [blobDi(commitA, rel), blobDi(commitB, rel)];
    if (a !== b) galat(`${rel} berbeda antara commit ${commitA} dan ${commitB}; kesamaan kontrak tidak terbukti`);
    baris.push(`  ${rel.padEnd(66)} blob ${a} (sama di kedua commit)`);
  }
  const [berkasHarness, namaHarness] = harness.split(":");
  const relHarness = `blockchain/${berkasHarness}`;
  baris.push(`  ${relHarness.padEnd(66)} blob ${blobDi(commitB, relHarness)} (harness di commit Echidna)`);

  const bacaJson = (p, apa) => {
    try { return JSON.parse(fs.readFileSync(p, "utf8")); }
    catch { return galat(`${apa} tidak terbaca: ${path.relative(AKAR, p)}; jalankan npx hardhat compile lalu ulangi`); }
  };
  const folderArtefak = path.join(AKAR, "blockchain", "artifacts", ...berkasHarness.split("/").slice(0, -1));
  const dirKontrak = path.join(AKAR, "blockchain", "artifacts", "contracts", `${nama}.sol`);
  const artefak = bacaJson(path.join(dirKontrak, `${nama}.json`), "artefak kontrak");
  const dbg = bacaJson(path.join(dirKontrak, `${nama}.dbg.json`), "berkas dbg artefak");
  const jalurBi = path.resolve(dirKontrak, String(dbg.buildInfo).replace(/\\/g, "/"));
  const bi = bacaJson(jalurBi, "build-info artefak");
  for (const rel of sumber) {
    const isi = bi.input?.sources?.[rel.slice("blockchain/".length)]?.content;
    if (typeof isi !== "string") galat(`build-info ${path.basename(jalurBi)} tidak memuat ${rel}`);
    if (blobGit(isi) !== blobDi(commitA, rel)) galat(`artefak ${nama} tidak dikompilasi dari ${rel} pada commit itu; jalankan npx hardhat compile lalu ulangi`);
  }
  const s = bi.input?.settings ?? {};
  baris.push(`  build-info ${path.basename(jalurBi)}: solc ${bi.solcLongVersion}, optimizer ${s.optimizer?.enabled ? `runs ${s.optimizer.runs}` : "mati"}, evmVersion ${s.evmVersion}; sumber kedua berkas = blob di atas`);
  const bita = (hex) => Buffer.from(String(hex).replace(/^0x/, ""), "hex");
  for (const k of ["bytecode", "deployedBytecode"]) {
    const buf = bita(artefak[k]);
    baris.push(`  ${nama} ${k.padEnd(16)} ${String(buf.length).padStart(5)} bita, SHA-256 ${sha256(buf)}`);
  }
  const artefakHarness = bacaJson(path.join(folderArtefak, path.basename(berkasHarness), `${namaHarness}.json`), "artefak harness");
  const [hb, kb] = [bita(artefakHarness.bytecode), bita(artefak.bytecode)];
  let kali = 0;
  for (let i = hb.indexOf(kb); i !== -1; i = hb.indexOf(kb, i + 1)) kali++;
  if (kali !== 1) galat(`kode pemasangan ${nama} tertanam ${kali} kali di bytecode ${namaHarness}, seharusnya tepat sekali`);
  baris.push(`  kode pemasangan ${nama} tertanam utuh tepat sekali di bytecode ${namaHarness}`);
  return baris;
}

// ---------- Utama ----------

async function utama() {
  const { varian, commit, commitEchidna } = bacaArgumen(process.argv.slice(2));
  const relFolder = `results/audit/varian${varian}`;
  const folder = path.join(AKAR, ...relFolder.split("/"));
  const masukan = { slither: `slither_varian${varian}.json`, mythril: `mythril_varian${varian}.json`, echidna: "echidna_jalan1.txt" };
  const keluar = { m7: `audit_varian${varian}_m7.csv`, telaah: `audit_varian${varian}_penelaahan.csv`, log: `audit_varian${varian}_m7_log.txt` };
  const log = [];
  const cetak = (s = "") => { console.log(s); log.push(s); };

  // Pemeriksaan sebelum membaca
  for (const k of ["m7", "log"]) if (fs.existsSync(path.join(folder, keluar[k]))) galat(`${relFolder}/${keluar[k]} sudah ada; tidak ditimpa`);
  if (!gitBerhasil("cat-file", "-e", `${commit}^{commit}`)) galat(`commit ${commit} tidak ditemukan`);
  const commitAudit = git("rev-parse", "--short=7", `${commit}^{commit}`);
  let commitEchidnaAudit = commitAudit; // tanpa --commit-echidna: satu commit untuk ketiga perangkat (seperti Varian 1)
  if (commitEchidna !== undefined) {
    if (!gitBerhasil("cat-file", "-e", `${commitEchidna}^{commit}`)) galat(`commit ${commitEchidna} tidak ditemukan`);
    commitEchidnaAudit = git("rev-parse", "--short=7", `${commitEchidna}^{commit}`);
  }
  wajibTercatat("blockchain/audit");
  wajibTercatat("shared/instrumentasi.js");
  for (const f of Object.values(masukan)) wajibTercatat(`${relFolder}/${f}`);
  const adaTelaah = fs.existsSync(path.join(folder, keluar.telaah));
  if (adaTelaah) wajibTercatat(`${relFolder}/${keluar.telaah}`);

  cetak(`=== Pembaca laporan audit, Varian ${varian} (M7 K19 kedelapan; tabel penelaahan K28 kelima) ===`);
  cetak(`waktu baca      : ${new Date().toISOString()}`);
  cetak(`commit skrip    : ${git("rev-parse", "HEAD")} (blockchain/audit dan shared/instrumentasi.js bersih)`);
  if (commitEchidna === undefined) cetak(`commit diaudit  : ${commitAudit} (ditulis ke kolom catatan M7)`);
  else cetak(`commit diaudit  : Slither dan Mythril ${commitAudit}, Echidna ${commitEchidnaAudit} (per perangkat, ditulis ke kolom catatan M7)`);
  cetak(`Node            : ${process.version}`);
  cetak("masukan (SHA-256 berkas di disk; blob di HEAD):");
  const isi = {};
  for (const [k, f] of Object.entries(masukan)) {
    const buf = fs.readFileSync(path.join(folder, f));
    isi[k] = buf.toString("utf8");
    cetak(`  ${f.padEnd(24)} ${sha256(buf)}  blob ${git("rev-parse", `HEAD:${relFolder}/${f}`)}`);
  }

  const slither = bacaSlither(isi.slither);
  const mythril = bacaMythril(isi.mythril);
  const echidna = bacaEchidna(isi.echidna);
  const temuan = [...slither, ...mythril.temuan, ...echidna.temuan];
  const ids = new Set(temuan.map((t) => t.id));
  if (ids.size !== temuan.length) galat("id temuan ganda");

  cetak();
  cetak(`Slither : success=true, ${slither.length} temuan mentah`);
  cetak(`Mythril : ${mythril.temuan.length} temuan mentah (sourceList: ${mythril.sourceList.join(", ")})`);
  cetak(`Echidna : jalan 1, ${echidna.harness}, seed ${echidna.seed}, total calls ${echidna.panggilan}`);
  for (const h of echidna.hasil) cetak(`  ${h.nama.padEnd(44)} ${h.dilanggar ? "DILANGGAR" : "lulus"} (${h.status})`);
  if (commitEchidna !== undefined) {
    cetak();
    cetak(`sidik kontrak (kesamaan antara ${commitAudit} dan ${commitEchidnaAudit}, K29 tambahan versi 52):`);
    for (const b of sidikKontrak(varian, commitAudit, commitEchidnaAudit, echidna.harness)) cetak(b);
  }

  // Tabel penelaahan
  let keputusan;
  if (!adaTelaah) {
    fs.writeFileSync(path.join(folder, keluar.telaah), keCsv([KOLOM_TELAAH, ...temuan.map((t) => [...barisTelaah(t), "", ""])]), { flag: "wx" });
    cetak();
    cetak(`tabel penelaahan ditulis: ${relFolder}/${keluar.telaah} (${temuan.length} temuan)`);
    if (temuan.length > 0) {
      console.log(">> BERHENTI: isi status_penelaahan (terkonfirmasi atau ditolak; ditolak wajib beralasan) dengan penyunting teks,");
      console.log("   commit tabel itu, lalu jalankan ulang skrip ini. M7 belum ditulis.");
      return 2;
    }
    keputusan = new Map();
  } else {
    keputusan = bacaKeputusan(fs.readFileSync(path.join(folder, keluar.telaah), "utf8"), temuan);
    cetak();
    cetak(`tabel penelaahan dibaca: ${relFolder}/${keluar.telaah} (${temuan.length} temuan, semuanya sudah ditelaah)`);
  }

  // Baris M7: satu per pasangan perangkat dan label asli, untuk mentah dan terkonfirmasi
  const { buatPencatat } = await import("../../shared/instrumentasi.js"); // modul ES dari folder shared
  const pencatat = buatPencatat({ varian, alamatKontrak: undefined, jaringan: undefined });
  let jumlahBaris = 0;
  for (const status of ["mentah", "terkonfirmasi"])
    for (const perangkat of Object.keys(SKALA))
      for (const [tingkat, skala] of Object.entries(SKALA[perangkat])) {
        const nilai = temuan.filter((t) => t.perangkat === perangkat && t.tingkat === tingkat
          && (status === "mentah" || keputusan.get(t.id) === "terkonfirmasi")).length;
        const commitBaris = perangkat === "echidna" ? commitEchidnaAudit : commitAudit;
        pencatat.catat({ kode: "M7", nomor: 1, nilai, catatan: { perangkat, tingkat, skala, status, commit: commitBaris } });
        jumlahBaris++;
      }
  fs.writeFileSync(path.join(folder, keluar.m7), pencatat.keCsv(), { flag: "wx" });

  cetak();
  cetak("Ringkasan M7 (terkonfirmasi, mentah dalam kurung; '-' = perangkat tidak punya tingkat itu):");
  cetak(tabelRingkas(temuan, keputusan));
  cetak();
  cetak(`M7 ditulis: ${relFolder}/${keluar.m7} (${jumlahBaris} baris)`);
  cetak(`>> KESIMPULAN: M7 Varian ${varian} ditulis, ${jumlahBaris} baris; temuan mentah ${temuan.length}, terkonfirmasi ${[...keputusan.values()].filter((s) => s === "terkonfirmasi").length}`);
  fs.writeFileSync(path.join(folder, keluar.log), log.join("\n") + "\n", { flag: "wx" });
  console.log(`log ditulis: ${relFolder}/${keluar.log}`);
  return 0;
}

utama().then((kode) => { process.exitCode = kode; }).catch((e) => {
  console.error(e instanceof GalatAudit ? `>> DITOLAK: ${e.message}` : e);
  process.exitCode = 1;
});
