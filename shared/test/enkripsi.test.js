import { test } from "node:test";
import assert from "node:assert/strict";
import { buatKunci, enkripsi, dekripsi } from "../enkripsi.js";

const isi = (n) => crypto.getRandomValues(new Uint8Array(n)); // berkas uji acak n bita

test("objek = IV 12 + berkas + tag 16, dan dekripsi mengembalikan berkas utuh", async () => {
  const k = buatKunci();
  for (const n of [1, 1024, 65536]) {
    const b = isi(n);
    const o = await enkripsi(k, b);
    assert.equal(o.length, 12 + n + 16);
    assert.deepEqual(await dekripsi(k, o), b);
  }
});

test("IV baru pada setiap enkripsi, walau kunci dan berkas sama (K21)", async () => {
  const k = buatKunci();
  const b = isi(1024);
  const o1 = await enkripsi(k, b);
  const o2 = await enkripsi(k, b);
  assert.notDeepEqual(o1.subarray(0, 12), o2.subarray(0, 12));
  assert.notDeepEqual(o1, o2);
});

test("kunci lain ditolak", async () => {
  const o = await enkripsi(buatKunci(), isi(1024));
  await assert.rejects(dekripsi(buatKunci(), o), { name: "OperationError" });
});

test("objek yang diubah satu bit ditolak", async () => {
  const k = buatKunci();
  const o = await enkripsi(k, isi(1024));
  o[20] ^= 1; // satu bit di bagian ciphertext
  await assert.rejects(dekripsi(k, o), { name: "OperationError" });
});

test("kunci yang bukan 32 bita ditolak", async () => {
  await assert.rejects(enkripsi(new Uint8Array(16), isi(16)), /32 bita/);
});