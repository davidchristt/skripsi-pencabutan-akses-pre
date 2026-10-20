// Modul enkripsi berkas AES-256-GCM (K1, K21), melalui Web Crypto API.
// Berjalan sama di peramban dan di Node.js.

const PANJANG_KUNCI = 32; // bita, AES-256
const PANJANG_IV = 12; // bita (K21)
const PANJANG_TAG = 16; // bita (K21)

/** Kunci AES acak 32 bita, satu per berkas atau per versi sesuai varian (K2). */
export function buatKunci() {
  return crypto.getRandomValues(new Uint8Array(PANJANG_KUNCI));
}

async function imporKunci(kunciMentah) {
  // Tanpa pemeriksaan ini, kunci 16 bita akan diam-diam menjadi AES-128
  if (kunciMentah.length !== PANJANG_KUNCI) throw new Error("Kunci AES harus 32 bita");
  return crypto.subtle.importKey("raw", kunciMentah, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Mengembalikan objek untuk IPFS: IV (12) ‖ ciphertext ‖ tag (16). Tanpa AAD (K21). */
export async function enkripsi(kunciMentah, berkas) {
  const iv = crypto.getRandomValues(new Uint8Array(PANJANG_IV)); // baru pada setiap enkripsi
  const kunci = await imporKunci(kunciMentah);
  const ciphertextTag = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv, tagLength: PANJANG_TAG * 8 }, kunci, berkas)
  );
  const objek = new Uint8Array(PANJANG_IV + ciphertextTag.length);
  objek.set(iv, 0);
  objek.set(ciphertextTag, PANJANG_IV);
  return objek;
}

/** Kebalikan enkripsi. Gagal bila kunci salah atau objek diubah, karena tag tidak cocok. */
export async function dekripsi(kunciMentah, objek) {
  const iv = objek.subarray(0, PANJANG_IV);
  const ciphertextTag = objek.subarray(PANJANG_IV);
  const kunci = await imporKunci(kunciMentah);
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv, tagLength: PANJANG_TAG * 8 }, kunci, ciphertextTag)
  );
}