// Membutuhkan simpul IPFS menyala: jalankan `ipfs daemon` di jendela lain lebih dahulu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { create } from "kubo-rpc-client";
import { buatKunci, enkripsi, dekripsi } from "../enkripsi.js";
import { hashBerkas } from "../integritas.js";
import { unggah, unduh } from "../ipfs.js";

// getRandomValues menolak permintaan di atas 65.536 bita sekaligus, jadi diisi per potongan
function acak(n) {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, i + 65536));
  return b;
}

test("berkas -> enkripsi -> IPFS -> unduh -> dekripsi kembali identik", async () => {
  const berkas = acak(1024 * 1024); // 1 MiB
  const k = buatKunci();
  const cid = await unggah(await enkripsi(k, berkas));
  assert.match(cid, /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/); // CIDv0: 46 karakter base58 (K22)
  const hasil = await dekripsi(k, await unduh(cid));
  assert.equal(await hashBerkas(hasil), await hashBerkas(berkas));
});

test("objek yang diunggah tersemat rekursif", async () => {
  const cid = await unggah(acak(64));
  const ipfs = create({ url: "http://127.0.0.1:5001/api/v0" });
  const sematan = [];
  for await (const p of ipfs.pin.ls({ paths: cid, type: "recursive" })) sematan.push(p);
  assert.equal(sematan.length, 1);
  assert.equal(sematan[0].cid.toString(), cid);
});