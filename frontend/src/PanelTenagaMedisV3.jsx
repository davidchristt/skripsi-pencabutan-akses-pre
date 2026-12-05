// Panel Tenaga Medis Varian 3 (K10, K34 kelima): berkas pasien yang dapat diakses, ambil dan dekripsi per versi lewat
// proxy. Sekaligus mencatat bahan yang dipegang dokter selama berizin, untuk S1a, S1b, S2, dan S2-sub di panel
// Pengujian Varian 3 (K4). Bahan Varian 3 (cfrag, kunci AES) tidak ada di rantai, sehingga dicatat di peramban dokter.
import { useState } from 'react'
import { hexlify } from 'ethers'
import { kontrakBacaV3, kontrakTulisV3 } from './kontrakV3.js'
import { proxy, statusProxy } from './layananV3.js'
import { ALAMAT_PERAN } from './peran.js'
import { bahanVersi, bacaVersi, bita, bukaLewatProxy, simpanBahanV3 } from './rekamV3.js'
import { useAksi } from './aksi.js'
import { Status, Tombol } from './tampilan.jsx'

export default function PanelTenagaMedisV3({ ambil }) {
  const pasien = ALAMAT_PERAN.pasien
  const [daftar, setDaftar] = useState([])
  const { status, lakukan } = useAksi()

  // Keadaan aksi diatur useAksi (aksi.js)
  function jalankan(tindakan) {
    return lakukan(async () => {
      const { signer, alamat } = await ambil()
      return await tindakan(signer, alamat)
    })
  }

  const muat = () => jalankan(async (signer, alamat) => {
    const aktif = await kontrakBacaV3.izinAktif(pasien, alamat)
    const ids = await kontrakBacaV3.daftarBerkasPasien(pasien)
    setDaftar(await Promise.all(ids.map(async (id) => ({ id: String(id), versi: Number(await kontrakBacaV3.jumlahVersi(id)) }))))
    return `izin dari Pasien: ${aktif ? 'AKTIF' : 'TIDAK AKTIF'}; ${ids.length} berkas`
  })

  // Kunci AES lewat proxy (ditolak bila izin tidak aktif), lalu ambilVersi (ditolak bila izin tidak aktif) dan dekripsi
  const ambilDekripsi = (id, versi) => jalankan(async (signer, alamat) => {
    const p = await bukaLewatProxy(alamat, id, versi - 1)
    const r = await bacaVersi(signer, id, versi - 1, p.kunciAes)
    const isi = new TextDecoder().decode(r.isi)
    simpanBahanV3(alamat, 's1a', { id, versi, isi, capsule: p.capsule, cfrag: p.cfrag, kunciAes: hexlify(p.kunciAes) })
    return `berkas ${id} versi ${versi}: ${isi}\nintegritas SHA-256: ${r.utuh ? 'cocok' : 'TIDAK COCOK'}\n` +
      `kunci AES lewat proxy: cfrag ${bita(p.cfrag)} bita, rpc=${p.rpc}; ${p.durasi}\n(isi, cfrag, dan kunci AES dicatat sebagai bahan S1a Varian 3)`
  })

  // S1b: CID, bahan kunci, dan cfrag versi itu diperoleh selama berizin, disimpan tanpa dibuka
  const simpanTanpaBuka = (id, versi) => jalankan(async (signer, alamat) => {
    const v = await kontrakTulisV3(signer).ambilVersi(id, versi - 1)
    await statusProxy()
    const b = await bahanVersi(id, versi - 1)
    const t = await proxy('/transformasi', { idBerkas: Number(id), versiKe: versi - 1, penerima: alamat })
    simpanBahanV3(alamat, 's1b', { id, versi, cid: v.cid, capsule: b.capsule, ciphertextKunci: b.ciphertextKunci, cfrag: t.cfrag,
      kunciPublikPasien: b.kunciPublikPasien, kunciVerifikasiPasien: b.kunciVerifikasiPasien })
    return `bahan berkas ${id} versi ${versi} disimpan tanpa dibuka: CID ${v.cid}, capsule ${bita(b.capsule)} bita, ` +
      `cfrag ${bita(t.cfrag)} bita dari proxy (rpc=${t.rpc}) (bahan S1b Varian 3)`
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
