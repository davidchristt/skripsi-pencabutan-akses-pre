// Panel Pasien (K10): unggah, daftar berkas, beri izin, cabut izin, jejak audit.
import { useState } from 'react'
import { kontrakBaca, kontrakTulis } from './kontrak.js'
import { ALAMAT_PERAN, namaDariAlamat } from './peran.js'
import { daftarkanBerkasBaru, bukaKunciBerkas, bacaVersi } from './rekam.js'
import { bungkus } from '../../shared/ecies.js'

export default function PanelPasien({ ambil }) {
  const [teks, setTeks] = useState('Rekam medis sintetis. Pasien: A. Diagnosis: hipertensi derajat 1. TD 145/92.')
  const [penerima, setPenerima] = useState(ALAMAT_PERAN.dokter)
  const [hakTulis, setHakTulis] = useState(false)
  const [daftar, setDaftar] = useState([])
  const [audit, setAudit] = useState([])
  const [pesan, setPesan] = useState('')

  // Jalankan satu tindakan dengan penanda tangan dan kunci enkripsi Pasien
  async function jalankan(tindakan) {
    setPesan('memproses…')
    try {
      const { signer, alamat, kunci } = await ambil()
      setPesan(await tindakan(signer, alamat, kunci))
    } catch (e) {
      setPesan('GAGAL: ' + (e.shortMessage ?? e.message))
    }
  }

  const unggah = () => jalankan(async (signer, alamat) => {
    const r = await daftarkanBerkasBaru(signer, alamat, new TextEncoder().encode(teks))
    return `berkas ${r.id} didaftarkan, CID ${r.cid}; dibungkus untuk pasien dan ${r.penerima.length} penerima aktif`
  })

  const muatDaftar = () => jalankan(async (signer, alamat) => {
    const ids = await kontrakBaca.daftarBerkasPasien(alamat)
    setDaftar(await Promise.all(ids.map(async (id) => ({ id, versi: await kontrakBaca.jumlahVersi(id) }))))
    return `${ids.length} berkas`
  })

  const bukaTerbaru = (b) => jalankan(async (signer, alamat, kunci) => {
    const aes = await bukaKunciBerkas(b.id, alamat, kunci.kunciPrivat)
    const r = await bacaVersi(signer, b.id, b.versi - 1n, aes)
    return `berkas ${b.id} versi ${b.versi}: ${new TextDecoder().decode(r.isi)}\nintegritas SHA-256: ${r.utuh ? 'cocok' : 'TIDAK COCOK'}`
  })

  // K17 kelima, K23: satu transaksi, bungkusan untuk SELURUH berkas pasien
  const beriIzin = () => jalankan(async (signer, alamat, kunci) => {
    const pk = await kontrakBaca.kunciPublik(penerima)
    if (pk === '0x') throw new Error(`${namaDariAlamat(penerima)} belum mendaftarkan kunci publik`)
    const ids = [...(await kontrakBaca.daftarBerkasPasien(alamat))]
    const ulang = []
    for (const id of ids) ulang.push(await bungkus(pk, await bukaKunciBerkas(id, alamat, kunci.kunciPrivat)))
    await (await kontrakTulis(signer).berikanIzin(penerima, hakTulis, ids, ulang)).wait()
    return `izin ${hakTulis ? 'baca dan tulis' : 'baca'} diberikan kepada ${namaDariAlamat(penerima)} atas ${ids.length} berkas`
  })

  const cabutIzin = () => jalankan(async (signer) => {
    await (await kontrakTulis(signer).cabutIzin(penerima)).wait()
    return `izin ${namaDariAlamat(penerima)} dicabut (penanda saja, tanpa tindakan kriptografis)`
  })

  const muatAudit = () => jalankan(async (signer, alamat) => {
    const ids = new Set((await kontrakBaca.daftarBerkasPasien(alamat)).map(String))
    const semua = await kontrakBaca.queryFilter('*')
    const baris = semua
      .filter((l) => (l.args?.pasien && l.args.pasien === alamat) || (l.eventName === 'VersiDitambahkan' && ids.has(String(l.args.idBerkas))))
      .map((l) => `blok ${l.blockNumber}  ${l.eventName}  ${l.args.map((x) => (typeof x === 'string' && x.startsWith('0x') && x.length === 42 ? namaDariAlamat(x) : String(x))).join(', ')}`)
    setAudit(baris)
    return `${baris.length} kejadian`
  })

  return (
    <div>
      <h3>Unggah rekam medis</h3>
      <textarea rows={3} cols={70} value={teks} onChange={(e) => setTeks(e.target.value)} />
      <br /><button id="unggah" onClick={unggah}>Enkripsi, unggah ke IPFS, daftarkan</button>

      <h3>Berkas saya</h3>
      <button id="muat-daftar" onClick={muatDaftar}>Muat daftar berkas</button>
      <ul>{daftar.map((b) => (
        <li key={String(b.id)}>berkas {String(b.id)}, {String(b.versi)} versi <button onClick={() => bukaTerbaru(b)}>Buka versi terbaru</button></li>
      ))}</ul>

      <h3>Izin</h3>
      <select id="penerima" value={penerima} onChange={(e) => setPenerima(e.target.value)}>
        <option value={ALAMAT_PERAN.dokter}>Dokter</option>
        <option value={ALAMAT_PERAN.rumahSakit}>Rumah Sakit</option>
      </select>
      <label><input type="checkbox" checked={hakTulis} onChange={(e) => setHakTulis(e.target.checked)} /> hak tulis</label>
      <button id="beri-izin" onClick={beriIzin}>Beri izin atas seluruh berkas</button>
      <button id="cabut-izin" onClick={cabutIzin}>Cabut izin</button>

      <h3>Jejak audit</h3>
      <button id="muat-audit" onClick={muatAudit}>Muat jejak audit</button>
      <pre id="audit">{audit.join('\n')}</pre>

      <pre id="pesan-panel">{pesan}</pre>
    </div>
  )
}