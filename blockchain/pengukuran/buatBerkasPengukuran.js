// Pembangkit berkas pengukuran Tahap 6 (K30, K13; rincian RP1, disetujui peneliti 26 November 2026).
// Lima FHIR R4 Bundle JSON buatan sendiri berukuran tepat: 10 KB, 100 KB, 1 MB, 5 MB, 10 MB (1 KB = 1.024 bita).
// Isi: satu Patient fiktif dan Observation tanda vital yang nilainya bervariasi. Sisa kekurangan diisi spasi di akhir
// dokumen (tetap sah dalam JSON), tidak lebih dari ukuran satu entri Observation.
// Deterministik: tanpa Math.random dan tanpa jam sistem, sehingga setiap jalan menghasilkan bita yang sama di mesin mana
// pun. Elemen wajib yang dipakai diisi (Bundle.type; Observation.status dan code), tetapi berkas tidak divalidasi dengan
// validator resmi, tidak dipertukarkan dengan SATUSEHAT, dan tidak diurai sistem (K30). Seluruh identitas fiktif.
// Dijalankan dari folder blockchain:  node pengukuran/buatBerkasPengukuran.js
// Berkas yang sudah ada tidak pernah ditimpa: bila isinya sama dilaporkan "sama"; bila berbeda, skrip berhenti.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const FOLDER = path.join(__dirname, "..", "..", "testdata", "pengukuran");
const BERKAS = [
  { nama: "fhir_10KB.json", label: "10KB", bita: 10 * 1024 },
  { nama: "fhir_100KB.json", label: "100KB", bita: 100 * 1024 },
  { nama: "fhir_1MB.json", label: "1MB", bita: 1024 * 1024 },
  { nama: "fhir_5MB.json", label: "5MB", bita: 5 * 1024 * 1024 },
  { nama: "fhir_10MB.json", label: "10MB", bita: 10 * 1024 * 1024 },
];
const DAFTAR_SHA = "SHA256SUMS.txt";

// Tanda vital (LOINC) dan satuan UCUM; nilai bilangan bulat dalam [min, maks], dibagi 10 bila desimal 1
const TANDA = [
  { kode: "8310-5", tampil: "Body temperature", satuan: "Cel", min: 360, maks: 385, bagi: 10 },
  { kode: "8867-4", tampil: "Heart rate", satuan: "/min", min: 55, maks: 110, bagi: 1 },
  { kode: "9279-1", tampil: "Respiratory rate", satuan: "/min", min: 12, maks: 24, bagi: 1 },
  { kode: "59408-5", tampil: "Oxygen saturation in Arterial blood by Pulse oximetry", satuan: "%", min: 92, maks: 100, bagi: 1 },
  { kode: "8480-6", tampil: "Systolic blood pressure", satuan: "mm[Hg]", min: 100, maks: 150, bagi: 1 },
];

