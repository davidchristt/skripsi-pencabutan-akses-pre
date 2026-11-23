// Kerangka antarmuka (K10): pemilih varian, mode penanda tangan, empat panel, penampil hasil.
// Varian 2 (Tahap 5, K34 kelima) memakai panel sendiri; panel Varian 1 tidak berubah.
// Varian 3 (Tahap 5, K34 kelima, K35, K36) juga memakai panel sendiri; kuncinya kunci Umbral di klien-umbral, bukan kunci
// ECIES di peramban, sehingga pemeriksaan dan pendaftaran kunci bercabang untuk Varian 3 saja.
import { useState } from 'react'
import { infoKontrak, kontrakBaca, kontrakTulis } from './kontrak.js'
import { adaV2, infoKontrakV2, kontrakBacaV2, kontrakTulisV2 } from './kontrakV2.js'
import { adaV3, infoKontrakV3, kontrakBacaV3, kontrakTulisV3 } from './kontrakV3.js'
import { daftarkanKunciUmbral, periksaKunciUmbral } from './rekamV3.js'
import { penandaTanganMetaMask, penandaTanganPengembangan } from './penandaTangan.js'
import { ambilKunciEnkripsi, buatKunciEnkripsi } from './kunciEnkripsi.js'
import { ALAMAT_PERAN, NAMA_PERAN } from './peran.js'
import PanelPasien from './PanelPasien.jsx'
import PanelRumahSakit from './PanelRumahSakit.jsx'
import { pesanGalat } from './rekam.js'
import PanelTenagaMedis from './PanelTenagaMedis.jsx'
import PanelPengujian from './PanelPengujian.jsx'
import PanelHasil from './PanelHasil.jsx'
import PanelPasienV2 from './PanelPasienV2.jsx'
import PanelRumahSakitV2 from './PanelRumahSakitV2.jsx'
import PanelTenagaMedisV2 from './PanelTenagaMedisV2.jsx'
import PanelPengujianV2 from './PanelPengujianV2.jsx'
import PanelPasienV3 from './PanelPasienV3.jsx'
import PanelRumahSakitV3 from './PanelRumahSakitV3.jsx'
import PanelTenagaMedisV3 from './PanelTenagaMedisV3.jsx'
import PanelPengujianV3 from './PanelPengujianV3.jsx'

// Kontrak per varian; Varian 2 dan 3 hanya dapat dipilih bila kontraknya sudah dipasang (kontrakV2.js, kontrakV3.js)
const KONTRAK = {
  1: { info: infoKontrak, baca: kontrakBaca, tulis: kontrakTulis },
  2: adaV2 ? { info: infoKontrakV2, baca: kontrakBacaV2, tulis: kontrakTulisV2 } : null,
  3: adaV3 ? { info: infoKontrakV3, baca: kontrakBacaV3, tulis: kontrakTulisV3 } : null,
}

// Panel dan peran yang memakainya; panel Pengujian memerankan Dokter yang izinnya dicabut (K10)
const PANEL = [
  { id: 'pasien', nama: 'Pasien', peran: 'pasien' },
  { id: 'rumahSakit', nama: 'Rumah Sakit', peran: 'rumahSakit' },
  { id: 'tenagaMedis', nama: 'Tenaga Medis', peran: 'dokter' },
  { id: 'pengujian', nama: 'Pengujian', peran: 'dokter' },
  { id: 'hasil', nama: 'Hasil Pengukuran', peran: null },
]

