import { test } from "node:test";
import assert from "node:assert/strict";
import { KOLOM, buatPencatat } from "../instrumentasi.js";

const konteks = { varian: 1, alamatKontrak: "0xabc", jaringan: "hardhat" };

test("dua belas kolom sesuai K19, satuan terisi dari kode", () => {
  const p = buatPencatat(konteks);
  p.catat({ kode: "M2", nomor: 1, nilai: 51234n, ukuranBerkas: 10240, jumlahPenerima: 1, jumlahBerkasPasien: 3 });
  const [kepala, isi] = p.keCsv().trim().split("\n");
  assert.equal(KOLOM.length, 12);
  assert.equal(kepala, KOLOM.join(","));
  const sel = isi.split(",");
  assert.equal(sel.length, 12);
  assert.deepEqual(sel.slice(1), ["1", "M2", "1", "51234", "gas", "0xabc", "hardhat", "10240", "1", "3", ""]);
});

test("kode di luar M1-M9 dan D1-D7 ditolak", () => {
  assert.throws(() => buatPencatat(konteks).catat({ kode: "M10", nomor: 1, nilai: 0 }), /tidak dikenal/);
});

test("catatan kunci=nilai dipisah titik koma; angka bertitik desimal tanpa pemisah ribuan (K19 kelima)", () => {
  const p = buatPencatat(konteks);
  p.catat({ kode: "M7", nomor: 1, nilai: 2, ukuranBerkas: 0, jumlahPenerima: 0, jumlahBerkasPasien: 0,
    catatan: { perangkat: "slither", tingkat: "high" } });
  p.catat({ kode: "D6", nomor: 1, nilai: 1234.5, ukuranBerkas: 10240, jumlahPenerima: 0, jumlahBerkasPasien: 1 });
  const [, m7, d6] = p.keCsv().trim().split("\n");
  assert.equal(m7.split(",")[11], "perangkat=slither;tingkat=high");
  assert.equal(d6.split(",")[4], "1234.5");
});

test("M1 dan M8 hanya menerima berhasil atau gagal (K19 kelima)", () => {
  const p = buatPencatat(konteks);
  p.catat({ kode: "M8", nomor: 1, nilai: "berhasil", ukuranBerkas: 0, jumlahPenerima: 1, jumlahBerkasPasien: 1,
    catatan: { skenario: "S2" } });
  assert.match(p.keCsv(), /,M8,1,berhasil,status,.*,skenario=S2\n$/);
  assert.throws(() => p.catat({ kode: "M1", nomor: 1, nilai: 1 }), /berhasil.*gagal/);
});

test("ukurDurasi mengukur proses asinkron dan meneruskan hasilnya", async () => {
  const { ukurDurasi } = await import("../instrumentasi.js");
  const { ms, hasil } = await ukurDurasi(() => new Promise((r) => setTimeout(() => r("selesai"), 50)));
  assert.equal(hasil, "selesai");
  assert.ok(ms >= 45 && ms < 1000, `ms = ${ms}`);
});