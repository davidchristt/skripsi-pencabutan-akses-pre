// Panel Tenaga Medis Varian 2 (K10, K34 kelima): berkas pasien yang dapat diakses, ambil dan dekripsi per versi.
// Sekaligus mencatat bahan yang dipegang dokter selama berizin, untuk S1a dan S1b di panel Pengujian Varian 2 (K4).
import { useState } from 'react'
import { kontrakBacaV2, kontrakTulisV2 } from './kontrakV2.js'
import { ALAMAT_PERAN } from './peran.js'
import { bukaKunciVersi, bacaVersi, simpanBahanV2 } from './rekamV2.js'
import { useAksi } from './aksi.js'
import { Status, Tombol } from './tampilan.jsx'

export default function PanelTenagaMedisV2({ ambil }) {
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
