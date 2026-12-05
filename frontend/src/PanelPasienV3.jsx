// Panel Pasien Varian 3 (K10, K34 kelima): tampilan sama dengan Varian 1 dan 2. Pemberian izin tanpa bahan kunci di
// rantai: kfrag dibuat klien-umbral dengan kunci pasien lalu disimpan proxy (K36); pencabutan menghapus kfrag di proxy.
import { useState } from 'react'
import { kontrakBacaV3 } from './kontrakV3.js'
import { ALAMAT_PERAN, namaDariAlamat } from './peran.js'
import { daftarkanBerkasBaru, bukaMilikPasien, bacaVersi, beriIzinV3, cabutIzinV3 } from './rekamV3.js'
import { useAksi } from './aksi.js'
import { isiContoh } from './isiContoh.js'
import { JejakAudit, PemilihIsi, Status, Tombol } from './tampilan.jsx'

export default function PanelPasienV3({ ambil }) {
  const [contoh, setContoh] = useState('berkas1_versi1.json')
  const [teks, setTeks] = useState(isiContoh('berkas1_versi1.json'))
  const [penerima, setPenerima] = useState(ALAMAT_PERAN.dokter)
  const [hakTulis, setHakTulis] = useState(false)
  const [daftar, setDaftar] = useState([])
  const [audit, setAudit] = useState([])
  const { status, lakukan } = useAksi()

  // Keadaan aksi diatur useAksi (aksi.js)
  function jalankan(tindakan) {
    return lakukan(async () => {
      const { signer, alamat } = await ambil()
      return await tindakan(signer, alamat)
    })
  }

  const pilihContoh = (nama) => { setContoh(nama); setTeks(isiContoh(nama)) }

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
    <div className="isi-panel">
      <section className="bagian">
        <h3>Unggah rekam medis</h3>
        <PemilihIsi id="isi-contoh" nama={contoh} pilih={pilihContoh} />
        <textarea rows={8} value={teks} onChange={(e) => setTeks(e.target.value)} aria-label="Isi rekam medis" spellCheck={false} />
        <div className="aksi">
          <Tombol id="unggah" asal="unggah" utama onClick={unggah}>Enkripsi, unggah ke IPFS, daftarkan</Tombol>
        </div>
        <Status status={status} asal="unggah" />
      </section>

      <section className="bagian">
        <div className="bagian-baris">
          <h3>Berkas saya</h3>
          <Tombol id="muat-daftar" asal="muat-daftar" onClick={muatDaftar}>Muat daftar berkas</Tombol>
        </div>
        {daftar.length > 0 && (
          <table className="tabel">
            <thead><tr><th>Berkas</th><th>Jumlah versi</th><th>Tindakan</th></tr></thead>
            <tbody>{daftar.map((b) => (
              <tr key={String(b.id)} data-berkas={String(b.id)}>
                <td>berkas {String(b.id)}</td><td>{String(b.versi)} versi</td>
                <td><Tombol asal={`buka:${b.id}`} onClick={() => bukaTerbaru(b)}>Buka versi terbaru</Tombol></td>
              </tr>
            ))}</tbody>
          </table>
        )}
        <Status status={status} asal={['muat-daftar', 'buka']} />
      </section>

      <section className="bagian">
        <h3>Pemberian dan pencabutan izin</h3>
        <p className="ket">Berlaku per penerima, atas seluruh berkas dan seluruh versi milik pasien.</p>
        <div className="baris-isian">
          <label>Penerima
            <select id="penerima" value={penerima} onChange={(e) => setPenerima(e.target.value)}>
              <option value={ALAMAT_PERAN.dokter}>Dokter</option>
              <option value={ALAMAT_PERAN.rumahSakit}>Rumah Sakit</option>
            </select>
          </label>
          <label className="centang"><input type="checkbox" checked={hakTulis} onChange={(e) => setHakTulis(e.target.checked)} /> hak tulis</label>
        </div>
        <div className="aksi">
          <Tombol id="beri-izin" asal="beri-izin" utama onClick={beriIzin}>Beri izin atas seluruh berkas dan seluruh versi</Tombol>
          <Tombol id="cabut-izin" asal="cabut-izin" onClick={cabutIzin}>Cabut izin</Tombol>
        </div>
        <Status status={status} asal={['beri-izin', 'cabut-izin']} />
      </section>

      <section className="bagian">
        <div className="bagian-baris">
          <h3>Jejak audit</h3>
          <Tombol id="muat-audit" asal="muat-audit" onClick={muatAudit}>Muat jejak audit</Tombol>
        </div>
        <Status status={status} asal="muat-audit" />
        {audit.length > 0 && <JejakAudit baris={audit} />}
      </section>
    </div>
  )
}
