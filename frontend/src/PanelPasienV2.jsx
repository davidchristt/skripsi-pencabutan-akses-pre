// Panel Pasien Varian 2 (K10, K34 kelima): tampilan sama dengan Varian 1; pemberian izin membungkus setiap versi
// setiap berkas (K17 keenam), dan pembukaan memakai bungkusan per versi.
import { useState } from 'react'
import { kontrakBacaV2, kontrakTulisV2 } from './kontrakV2.js'
import { ALAMAT_PERAN, namaDariAlamat } from './peran.js'
import { pesanGalat } from './rekam.js'
import { daftarkanBerkasBaru, bukaKunciVersi, bacaVersi, beriIzinSemuaVersi } from './rekamV2.js'

export default function PanelPasienV2({ ambil }) {
  const [teks, setTeks] = useState('Rekam medis sintetis. Pasien: A. Diagnosis: hipertensi derajat 1. TD 145/92.')
  const [penerima, setPenerima] = useState(ALAMAT_PERAN.dokter)
  const [hakTulis, setHakTulis] = useState(false)
  const [daftar, setDaftar] = useState([])
  const [audit, setAudit] = useState([])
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

  const unggah = () => jalankan(async (signer, alamat) => {
    const r = await daftarkanBerkasBaru(signer, alamat, new TextEncoder().encode(teks))
    return `berkas ${r.id} didaftarkan, CID ${r.cid}; dibungkus untuk pasien dan ${r.penerima.length} penerima aktif`
  })

  const muatDaftar = () => jalankan(async (signer, alamat) => {
    const ids = await kontrakBacaV2.daftarBerkasPasien(alamat)
    setDaftar(await Promise.all(ids.map(async (id) => ({ id, versi: await kontrakBacaV2.jumlahVersi(id) }))))
    return `${ids.length} berkas`
  })

  // Versi terbaru punya kunci sendiri: dibuka dari bungkusan pasien untuk versi itu
  const bukaTerbaru = (b) => jalankan(async (signer, alamat, kunci) => {
    const aes = await bukaKunciVersi(b.id, b.versi - 1n, alamat, kunci.kunciPrivat)
    const r = await bacaVersi(signer, b.id, b.versi - 1n, aes)
    return `berkas ${b.id} versi ${b.versi}: ${new TextDecoder().decode(r.isi)}\nintegritas SHA-256: ${r.utuh ? 'cocok' : 'TIDAK COCOK'}`
  })

  // K17 kelima dan keenam: satu transaksi, bungkusan untuk SETIAP VERSI setiap berkas pasien
  const beriIzin = () => jalankan(async (signer, alamat, kunci) => {
    const r = await beriIzinSemuaVersi(signer, alamat, kunci.kunciPrivat, penerima, hakTulis)
    return `izin ${hakTulis ? 'baca dan tulis' : 'baca'} diberikan kepada ${namaDariAlamat(penerima)} atas ${r.berkas} berkas ` +
      `(${r.bungkusan} bungkusan untuk ${r.bungkusan} versi; tersimpan di kontrak ${r.tersimpan}/${r.bungkusan})`
  })

  const cabutIzin = () => jalankan(async (signer) => {
    await (await kontrakTulisV2(signer).cabutIzin(penerima)).wait()
    return `izin ${namaDariAlamat(penerima)} dicabut (penanda saja, tanpa tindakan kriptografis); ` +
      'versi berikutnya memakai kunci baru yang tidak dibungkus untuknya'
  })

  const muatAudit = () => jalankan(async (signer, alamat) => {
    const ids = new Set((await kontrakBacaV2.daftarBerkasPasien(alamat)).map(String))
    const semua = await kontrakBacaV2.queryFilter('*')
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
      <button id="beri-izin" onClick={beriIzin}>Beri izin atas seluruh berkas dan seluruh versi</button>
      <button id="cabut-izin" onClick={cabutIzin}>Cabut izin</button>

      <h3>Jejak audit</h3>
      <button id="muat-audit" onClick={muatAudit}>Muat jejak audit</button>
      <pre id="audit">{audit.join('\n')}</pre>

      <pre id="pesan-panel">{pesan}</pre>
    </div>
  )
}
