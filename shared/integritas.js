// Modul integritas (K17 ketiga): SHA-256 atas berkas asli, melalui Web Crypto API.

/** SHA-256 berkas sebagai untai heksadesimal 0x + 64 digit, siap dikirim sebagai bytes32 ke kontrak. */
export async function hashBerkas(berkas) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", berkas));
  return "0x" + Array.from(h, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** Benar bila berkas (misalnya hasil dekripsi) cocok dengan nilai hash yang tersimpan di kontrak. */
export async function periksaIntegritas(berkas, hashTersimpan) {
  return (await hashBerkas(berkas)) === hashTersimpan.toLowerCase();
}