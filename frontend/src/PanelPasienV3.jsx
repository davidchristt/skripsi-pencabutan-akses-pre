// Panel Pasien Varian 3 (K10, K34 kelima): tampilan sama dengan Varian 1 dan 2. Pemberian izin tanpa bahan kunci di
// rantai: kfrag dibuat klien-umbral dengan kunci pasien lalu disimpan proxy (K36); pencabutan menghapus kfrag di proxy.
import { useState } from 'react'
import { kontrakBacaV3 } from './kontrakV3.js'
import { ALAMAT_PERAN, namaDariAlamat } from './peran.js'
import { pesanGalat } from './rekam.js'
import { daftarkanBerkasBaru, bukaMilikPasien, bacaVersi, beriIzinV3, cabutIzinV3 } from './rekamV3.js'

export default function PanelPasienV3({ ambil }) {
  const [teks, setTeks] = useState('Rekam medis sintetis. Pasien: A. Diagnosis: hipertensi derajat 1. TD 145/92.')
  const [penerima, setPenerima] = useState(ALAMAT_PERAN.dokter)
  const [hakTulis, setHakTulis] = useState(false)
  const [daftar, setDaftar] = useState([])
  const [audit, setAudit] = useState([])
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

  const unggah = () => jalankan(async (signer, alamat) => {
    const r = await daftarkanBerkasBaru(signer, alamat, new TextEncoder().encode(teks))
    return `berkas ${r.id} didaftarkan, CID ${r.cid}; bahan kunci 170 bita untuk pasien saja, penerima memperoleh cfrag lewat proxy`
  })

  const muatDaftar = () => jalankan(async (signer, alamat) => {
    const ids = await kontrakBacaV3.daftarBerkasPasien(alamat)
    setDaftar(await Promise.all(ids.map(async (id) => ({ id, versi: await kontrakBacaV3.jumlahVersi(id) }))))
    return `${ids.length} berkas`
  })

  // Setiap versi punya capsule sendiri: pasien membuka bahan kunci versi itu dengan kuncinya di klien-umbral
  const bukaTerbaru = (b) => jalankan(async (signer, alamat) => {
    const aes = await bukaMilikPasien(alamat, b.id, b.versi - 1n)
    const r = await bacaVersi(signer, b.id, b.versi - 1n, aes)
    return `berkas ${b.id} versi ${b.versi}: ${new TextDecoder().decode(r.isi)}\nintegritas SHA-256: ${r.utuh ? 'cocok' : 'TIDAK COCOK'}`
  })

  // K17 kelima, K36: satu transaksi tanpa bahan kunci; satu kfrag berlaku untuk seluruh berkas dan seluruh versi pasien
  const beriIzin = () => jalankan(async (signer, alamat) => {
    const r = await beriIzinV3(signer, alamat, penerima, hakTulis)
    return `izin ${hakTulis ? 'baca dan tulis' : 'baca'} diberikan kepada ${namaDariAlamat(penerima)} atas ${r.berkas} berkas (${r.versi} versi) ` +
      `tanpa bahan kunci di rantai; kfrag ${r.bitaKfrag} bita dibuat klien-umbral dan disimpan proxy (sidik ${r.sidik.slice(0, 10)}…, ` +
      `tanda tangan diverifikasi proxy ${r.verifikasiMs} ms); jumlah kfrag di proxy ${r.sebelum} → ${r.sesudah}`
  })

  const cabutIzin = () => jalankan(async (signer, alamat) => {
    const r = await cabutIzinV3(signer, alamat, penerima)
    if (r.galatProxy)
      return `izin ${namaDariAlamat(penerima)} dicabut pada blok ${r.blok} (di rantai: penanda saja); proxy tidak dapat diperiksa ` +
        `(${r.galatProxy}). kfrag dihapus proxy lewat pemantau atau rekonsiliasi saat menyala; transformasi tetap ditolak karena proxy memeriksa izin di rantai`
    const terhapus = r.sesudah < r.sebelum
    return `izin ${namaDariAlamat(penerima)} dicabut pada blok ${r.blok} (di rantai: penanda saja); ` +
      `kfrag ${namaDariAlamat(penerima)} ${terhapus ? 'dihapus proxy' : 'TIDAK berkurang di proxy'} ` +
      `(jumlah kfrag ${r.sebelum} → ${r.sesudah}; POST /pencabutan: dihapus=${r.dihapus}, izinAktif=${r.izinAktif}); data tidak dienkripsi ulang`
  })

  const muatAudit = () => jalankan(async (signer, alamat) => {
    const ids = new Set((await kontrakBacaV3.daftarBerkasPasien(alamat)).map(String))
    const semua = await kontrakBacaV3.queryFilter('*')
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
