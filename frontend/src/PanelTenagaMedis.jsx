// Panel Tenaga Medis (K10): berkas pasien yang dapat diakses, ambil dan dekripsi, tampilkan isi.
// Sekaligus mencatat bahan yang dipegang dokter selama berizin, untuk S1a dan S1b di panel Pengujian (K4).
import { useState } from 'react'
import { kontrakBaca, kontrakTulis } from './kontrak.js'
import { ALAMAT_PERAN } from './peran.js'
import { bukaKunciBerkas, bacaVersi } from './rekam.js'
import { simpanBahan } from './bahanPenerima.js'
import { useAksi } from './aksi.js'
import { Status, Tombol } from './tampilan.jsx'

export default function PanelTenagaMedis({ ambil }) {
  const pasien = ALAMAT_PERAN.pasien
  const [daftar, setDaftar] = useState([])
  const { status, lakukan } = useAksi()

  // Keadaan aksi diatur useAksi (aksi.js)
  function jalankan(tindakan) {
    return lakukan(async () => {
      const { signer, alamat, kunci } = await ambil()
      return await tindakan(signer, alamat, kunci)
    })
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
    <div className="isi-panel">
      <p className="pengantar">Membaca berkas Pasien <code className="nilai">{pasien}</code></p>

      <section className="bagian">
        <div className="bagian-baris">
          <h3>Berkas pasien</h3>
          <Tombol id="tm-muat" asal="tm-muat" onClick={muat}>Muat berkas pasien</Tombol>
        </div>
        {daftar.length > 0 && (
          <table className="tabel">
            <thead><tr><th>Berkas</th><th>Versi</th><th>Tindakan</th></tr></thead>
            <tbody>{daftar.flatMap((b) => Array.from({ length: b.versi }, (_, i) => i + 1).map((v) => (
              <tr key={`${b.id}-${v}`} data-berkas={b.id} data-versi={v}>
                <td>berkas {b.id}</td><td>versi {v}</td>
                <td className="sel-aksi">
                  <Tombol className="ambil" asal={`ambil:${b.id}:${v}`} onClick={() => ambilDekripsi(b.id, v)}>Ambil dan dekripsi</Tombol>
                  <Tombol className="simpan" asal={`simpan:${b.id}:${v}`} onClick={() => simpanTanpaBuka(b.id, v)}>Simpan bahan tanpa dibuka</Tombol>
                </td>
              </tr>
            )))}</tbody>
          </table>
        )}
        <Status status={status} asal={['tm-muat', 'ambil', 'simpan']} />
      </section>
    </div>
  )
}