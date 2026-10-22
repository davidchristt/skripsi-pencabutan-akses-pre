// Sementara: pemeriksaan modul shared di peramban. Diganti panel pada langkah berikutnya.
import { useState } from 'react'
import { buatKunci, enkripsi, dekripsi } from '../../shared/enkripsi.js'
import { hashBerkas } from '../../shared/integritas.js'
import { unggah, unduh } from '../../shared/ipfs.js'
import { buatPasanganKunci, bungkus, buka } from '../../shared/ecies.js'

export default function App() {
  const [hasil, setHasil] = useState('belum dijalankan')

  async function periksa() {
    try {
      const berkas = new TextEncoder().encode('Rekam medis sintetis: tekanan darah 120/80')
      const k = buatKunci()
      const cid = await unggah(await enkripsi(k, berkas))
      const kembali = await dekripsi(k, await unduh(cid))
      const pasien = buatPasanganKunci()
      const b = await bungkus(pasien.kunciPublik, k)
      const k2 = await buka(pasien.kunciPrivat, b)
      setHasil([
        `CID ${cid} (${cid.length} karakter)`,
        `isi kembali: ${new TextDecoder().decode(kembali)}`,
        `SHA-256 cocok: ${(await hashBerkas(kembali)) === (await hashBerkas(berkas))}`,
        `bungkusan ${b.length} bita, kunci terbuka sama: ${k2.every((x, i) => x === k[i])}`,
      ].join('\n'))
    } catch (e) {
      setHasil('GAGAL: ' + e.message)
    }
  }

  return (
    <main>
      <h1>Pemeriksaan modul</h1>
      <button onClick={periksa}>Jalankan</button>
      <pre id="hasil">{hasil}</pre>
    </main>
  )
}