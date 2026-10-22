// Pasangan kunci enkripsi per alamat, disimpan di peramban, terpisah dari kunci dompet (K18 kesatu).
// Pengelolaan kunci layak produksi berada di luar lingkup (K18).
import { buatPasanganKunci } from '../../shared/ecies.js'

const nama = (alamat) => `kunciEnkripsi:${alamat.toLowerCase()}`

export function ambilKunciEnkripsi(alamat) {
  try {
    const s = localStorage.getItem(nama(alamat))
    return s ? JSON.parse(s) : null
  } catch {
    return null
  }
}

export function buatKunciEnkripsi(alamat) {
  const p = buatPasanganKunci()
  localStorage.setItem(nama(alamat), JSON.stringify(p))
  return p
}