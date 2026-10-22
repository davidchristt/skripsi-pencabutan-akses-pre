// Kerangka antarmuka Varian 1 (K10): pemilih varian, mode penanda tangan, empat panel, penampil hasil.
import { useState } from 'react'
import { infoKontrak, kontrakBaca, kontrakTulis } from './kontrak.js'
import { penandaTanganMetaMask, penandaTanganPengembangan } from './penandaTangan.js'
import { ambilKunciEnkripsi, buatKunciEnkripsi } from './kunciEnkripsi.js'
import { ALAMAT_PERAN, NAMA_PERAN } from './peran.js'
import PanelPasien from './PanelPasien.jsx'
import PanelRumahSakit from './PanelRumahSakit.jsx'
import { pesanGalat } from './rekam.js'
import PanelTenagaMedis from './PanelTenagaMedis.jsx'
import PanelPengujian from './PanelPengujian.jsx'
import PanelHasil from './PanelHasil.jsx'

// Panel dan peran yang memakainya; panel Pengujian memerankan Dokter yang izinnya dicabut (K10)
const PANEL = [
  { id: 'pasien', nama: 'Pasien', peran: 'pasien' },
  { id: 'rumahSakit', nama: 'Rumah Sakit', peran: 'rumahSakit' },
  { id: 'tenagaMedis', nama: 'Tenaga Medis', peran: 'dokter' },
  { id: 'pengujian', nama: 'Pengujian', peran: 'dokter' },
  { id: 'hasil', nama: 'Hasil Pengukuran', peran: null },
]

export default function App() {
  const [mode, setMode] = useState('metamask')
  const [panel, setPanel] = useState(PANEL[0])
  const [pesan, setPesan] = useState('')

  const ambilPenandaTangan = () =>
    mode === 'metamask' ? penandaTanganMetaMask() : penandaTanganPengembangan(panel.peran)

  // Penanda tangan, alamat, dan kunci enkripsi peran panel ini; menolak akun atau kunci yang tidak sesuai
  async function ambil() {
    const signer = await ambilPenandaTangan()
    const alamat = await signer.getAddress()
    if (alamat !== ALAMAT_PERAN[panel.peran])
      throw new Error(`akun aktif ${alamat} bukan akun ${NAMA_PERAN[panel.peran]}; ganti akun di MetaMask`)
    const kunci = ambilKunciEnkripsi(alamat)
    if (!kunci || (await kontrakBaca.kunciPublik(alamat)) !== kunci.kunciPublik)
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
      if ((await kontrakBaca.kunciPublik(alamat)) === kunci.kunciPublik)
        return setPesan(`${alamat}: kunci publik ${kunci.kunciPublik.slice(0, 12)}… sudah terdaftar`)
      await (await kontrakTulis(signer).daftarkanKunciPublik(kunci.kunciPublik)).wait()
      setPesan(`${alamat}: kunci publik ${kunci.kunciPublik.slice(0, 12)}… didaftarkan`)
    } catch (e) {
      setPesan('GAGAL: ' + pesanGalat(e))
    }
  }

  return (
    <main>
      <header>
        <select value="1" disabled title="Varian 2 dan 3 menyusul pada Tahap 5">
          <option value="1">Varian 1 — ECIES kunci statis</option>
        </select>
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="metamask">Penanda tangan: MetaMask</option>
          <option value="pengembangan">Penanda tangan: akun simpul Hardhat</option>
        </select>
        {mode === 'pengembangan' && <strong id="label-mode"> MODE PENGEMBANGAN</strong>}
        <p>Kontrak {infoKontrak.alamat} (chainId {infoKontrak.chainId})</p>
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
        {panel.id === 'pasien' && <PanelPasien key={mode} ambil={ambil} />}
        {panel.id === 'rumahSakit' && <PanelRumahSakit key={mode} ambil={ambil} />}
        {panel.id === 'tenagaMedis' && <PanelTenagaMedis key={mode} ambil={ambil} />}
        {panel.id === 'pengujian' && <PanelPengujian key={mode} ambil={ambil} />}
        {panel.id === 'hasil' && <PanelHasil />}
      </section>
    </main>
  )
}