// Modul ECIES (K15, K18): pembungkus kunci AES untuk Varian 1 dan 2, melalui eth-crypto 4.1.0.
// Di peramban, eth-crypto membutuhkan Buffer global (dipasang antarmuka sebelum modul ini dimuat).
import EthCrypto from "eth-crypto";

/** Pasangan kunci enkripsi, terpisah dari kunci dompet (K18 kesatu). */
export function buatPasanganKunci() {
  const { privateKey, publicKey } = EthCrypto.createIdentity();
  return { kunciPrivat: privateKey, kunciPublik: "0x" + EthCrypto.publicKey.compress(publicKey) }; // 33 bita
}

/** Membungkus kunci AES 32 bita: base64 (K15), lalu bentuk ringkas cipher.stringify sebagai bita (K18). */
export async function bungkus(kunciPublik, kunciAes) {
  const teks = Buffer.from(kunciAes).toString("base64");
  const sandi = await EthCrypto.encryptWithPublicKey(kunciPublik.replace(/^0x/, ""), teks);
  return new Uint8Array(Buffer.from(EthCrypto.cipher.stringify(sandi), "hex"));
}

/** Kebalikan bungkus. Gagal bila kunci privat bukan pasangan kunci publik pembungkus. */
export async function buka(kunciPrivat, bungkusan) {
  const sandi = EthCrypto.cipher.parse(Buffer.from(bungkusan).toString("hex"));
  const teks = await EthCrypto.decryptWithPrivateKey(kunciPrivat, sandi);
  return new Uint8Array(Buffer.from(teks, "base64"));
}