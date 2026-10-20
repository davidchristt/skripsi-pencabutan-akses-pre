import { test } from "node:test";
import assert from "node:assert/strict";
import { hashBerkas, periksaIntegritas } from "../integritas.js";

const teks = (s) => new TextEncoder().encode(s);

test("SHA-256 cocok dengan vektor uji resmi untuk 'abc' (FIPS 180-2)", async () => {
  assert.equal(
    await hashBerkas(teks("abc")),
    "0xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  );
});

test("berkas utuh lolos, berkas berubah satu bita gagal", async () => {
  const asli = teks("Hasil lab pasien");
  const h = await hashBerkas(asli);
  assert.equal(await periksaIntegritas(asli, h), true);
  const ubah = asli.slice();
  ubah[0] ^= 1;
  assert.equal(await periksaIntegritas(ubah, h), false);
});