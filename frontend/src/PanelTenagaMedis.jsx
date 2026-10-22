// Panel Tenaga Medis (K10): berkas pasien yang dapat diakses, ambil dan dekripsi, tampilkan isi.
// Sekaligus mencatat bahan yang dipegang dokter selama berizin, untuk S1a dan S1b di panel Pengujian (K4).
import { useState } from 'react'
import { kontrakBaca, kontrakTulis } from './kontrak.js'
import { ALAMAT_PERAN } from './peran.js'
import { bukaKunciBerkas, bacaVersi, pesanGalat } from './rekam.js'
import { simpanBahan } from './bahanPenerima.js'

export default function PanelTenagaMedis({ ambil }) {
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
    const aktif = await kontrakBaca.izinAktif(pasien, alamat)
    const ids = await kontrakBaca.daftarBerkasPasien(pasien)
    setDaftar(await Promise.all(ids.map(async (id) => ({ id: String(id), versi: Number(await kontrakBaca.jumlahVersi(id)) }))))
    return `izin dari Pasien: ${aktif ? 'AKTIF' : 'TIDAK AKTIF'}; ${ids.length} berkas`
  })

  // Ambil lewat ambilVersi (ditolak bila izin tidak aktif), lalu dekripsi dengan bungkusan milik dokter
  const ambilDekripsi = (id, versi) => jalankan(async (signer, alamat, kunci) => {
    const aes = await bukaKunciBerkas(id, alamat, kunci.kunciPrivat)
    const r = await bacaVersi(signer, id, versi - 1, aes)
    const isi = new TextDecoder().decode(r.isi)
    simpanBahan(alamat, 's1a', { id, versi, isi })
    return `berkas ${id} versi ${versi}: ${isi}\nintegritas SHA-256: ${r.utuh ? 'cocok' : 'TIDAK COCOK'}\n(isi dicatat sebagai bahan S1a)`
  })

  // S1b: simpan CID dan bungkusan tanpa mendekripsi
  const simpanTanpaBuka = (id, versi) => jalankan(async (signer, alamat) => {
    const v = await kontrakTulis(signer).ambilVersi(id, versi - 1)
    const bungkusan = await kontrakBaca.bungkusan(id, alamat)
    simpanBahan(alamat, 's1b', { id, versi, cid: v.cid, bungkusan })
    return `bahan berkas ${id} versi ${versi} disimpan tanpa dibuka: CID ${v.cid}, bungkusan ${(bungkusan.length - 2) / 2} bita (bahan S1b)`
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