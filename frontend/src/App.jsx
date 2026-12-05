// Kerangka antarmuka (K10): pemilih varian, mode penanda tangan, empat panel, penampil hasil.
// Varian 2 (Tahap 5, K34 kelima) memakai panel sendiri; panel Varian 1 tidak berubah.
// Varian 3 (Tahap 5, K34 kelima, K35, K36) juga memakai panel sendiri; kuncinya kunci Umbral di klien-umbral, bukan kunci
// ECIES di peramban, sehingga pemeriksaan dan pendaftaran kunci bercabang untuk Varian 3 saja.
// Tata letak dan keadaan aksi: penyempurnaan tampilan Sistem A (K43 keputusan ketiga). Satu aksi berjalan dalam satu
// waktu; selama itu pemilih varian, pemilih mode, navigasi, dan semua tombol aksi terkunci (aksi.js).
import { useState } from 'react'
import { infoKontrak, kontrakBaca, kontrakTulis } from './kontrak.js'
import { adaV2, infoKontrakV2, kontrakBacaV2, kontrakTulisV2 } from './kontrakV2.js'
import { adaV3, infoKontrakV3, kontrakBacaV3, kontrakTulisV3 } from './kontrakV3.js'
import { daftarkanKunciUmbral, periksaKunciUmbral } from './rekamV3.js'
import { AKUN_SIMPUL, penandaTanganMetaMask, penandaTanganPengembangan } from './penandaTangan.js'
import { ambilKunciEnkripsi, buatKunciEnkripsi } from './kunciEnkripsi.js'
import { ALAMAT_PERAN, NAMA_PERAN } from './peran.js'
import { AksiCtx, useAksi, useKunciAksi } from './aksi.js'
import { Ikon, Status, Tombol } from './tampilan.jsx'
import PanelPasien from './PanelPasien.jsx'
import PanelRumahSakit from './PanelRumahSakit.jsx'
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

// Nama varian di naskah (K11) dan nama kontraknya
const VARIAN = [
  { id: '1', nama: 'Varian 1', mekanisme: 'ECIES kunci statis', kontrak: 'VarianStatis', ada: true },
  { id: '2', nama: 'Varian 2', mekanisme: 'ECIES rotasi kunci', kontrak: 'VarianRotasiKunci', ada: adaV2 },
  { id: '3', nama: 'Varian 3', mekanisme: 'Proxy Re-Encryption', kontrak: 'VarianPRE', ada: adaV3 },
]

// Panel dan peran yang memakainya; panel Pengujian memerankan Dokter yang izinnya dicabut (K10)
const PANEL = [
  { id: 'pasien', nama: 'Pasien', peran: 'pasien', ket: 'Pemilik data' },
  { id: 'rumahSakit', nama: 'Rumah Sakit', peran: 'rumahSakit', ket: 'Pengunggah rekam medis' },
  { id: 'tenagaMedis', nama: 'Tenaga Medis', peran: 'dokter', ket: 'Dokter penerima izin' },
  { id: 'pengujian', nama: 'Pengujian', peran: 'dokter', ket: 'Dokter yang izinnya dicabut' },
  { id: 'hasil', nama: 'Hasil Pengukuran', peran: null, ket: 'Berkas CSV keluaran skrip' },
]