export default function App() {
  const [varian, setVarian] = useState('1')
  const [mode, setMode] = useState('metamask')
  const [panel, setPanel] = useState(PANEL[0])
  const [pesan, setPesan] = useState('')
  const k = KONTRAK[varian]

  const ambilPenandaTangan = () =>
    mode === 'metamask' ? penandaTanganMetaMask() : penandaTanganPengembangan(panel.peran)

  // Penanda tangan, alamat, dan kunci enkripsi peran panel ini; menolak akun atau kunci yang tidak sesuai
  async function ambil() {
    const signer = await ambilPenandaTangan()
    const alamat = await signer.getAddress()
    if (alamat !== ALAMAT_PERAN[panel.peran])
      throw new Error(`akun aktif ${alamat} bukan akun ${NAMA_PERAN[panel.peran]}; ganti akun di MetaMask`)
    // Varian 3: kunci Umbral dipegang klien-umbral (K35); dicocokkan dengan kunci publik dan kunci verifikasi di kontrak
    if (varian === '3') return { signer, alamat, kunci: await periksaKunciUmbral(alamat) }
    const kunci = ambilKunciEnkripsi(alamat)
    if (!kunci || (await k.baca.kunciPublik(alamat)) !== kunci.kunciPublik)
      throw new Error('kunci enkripsi di peramban ini tidak sama dengan yang terdaftar di kontrak; klik Daftarkan kunci enkripsi saya')
    return { signer, alamat, kunci }
  }  
  
  async function daftarkanKunci() {
    setPesan('memproses…')
    try {
      const signer = await ambilPenandaTangan()
      const alamat = await signer.getAddress()
      if (alamat !== ALAMAT_PERAN[panel.peran])
        throw new Error(`akun aktif ${alamat} bukan akun ${NAMA_PERAN[panel.peran]}; ganti akun di MetaMask`)
      if (varian === '3') {
        // K35, K36 pertama: kunci Umbral dibuat atau dimuat klien-umbral; kunci publik dan kunci verifikasi didaftarkan
        const r = await daftarkanKunciUmbral(signer, alamat)
        return setPesan(`${alamat}: kunci Umbral ${r.baru ? 'dibuat' : 'dimuat'} klien-umbral; kunci publik ${r.kunciPublik.slice(0, 12)}… ` +
          `dan kunci verifikasi ${r.kunciVerifikasi.slice(0, 12)}… ${r.daftar.length ? `didaftarkan (${r.daftar.join(' dan ')})` : 'sudah terdaftar'}`)
      }
      const kunci = ambilKunciEnkripsi(alamat) ?? buatKunciEnkripsi(alamat)
      if ((await k.baca.kunciPublik(alamat)) === kunci.kunciPublik)
        return setPesan(`${alamat}: kunci publik ${kunci.kunciPublik.slice(0, 12)}… sudah terdaftar`)
      await (await k.tulis(signer).daftarkanKunciPublik(kunci.kunciPublik)).wait()
      setPesan(`${alamat}: kunci publik ${kunci.kunciPublik.slice(0, 12)}… didaftarkan`)
    } catch (e) {
      setPesan('GAGAL: ' + pesanGalat(e))
    }
  }

  return (
    <main>
      <header>
        <select id="pilih-varian" value={varian} onChange={(e) => { setVarian(e.target.value); setPesan('') }}>
          <option value="1">Varian 1 — ECIES kunci statis</option>
          <option value="2" disabled={!adaV2}>Varian 2 — ECIES rotasi kunci{adaV2 ? '' : ' (kontrak belum dipasang)'}</option>
          <option value="3" disabled={!adaV3}>Varian 3 — Proxy Re-Encryption{adaV3 ? '' : ' (kontrak belum dipasang)'}</option>
        </select>
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="metamask">Penanda tangan: MetaMask</option>
          <option value="pengembangan">Penanda tangan: akun simpul Hardhat</option>
        </select>
        {mode === 'pengembangan' && <strong id="label-mode"> MODE PENGEMBANGAN</strong>}
        <p>Kontrak {k.info.alamat} (chainId {k.info.chainId})</p>
      </header>

      <nav>
        {PANEL.map((p) => (
          <button key={p.id} onClick={() => { setPanel(p); setPesan('') }} disabled={p.id === panel.id}>{p.nama}</button>
        ))}
      </nav>

      <section>
        <h2>{panel.nama}</h2>
        {panel.peran && <button id="daftar-kunci" onClick={daftarkanKunci}>Daftarkan kunci enkripsi saya</button>}
        <pre id="pesan">{pesan}</pre>
        {varian === '1' && panel.id === 'pasien' && <PanelPasien key={mode} ambil={ambil} />}
        {varian === '1' && panel.id === 'rumahSakit' && <PanelRumahSakit key={mode} ambil={ambil} />}
        {varian === '1' && panel.id === 'tenagaMedis' && <PanelTenagaMedis key={mode} ambil={ambil} />}
        {varian === '1' && panel.id === 'pengujian' && <PanelPengujian key={mode} ambil={ambil} />}
        {varian === '2' && panel.id === 'pasien' && <PanelPasienV2 key={mode} ambil={ambil} />}
        {varian === '2' && panel.id === 'rumahSakit' && <PanelRumahSakitV2 key={mode} ambil={ambil} />}
        {varian === '2' && panel.id === 'tenagaMedis' && <PanelTenagaMedisV2 key={mode} ambil={ambil} />}
        {varian === '2' && panel.id === 'pengujian' && <PanelPengujianV2 key={mode} ambil={ambil} />}
        {varian === '3' && panel.id === 'pasien' && <PanelPasienV3 key={mode} ambil={ambil} />}
        {varian === '3' && panel.id === 'rumahSakit' && <PanelRumahSakitV3 key={mode} ambil={ambil} />}
        {varian === '3' && panel.id === 'tenagaMedis' && <PanelTenagaMedisV3 key={mode} ambil={ambil} />}
        {varian === '3' && panel.id === 'pengujian' && <PanelPengujianV3 key={mode} ambil={ambil} />}
        {panel.id === 'hasil' && <PanelHasil />}
      </section>
    </main>
  )
}