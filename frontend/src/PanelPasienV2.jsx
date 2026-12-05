// Panel Pasien Varian 2 (K10, K34 kelima): tampilan sama dengan Varian 1; pemberian izin membungkus setiap versi
// setiap berkas (K17 keenam), dan pembukaan memakai bungkusan per versi.
import { useState } from 'react'
import { kontrakBacaV2, kontrakTulisV2 } from './kontrakV2.js'
import { ALAMAT_PERAN, namaDariAlamat } from './peran.js'
import { daftarkanBerkasBaru, bukaKunciVersi, bacaVersi, beriIzinSemuaVersi } from './rekamV2.js'
import { useAksi } from './aksi.js'
import { isiContoh } from './isiContoh.js'
import { JejakAudit, PemilihIsi, Status, Tombol } from './tampilan.jsx'

export default function PanelPasienV2({ ambil }) {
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
