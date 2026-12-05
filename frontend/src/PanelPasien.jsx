// Panel Pasien (K10): unggah, daftar berkas, beri izin, cabut izin, jejak audit.
import { useState } from 'react'
import { kontrakBaca, kontrakTulis } from './kontrak.js'
import { ALAMAT_PERAN, namaDariAlamat } from './peran.js'
import { daftarkanBerkasBaru, bukaKunciBerkas, bacaVersi } from './rekam.js'
import { bungkus } from '../../shared/ecies.js'
import { useAksi } from './aksi.js'
import { isiContoh } from './isiContoh.js'
import { JejakAudit, PemilihIsi, Status, Tombol } from './tampilan.jsx'

export default function PanelPasien({ ambil }) {
  const [contoh, setContoh] = useState('berkas1_versi1.json')
  const [teks, setTeks] = useState(isiContoh('berkas1_versi1.json'))
  const [penerima, setPenerima] = useState(ALAMAT_PERAN.dokter)
  const [hakTulis, setHakTulis] = useState(false)
  const [daftar, setDaftar] = useState([])
  const [audit, setAudit] = useState([])
  const { status, lakukan } = useAksi()

  // Jalankan satu tindakan dengan penanda tangan dan kunci enkripsi Pasien; keadaan aksi diatur useAksi (aksi.js)
  function jalankan(tindakan) {
    return lakukan(async () => {
      const { signer, alamat, kunci } = await ambil()
      return await tindakan(signer, alamat, kunci)
    })
  }

  const pilihContoh = (nama) => { setContoh(nama); setTeks(isiContoh(nama)) }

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
          <Tombol id="beri-izin" asal="beri-izin" utama onClick={beriIzin}>Beri izin atas seluruh berkas</Tombol>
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