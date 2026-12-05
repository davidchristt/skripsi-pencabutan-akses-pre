// Panel Rumah Sakit Varian 3 (K10, K34 kelima): unggah rekam medis untuk pasien, perbarui berkas yang sudah ada.
// Bedanya dengan Varian 1 dan 2: bahan kunci hanya untuk pasien, sehingga penulis tidak membaca daftar penerima (K7
// keunggulan pertama); setiap versi memakai kunci AES baru dan capsule baru (K2, jebakan pertama).
import { useState } from 'react'
import { kontrakBacaV3 } from './kontrakV3.js'
import { ALAMAT_PERAN } from './peran.js'
import { daftarkanBerkasBaru, tambahVersiBaru } from './rekamV3.js'
import { useAksi } from './aksi.js'
import { isiContoh } from './isiContoh.js'
import { PemilihIsi, Status, Tombol } from './tampilan.jsx'

export default function PanelRumahSakitV3({ ambil }) {
  const pasien = ALAMAT_PERAN.pasien
  const [contohBaru, setContohBaru] = useState('berkas2_versi1.json')
  const [teksBaru, setTeksBaru] = useState(isiContoh('berkas2_versi1.json'))
  const [daftar, setDaftar] = useState([])
  const [idPilih, setIdPilih] = useState('')
  const [contohVersi, setContohVersi] = useState('berkas1_versi2.json')
  const [teksVersi, setTeksVersi] = useState(isiContoh('berkas1_versi2.json'))
  const { status, lakukan } = useAksi()

  // Keadaan aksi diatur useAksi (aksi.js)
  function jalankan(tindakan) {
    return lakukan(async () => {
      const { signer } = await ambil()
      return await tindakan(signer)
    })
  }

  const pilihBaru = (nama) => { setContohBaru(nama); setTeksBaru(isiContoh(nama)) }
  const pilihVersi = (nama) => { setContohVersi(nama); setTeksVersi(isiContoh(nama)) }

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
    <div className="isi-panel">
      <p className="pengantar">Menulis untuk Pasien <code className="nilai">{pasien}</code></p>

      <section className="bagian">
        <h3>Unggah rekam medis baru untuk pasien</h3>
        <PemilihIsi id="rs-isi-baru" nama={contohBaru} pilih={pilihBaru} />
        <textarea rows={6} value={teksBaru} onChange={(e) => setTeksBaru(e.target.value)} aria-label="Isi rekam medis baru" spellCheck={false} />
        <div className="aksi">
          <Tombol id="rs-unggah" asal="rs-unggah" utama onClick={unggah}>Enkripsi, unggah ke IPFS, daftarkan</Tombol>
        </div>
        <Status status={status} asal="rs-unggah" />
      </section>

      <section className="bagian">
        <h3>Perbarui berkas yang sudah ada</h3>
        <div className="baris-isian">
          <Tombol id="rs-muat" asal="rs-muat" onClick={muatDaftar}>Muat daftar berkas pasien</Tombol>
          <label>Berkas
            <select id="rs-pilih" value={idPilih} onChange={(e) => setIdPilih(e.target.value)}>
              {daftar.map((b) => <option key={b.id} value={b.id}>berkas {b.id} ({b.versi} versi)</option>)}
            </select>
          </label>
        </div>
        <PemilihIsi id="rs-isi-versi" nama={contohVersi} pilih={pilihVersi} />
        <textarea rows={6} value={teksVersi} onChange={(e) => setTeksVersi(e.target.value)} aria-label="Isi versi baru" spellCheck={false} />
        <div className="aksi">
          <Tombol id="rs-perbarui" asal="rs-perbarui" utama onClick={perbarui}>Enkripsi dengan kunci baru, unggah, catat versi baru</Tombol>
        </div>
        <Status status={status} asal={['rs-muat', 'rs-perbarui']} />
      </section>
    </div>
  )
}