/** Pembangkit bilangan semu mulberry32 dengan benih tetap. */
function prng(benih) {
  let a = benih >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** UUID berbentuk versi 5 dari SHA-1 sebuah nama, agar tetap sama di setiap jalan. */
function uuidNama(nama) {
  const h = crypto.createHash("sha1").update(`skripsi-rekam-medis:pengukuran:${nama}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

/** Waktu ISO 8601 UTC dari menit sejak 1 Januari 2026 00.00 UTC, tanpa zona waktu mesin. */
function waktu(menit) {
  const d = new Date(Date.UTC(2026, 0, 1, 0, 0, 0) + menit * 60000);
  return d.toISOString().replace(".000Z", "Z");
}

function bangun({ label, bita }) {
  const idBundle = `pengukuran-${label}`;
  const acak = prng(bita);
  const uuidPasien = uuidNama(`${idBundle}:pasien`);
  const kerangka = {
    resourceType: "Bundle",
    id: idBundle,
    identifier: { system: "urn:example:skripsi-rekam-medis:berkas", value: idBundle },
    type: "collection",
    timestamp: "2026-11-26T00:00:00Z",
    entry: ["__ENTRI__"],
  };
  const pasien = {
    fullUrl: `urn:uuid:${uuidPasien}`,
    resource: {
      resourceType: "Patient",
      id: "pasien-fiktif-ukur-0001",
      identifier: [{ system: "urn:example:skripsi-rekam-medis:pasien", value: "FIKTIF-UKUR-0001" }],
      name: [{ use: "official", family: "Fiktif", given: ["Pengukuran"] }],
      gender: "male",
      birthDate: "1985-03-12",
    },
  };
  const observasi = (i) => {
    const t = TANDA[i % TANDA.length];
    const nilai = (t.min + Math.floor(acak() * (t.maks - t.min + 1))) / t.bagi;
    return {
      fullUrl: `urn:uuid:${uuidNama(`${idBundle}:observasi:${i}`)}`,
      resource: {
        resourceType: "Observation",
        id: `${idBundle}-obs-${i}`,
        status: "final",
        category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category",
          code: "vital-signs", display: "Vital Signs" }] }],
        code: { coding: [{ system: "http://loinc.org", code: t.kode, display: t.tampil }] },
        subject: { reference: `urn:uuid:${uuidPasien}` },
        effectiveDateTime: waktu(Math.floor(i / TANDA.length) * 15),
        valueQuantity: { value: nilai, unit: t.satuan, system: "http://unitsofmeasure.org", code: t.satuan },
      },
    };
  };

  // Kerangka dicetak JSON.stringify bertakik 2; entri disisipkan dengan takik yang sama (kedalaman 2 = 4 spasi)
  const teksKerangka = JSON.stringify(kerangka, null, 2);
  const [awal, akhir] = teksKerangka.split('"__ENTRI__"');
  const teksEntri = (e) => JSON.stringify(e, null, 2).split("\n").join("\n    ");
  const PEMISAH = ",\n    ";
  const entri = [teksEntri(pasien)];
  let panjang = awal.length + entri[0].length + akhir.length + 1; // + baris baru penutup
  let i = 0;
  let berikut = teksEntri(observasi(i));
  while (panjang + PEMISAH.length + berikut.length <= bita) {
    entri.push(berikut);
    panjang += PEMISAH.length + berikut.length;
    i += 1;
    berikut = teksEntri(observasi(i));
  }
  const isian = bita - panjang;
  if (isian < 0 || isian >= PEMISAH.length + berikut.length) throw new Error(`${label}: isian ${isian} di luar aturan`);
  const teks = awal + entri.join(PEMISAH) + akhir + " ".repeat(isian) + "\n";
  const isi = Buffer.from(teks, "utf8");
  if (isi.length !== bita || teks.length !== bita) throw new Error(`${label}: ${isi.length} bita, bukan ${bita}`);
  if (/[^\x0a\x20-\x7e]/.test(teks)) throw new Error(`${label}: ada karakter di luar ASCII`);
  // Pemeriksaan: JSON sah, susunannya sama dengan cetakan JSON.stringify utuh, dan isinya sesuai aturan
  const urai = JSON.parse(teks);
  const utuh = JSON.stringify(urai, null, 2);
  if (teks !== `${utuh}${" ".repeat(isian)}\n`) throw new Error(`${label}: susunan berbeda dari cetakan JSON.stringify`);
  const obs = urai.entry.filter((e) => e.resource.resourceType === "Observation");
  if (urai.entry[0].resource.resourceType !== "Patient" || obs.length !== i || obs.length < 1) {
    throw new Error(`${label}: susunan entri tidak sesuai`);
  }
  if (!urai.type || obs.some((e) => !e.resource.status || !e.resource.code)) throw new Error(`${label}: elemen wajib kosong`);
  return { isi, observasi: i, isian, entriObservasi: PEMISAH.length + berikut.length };
}

function main() {
  fs.mkdirSync(FOLDER, { recursive: true });
  const baris = [];
  let beda = 0;
  console.log(`Berkas pengukuran K30 di ${path.relative(path.join(__dirname, "..", ".."), FOLDER)}`);
  for (const b of BERKAS) {
    const h = bangun(b);
    const sha = crypto.createHash("sha256").update(h.isi).digest("hex");
    const jalur = path.join(FOLDER, b.nama);
    let keadaan;
    if (fs.existsSync(jalur)) {
      const ada = fs.readFileSync(jalur);
      keadaan = ada.equals(h.isi) ? "sama, tidak ditulis ulang" : "BERBEDA";
      if (!ada.equals(h.isi)) beda += 1;
    } else {
      fs.writeFileSync(jalur, h.isi);
      keadaan = "ditulis";
    }
    baris.push(`${sha}  ${b.nama}\n`);
    console.log(`  ${b.nama}: ${h.isi.length} bita; ${h.observasi} Observation; isian spasi ${h.isian} bita ` +
      `(< satu entri Observation ${h.entriObservasi} bita); SHA-256 ${sha}; ${keadaan}`);
  }
  const teksSha = baris.join("");
  const jalurSha = path.join(FOLDER, DAFTAR_SHA);
  if (fs.existsSync(jalurSha)) {
    const sama = fs.readFileSync(jalurSha, "utf8") === teksSha;
    if (!sama) beda += 1;
    console.log(`  ${DAFTAR_SHA}: ${sama ? "sama, tidak ditulis ulang" : "BERBEDA"}`);
  } else {
    fs.writeFileSync(jalurSha, teksSha);
    console.log(`  ${DAFTAR_SHA}: ditulis`);
  }
  if (beda > 0) {
    console.error(`BERHENTI: ${beda} berkas yang sudah ada berbeda dengan hasil pembangkitan; tidak ada yang ditimpa.`);
    process.exitCode = 1;
  }
}

main();
