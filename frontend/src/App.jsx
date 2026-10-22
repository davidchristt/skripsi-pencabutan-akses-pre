// Kerangka antarmuka Varian 1 (K10): pemilih varian, mode penanda tangan, empat panel, penampil hasil.
import { useState } from 'react'
import { infoKontrak, kontrakBaca, kontrakTulis } from './kontrak.js'
import { penandaTanganMetaMask, penandaTanganPengembangan } from './penandaTangan.js'
import { ambilKunciEnkripsi, buatKunciEnkripsi } from './kunciEnkripsi.js'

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

  async function daftarkanKunci() {
    setPesan('memproses…')
    try {
      const signer = await ambilPenandaTangan()
      const alamat = await signer.getAddress()
      const kunci = ambilKunciEnkripsi(alamat) ?? buatKunciEnkripsi(alamat)
      if ((await kontrakBaca.kunciPublik(alamat)) === kunci.kunciPublik)
        return setPesan(`${alamat}: kunci publik ${kunci.kunciPublik.slice(0, 12)}… sudah terdaftar`)
      await (await kontrakTulis(signer).daftarkanKunciPublik(kunci.kunciPublik)).wait()
      setPesan(`${alamat}: kunci publik ${kunci.kunciPublik.slice(0, 12)}… didaftarkan`)
    } catch (e) {
      setPesan('GAGAL: ' + (e.shortMessage ?? e.message))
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
      </section>
    </main>
  )
}