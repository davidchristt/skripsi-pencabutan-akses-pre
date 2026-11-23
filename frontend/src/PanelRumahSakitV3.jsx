// Panel Rumah Sakit Varian 3 (K10, K34 kelima): unggah rekam medis untuk pasien, perbarui berkas yang sudah ada.
// Bedanya dengan Varian 1 dan 2: bahan kunci hanya untuk pasien, sehingga penulis tidak membaca daftar penerima (K7
// keunggulan pertama); setiap versi memakai kunci AES baru dan capsule baru (K2, jebakan pertama).
import { useState } from 'react'
import { kontrakBacaV3 } from './kontrakV3.js'
import { ALAMAT_PERAN } from './peran.js'
import { pesanGalat } from './rekam.js'
import { daftarkanBerkasBaru, tambahVersiBaru } from './rekamV3.js'

export default function PanelRumahSakitV3({ ambil }) {
  const pasien = ALAMAT_PERAN.pasien
  const [teksBaru, setTeksBaru] = useState('Rekam medis sintetis dari Rumah Sakit. Pasien: A. Rawat jalan, kontrol 2 minggu.')
  const [daftar, setDaftar] = useState([])
  const [idPilih, setIdPilih] = useState('')
  const [teksVersi, setTeksVersi] = useState('PEMBARUAN dari Rumah Sakit. Pasien: A. Diagnosis diperbarui: hipertensi derajat 2. TD 162/101.')
  const [pesan, setPesan] = useState('')

  async function jalankan(tindakan) {
    setPesan('memproses…')
    try {
      const { signer } = await ambil()
      setPesan(await tindakan(signer))
    } catch (e) {
      setPesan('GAGAL: ' + pesanGalat(e))
    }
  }

  const unggah = () => jalankan(async (signer) => {
    const r = await daftarkanBerkasBaru(signer, pasien, new TextEncoder().encode(teksBaru))
    return `berkas ${r.id} didaftarkan untuk Pasien, CID ${r.cid}; bahan kunci 170 bita untuk pasien saja, tanpa membaca daftar penerima`
  })

  const muatDaftar = () => jalankan(async () => {
    const ids = await kontrakBacaV3.daftarBerkasPasien(pasien)
    const isi = await Promise.all(ids.map(async (id) => ({ id: String(id), versi: String(await kontrakBacaV3.jumlahVersi(id)) })))
    setDaftar(isi)
    if (isi.length && !idPilih) setIdPilih(isi[0].id)
    return `${ids.length} berkas milik Pasien`
  })

  // K2: versi baru memakai kunci AES baru dan capsule baru untuk pasien
  const perbarui = () => jalankan(async (signer) => {
    if (!idPilih) throw new Error('muat daftar berkas lalu pilih berkas')
    const r = await tambahVersiBaru(signer, idPilih, new TextEncoder().encode(teksVersi))
    const n = await kontrakBacaV3.jumlahVersi(idPilih)
    return `berkas ${idPilih} diperbarui menjadi versi ${n}, CID ${r.cid}; kunci AES baru dan capsule baru untuk pasien (K2), ` +
      'tanpa membaca daftar penerima'
  })

  return (
    <div>
      <p>Pasien: {pasien}</p>

      <h3>Unggah rekam medis baru untuk pasien</h3>
      <textarea rows={3} cols={70} value={teksBaru} onChange={(e) => setTeksBaru(e.target.value)} />
      <br /><button id="rs-unggah" onClick={unggah}>Enkripsi, unggah ke IPFS, daftarkan</button>

      <h3>Perbarui berkas yang sudah ada</h3>
      <button id="rs-muat" onClick={muatDaftar}>Muat daftar berkas pasien</button>
      <select id="rs-pilih" value={idPilih} onChange={(e) => setIdPilih(e.target.value)}>
        {daftar.map((b) => <option key={b.id} value={b.id}>berkas {b.id} ({b.versi} versi)</option>)}
      </select>
      <br /><textarea rows={3} cols={70} value={teksVersi} onChange={(e) => setTeksVersi(e.target.value)} />
      <br /><button id="rs-perbarui" onClick={perbarui}>Enkripsi dengan kunci baru, unggah, catat versi baru</button>

      <pre id="pesan-panel">{pesan}</pre>
    </div>
  )
}
