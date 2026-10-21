import { test } from "node:test";
import assert from "node:assert/strict";
import { buatPasanganKunci, bungkus, buka } from "../ecies.js";
import { buatKunci } from "../enkripsi.js";

test("kunci publik ringkas 33 bita, sesuai daftar kunci publik kontrak (K17 keempat)", () => {
  const { kunciPublik } = buatPasanganKunci();
  assert.match(kunciPublik, /^0x0[23][0-9a-f]{64}$/);
});

test("bungkusan 129 bita dan terbuka kembali menjadi kunci AES yang sama (K15)", async () => {
  const pasien = buatPasanganKunci();
  const k = buatKunci();
  const b = await bungkus(pasien.kunciPublik, k);
  assert.equal(b.length, 129);
  assert.deepEqual(await buka(pasien.kunciPrivat, b), k);
});

test("bungkusan tidak terbuka dengan kunci privat pihak lain", async () => {
  const pasien = buatPasanganKunci();
  const lain = buatPasanganKunci();
  const b = await bungkus(pasien.kunciPublik, buatKunci());
  await assert.rejects(buka(lain.kunciPrivat, b));
});