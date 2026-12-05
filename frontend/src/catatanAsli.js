// Pembanding kriteria S1–S2 di antarmuka (K37; pilihan N1, D4b-3). Isi berkas di antarmuka terisi dari contoh
// testdata/skenario/ tetapi dapat disunting, sehingga tidak dapat diandaikan sama dengan berkas testdata/; karena itu
// SHA-256 isi asli tetap dicatat penulis sesudah versi berhasil ditulis, dengan kunci CID objek
// terenkripsinya. CID unik per enkripsi (IV baru, K21) dan tidak berulang setelah simpul Hardhat dinyalakan ulang,
// berbeda dengan nomor berkas (bahanPenerima.js), sehingga catatan lama tidak pernah tertukar. Catatan ini dipakai
// penguji untuk menilai hasil serangan, bukan bahan penyerang (K4).
import { hashBerkas } from '../../shared/integritas.js'

const nama = (cid) => `isiAsli:${cid}`

/** Dipanggil penulis (rekam.js, rekamV2.js) sesudah transaksi versi berhasil. */
export async function catatAsli(cid, isi) {
  const h = await hashBerkas(isi)
  try {
    localStorage.setItem(nama(cid), h)
  } catch {
    // penyimpanan peramban tidak tersedia: versi ini kelak "tidak dapat dinilai"; transaksinya sudah berhasil
  }
}

/**
 * Kriteria S1–S2 (Tabel 3.2, K37): SHA-256 plaintext hasil serangan sama dengan SHA-256 isi asli yang dicatat untuk
 * CID versi itu di kontrak. Hasil null bila isi asli versi itu tidak tercatat di peramban ini (tidak dapat dinilai).
 */
export async function identikDenganAsli(isi, cid) {
  let asli = null
  try {
    asli = localStorage.getItem(nama(cid))
  } catch {
    // penyimpanan peramban tidak tersedia
  }
  return asli === null ? null : (await hashBerkas(isi)) === asli
}