export default function App() {
  const [varian, setVarian] = useState('1')
  const [mode, setMode] = useState('metamask')
  const [panel, setPanel] = useState(PANEL[0])
  const penahan = useKunciAksi(mode)
  const { status, lakukan, kosongkan } = useAksi(penahan)
  const k = KONTRAK[varian]
  const v = VARIAN.find((x) => x.id === varian)
  const sibuk = penahan.berjalan !== null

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

  const daftarkanKunci = () => lakukan(async () => {
    const signer = await ambilPenandaTangan()
    const alamat = await signer.getAddress()
    if (alamat !== ALAMAT_PERAN[panel.peran])
      throw new Error(`akun aktif ${alamat} bukan akun ${NAMA_PERAN[panel.peran]}; ganti akun di MetaMask`)
    if (varian === '3') {
      // K35, K36 pertama: kunci Umbral dibuat atau dimuat klien-umbral; kunci publik dan kunci verifikasi didaftarkan
      const r = await daftarkanKunciUmbral(signer, alamat)
      return `${alamat}: kunci Umbral ${r.baru ? 'dibuat' : 'dimuat'} klien-umbral; kunci publik ${r.kunciPublik.slice(0, 12)}… ` +
        `dan kunci verifikasi ${r.kunciVerifikasi.slice(0, 12)}… ${r.daftar.length ? `didaftarkan (${r.daftar.join(' dan ')})` : 'sudah terdaftar'}`
    }
    const kunci = ambilKunciEnkripsi(alamat) ?? buatKunciEnkripsi(alamat)
    if ((await k.baca.kunciPublik(alamat)) === kunci.kunciPublik)
      return `${alamat}: kunci publik ${kunci.kunciPublik.slice(0, 12)}… sudah terdaftar`
    await (await k.tulis(signer).daftarkanKunciPublik(kunci.kunciPublik)).wait()
    return `${alamat}: kunci publik ${kunci.kunciPublik.slice(0, 12)}… didaftarkan`
  })

  return (
    <AksiCtx.Provider value={penahan}>
      <header className="kepala">
        <div className="kepala-judul">
          <h1>Prototipe Rekam Medis Terdistribusi</h1>
          <p>Pemberian dan pencabutan izin berbasis blockchain dan IPFS</p>
        </div>
        <div className="kepala-mode">
          <label htmlFor="pilih-mode">Penanda tangan</label>
          <select id="pilih-mode" value={mode} disabled={sibuk} onChange={(e) => setMode(e.target.value)}>
            <option value="metamask">MetaMask</option>
            <option value="pengembangan">Akun simpul Hardhat</option>
          </select>
          {mode === 'pengembangan' && (
            <span className="lencana-mode"><Ikon nama="peringatan" /><strong id="label-mode">MODE PENGEMBANGAN</strong></span>
          )}
        </div>
      </header>

      <div className="pita-varian">
        <fieldset id="pilih-varian" className="pemilih-varian" disabled={sibuk}>
          <legend className="tersembunyi">Varian</legend>
          {VARIAN.map((x) => (
            <label key={x.id} className={`opsi-varian${x.id === varian ? ' terpilih' : ''}${x.ada ? '' : ' tak-tersedia'}`}>
              <input type="radio" name="varian" value={x.id} checked={x.id === varian} disabled={!x.ada}
                onChange={(e) => { setVarian(e.target.value); kosongkan() }} />
              <span className="opsi-nama">{x.nama}</span>
              <span className="opsi-mekanisme">{x.mekanisme}{x.ada ? '' : ' (kontrak belum dipasang)'}</span>
            </label>
          ))}
        </fieldset>
        <dl className="info-kontrak">
          <div><dt>Kontrak {v.kontrak}</dt><dd><code className="nilai">{k.info.alamat}</code></dd></div>
          <div><dt>Jaringan</dt><dd>Hardhat lokal, chainId {k.info.chainId}</dd></div>
        </dl>
      </div>

      <div className="tata">
        <nav className="rel-peran" aria-label="Panel">
          {PANEL.map((p) => (
            <button key={p.id} type="button" className={`item-peran${p.peran ? '' : ' item-hasil'}`} disabled={sibuk}
              aria-current={p.id === panel.id ? 'page' : undefined}
              onClick={() => { if (p.id !== panel.id) { setPanel(p); kosongkan() } }}>
              <span className="item-nama">{p.nama}</span>
              <span className="item-ket">{p.ket}</span>
            </button>
          ))}
        </nav>

        <main className={panel.id === 'hasil' ? 'panel panel-lebar' : 'panel'}>
          <div className="panel-kepala">
            <div>
              <h2>{panel.nama}</h2>
              {panel.peran && <p className="panel-varian">{v.nama}, {v.mekanisme}</p>}
              {panel.peran && (
                <p className="panel-akun">
                  Akun {NAMA_PERAN[panel.peran]} <code className="nilai">{ALAMAT_PERAN[panel.peran]}</code>
                  <span> (akun uji Hardhat #{AKUN_SIMPUL[panel.peran]})</span>
                </p>
              )}
            </div>
            {panel.peran && (
              <div className="panel-kunci">
                <Tombol id="daftar-kunci" asal="daftar-kunci" onClick={daftarkanKunci}>Daftarkan kunci enkripsi saya</Tombol>
                <p>
                  {varian === '3'
                    ? 'Kunci Umbral dipegang klien-umbral; kunci publik dan kunci verifikasinya didaftarkan ke kontrak.'
                    : 'Pasangan kunci disimpan di peramban ini; kunci publiknya didaftarkan ke kontrak.'}
                </p>
              </div>
            )}
          </div>
          {panel.peran && status && <div className="panel-status"><Status id="pesan" status={status} asal="daftar-kunci" /></div>}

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
        </main>
      </div>
    </AksiCtx.Provider>
  )
}