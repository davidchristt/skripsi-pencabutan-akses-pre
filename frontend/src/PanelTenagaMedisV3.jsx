// Panel Tenaga Medis Varian 3 (K10, K34 kelima): berkas pasien yang dapat diakses, ambil dan dekripsi per versi lewat
// proxy. Sekaligus mencatat bahan yang dipegang dokter selama berizin, untuk S1a, S1b, S2, dan S2-sub di panel
// Pengujian Varian 3 (K4). Bahan Varian 3 (cfrag, kunci AES) tidak ada di rantai, sehingga dicatat di peramban dokter.
import { useState } from 'react'
import { hexlify } from 'ethers'
import { kontrakBacaV3, kontrakTulisV3 } from './kontrakV3.js'
import { proxy, statusProxy } from './layananV3.js'
import { ALAMAT_PERAN } from './peran.js'
import { pesanGalat } from './rekam.js'
import { bahanVersi, bacaVersi, bita, bukaLewatProxy, simpanBahanV3 } from './rekamV3.js'

export default function PanelTenagaMedisV3({ ambil }) {
  const pasien = ALAMAT_PERAN.pasien
  const [daftar, setDaftar] = useState([])
  const [pesan, setPesan] = useState('')

  async function jalankan(tindakan) {
    setPesan('memproses…')
    try {
      const { signer, alamat } = await ambil()
      setPesan(await tindakan(signer, alamat))
    } catch (e) {
      setPesan('GAGAL: ' + pesanGalat(e))
    }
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
