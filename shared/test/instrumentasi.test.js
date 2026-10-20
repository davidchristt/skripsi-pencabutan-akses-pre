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

test("catatan berkoma tetap satu sel", () => {
  const p = buatPencatat(konteks);
  p.catat({ kode: "M2", nomor: 1, nilai: 1, ukuranBerkas: 0, jumlahPenerima: 1, jumlahBerkasPasien: 1,
    catatan: "Varian 2, satu versi per berkas" });
  assert.match(p.keCsv(), /,"Varian 2, satu versi per berkas"\n$/);
});

test("ukurDurasi mengukur proses asinkron dan meneruskan hasilnya", async () => {
  const { ukurDurasi } = await import("../instrumentasi.js");
  const { ms, hasil } = await ukurDurasi(() => new Promise((r) => setTimeout(() => r("selesai"), 50)));
  assert.equal(hasil, "selesai");
  assert.ok(ms >= 45 && ms < 1000, `ms = ${ms}`);
});