// Panggilan antarmuka ke dua layanan lokal Varian 3 (K35, K36): klien-umbral (127.0.0.1:8602; memegang kunci privat
// Umbral pengguna dan tidak pernah mengembalikannya) dan proxy (127.0.0.1:8601; memegang kfrag). Keduanya hanya
// menerima Origin http://localhost:5173. Galat layanan berbentuk {galat, pesan} dan dilempar sebagai GalatLayanan.
import { infoKontrakV3 } from './kontrakV3.js'

const URL_KLIEN = 'http://127.0.0.1:8602'
const URL_PROXY = 'http://127.0.0.1:8601'

export class GalatLayanan extends Error {
  constructor(layanan, jalur, status, galat, pesan) {
    super(`${layanan} ${jalur}: ${status} ${galat}${pesan ? ` (${pesan})` : ''}`)
    Object.assign(this, { layanan, jalur, status, galat })
  }
}

async function panggil(url, layanan, jalur, badan) {
  let r
  try {
    r = await fetch(url + jalur, badan === undefined ? {} :
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(badan) })
  } catch {
    throw new Error(`${layanan} tidak dapat dihubungi di ${url}; nyalakan ${layanan} (Setup bagian 2) dan buka antarmuka di http://localhost:5173`)
  }
  const isi = await r.json().catch(() => ({}))
  if (!r.ok) throw new GalatLayanan(layanan, jalur, r.status, isi.galat ?? 'GalatTakDikenal', isi.pesan)
  return isi
}

export const klien = (jalur, badan) => panggil(URL_KLIEN, 'klien-umbral', jalur, badan)
export const proxy = (jalur, badan) => panggil(URL_PROXY, 'proxy', jalur, badan)

/**
 * Proxy yang menyala wajib melayani kontrak Varian 3 antarmuka ini: alamat dan chainId sama, sidik kode cocok.
 * Alamat tidak pernah dikirim ke proxy (K6 asumsi nomor 6, K13); ini hanya pemeriksaan di sisi antarmuka, agar proxy
 * yang masih memakai konfigurasi simpul sebelumnya langsung terlihat.
 */
export async function statusProxy() {
  const s = await proxy('/status')
  if (String(s.alamatKontrak).toLowerCase() !== infoKontrakV3.alamat.toLowerCase() || s.chainId !== infoKontrakV3.chainId || !s.sidikKodeCocok)
    throw new Error(`proxy melayani kontrak ${s.alamatKontrak} (chainId ${s.chainId}, sidik kode cocok=${s.sidikKodeCocok}), ` +
      `bukan kontrak Varian 3 antarmuka ${infoKontrakV3.alamat}; jalankan A3c lalu nyalakan ulang proxy (Setup bagian 2)`)
  return s
}
