// Modul IPFS (K16): unggah dan unduh objek terenkripsi melalui API RPC simpul Kubo lokal.
import { create } from "kubo-rpc-client";

const ipfs = create({ url: "http://127.0.0.1:5001/api/v0" });

/** Mengunggah objek dan menyematkannya. Mengembalikan CID sebagai untai. */
export async function unggah(objek) {
  const { cid } = await ipfs.add(objek, { pin: true, cidVersion: 0 }); // CIDv0 eksplisit (K22)
  return cid.toString();
}

/** Mengunduh objek utuh berdasarkan CID. */
export async function unduh(cid) {
  const potongan = [];
  for await (const p of ipfs.cat(cid)) potongan.push(p);
  const hasil = new Uint8Array(potongan.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of potongan) {
    hasil.set(p, i);
    i += p.length;
  }
  return hasil;
}