// Panel Tenaga Medis Varian 2 (K10, K34 kelima): berkas pasien yang dapat diakses, ambil dan dekripsi per versi.
// Sekaligus mencatat bahan yang dipegang dokter selama berizin, untuk S1a dan S1b di panel Pengujian Varian 2 (K4).
import { useState } from 'react'
import { kontrakBacaV2, kontrakTulisV2 } from './kontrakV2.js'
import { ALAMAT_PERAN } from './peran.js'
import { pesanGalat } from './rekam.js'
import { bukaKunciVersi, bacaVersi, simpanBahanV2 } from './rekamV2.js'

export default function PanelTenagaMedisV2({ ambil }) {
  const pasien = ALAMAT_PERAN.pasien
  const [daftar, setDaftar] = useState([])
  const [pesan, setPesan] = useState('')

  async function jalankan(tindakan) {
    setPesan('memproses…')
    try {
      const { signer, alamat, kunci } = await ambil()
      setPesan(await tindakan(signer, alamat, kunci))
    } catch (e) {
      setPesan('GAGAL: ' + pesanGalat(e))
    }
  }

  const muat = () => jalankan(async (signer, alamat) => {
    const aktif = await kontrakBacaV2.izinAktif(pasien, alamat)
    const ids = await kontrakBacaV2.daftarBerkasPasien(pasien)
    setDaftar(await Promise.all(ids.map(async (id) => ({ id: String(id), versi: Number(await kontrakBacaV2.jumlahVersi(id)) }))))
    return `izin dari Pasien: ${aktif ? 'AKTIF' : 'TIDAK AKTIF'}; ${ids.length} berkas`
  })

  // Ambil lewat ambilVersi (ditolak bila izin tidak aktif), lalu dekripsi dengan bungkusan dokter untuk versi itu
  const ambilDekripsi = (id, versi) => jalankan(async (signer, alamat, kunci) => {
    const aes = await bukaKunciVersi(id, versi - 1, alamat, kunci.kunciPrivat)
    const r = await bacaVersi(signer, id, versi - 1, aes)
    const isi = new TextDecoder().decode(r.isi)
    simpanBahanV2(alamat, 's1a', { id, versi, isi })
    return `berkas ${id} versi ${versi}: ${isi}\nintegritas SHA-256: ${r.utuh ? 'cocok' : 'TIDAK COCOK'}\n(isi dicatat sebagai bahan S1a Varian 2)`
  })

  // S1b: simpan CID dan bungkusan versi itu tanpa mendekripsi
  const simpanTanpaBuka = (id, versi) => jalankan(async (signer, alamat) => {
    const v = await kontrakTulisV2(signer).ambilVersi(id, versi - 1)
    const bungkusan = await kontrakBacaV2.bungkusan(id, versi - 1, alamat)
    if (bungkusan === '0x') throw new Error(`tidak ada bungkusan berkas ${id} versi ${versi} untuk Dokter`)
    simpanBahanV2(alamat, 's1b', { id, versi, cid: v.cid, bungkusan })
    return `bahan berkas ${id} versi ${versi} disimpan tanpa dibuka: CID ${v.cid}, bungkusan ${(bungkusan.length - 2) / 2} bita (bahan S1b Varian 2)`
  })

  return (
    <div>
      <p>Pasien: {pasien}</p>
      <button id="tm-muat" onClick={muat}>Muat berkas pasien</button>
      <ul>{daftar.map((b) => (
        <li key={b.id}>berkas {b.id}:{' '}
          {Array.from({ length: b.versi }, (_, i) => i + 1).map((v) => (
            <span key={v}> versi {v}{' '}
              <button onClick={() => ambilDekripsi(b.id, v)}>Ambil dan dekripsi</button>
              <button onClick={() => simpanTanpaBuka(b.id, v)}>Simpan bahan tanpa dibuka</button>
            </span>
          ))}
        </li>
      ))}</ul>
      <pre id="pesan-panel">{pesan}</pre>
    </div>
  )
}
