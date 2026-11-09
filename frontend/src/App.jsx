// Kerangka antarmuka (K10): pemilih varian, mode penanda tangan, empat panel, penampil hasil.
// Varian 2 (Tahap 5, K34 kelima) memakai panel sendiri; panel Varian 1 tidak berubah.
import { useState } from 'react'
import { infoKontrak, kontrakBaca, kontrakTulis } from './kontrak.js'
import { adaV2, infoKontrakV2, kontrakBacaV2, kontrakTulisV2 } from './kontrakV2.js'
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

// Kontrak per varian; Varian 2 hanya dapat dipilih bila kontraknya sudah dipasang (kontrakV2.js)
const KONTRAK = {
  1: { info: infoKontrak, baca: kontrakBaca, tulis: kontrakTulis },
  2: adaV2 ? { info: infoKontrakV2, baca: kontrakBacaV2, tulis: kontrakTulisV2 } : null,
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
          <option value="3" disabled>Varian 3 — Proxy Re-Encryption (menyusul)</option>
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
        {panel.id === 'hasil' && <PanelHasil />}
      </section>
    </main>
  )
}