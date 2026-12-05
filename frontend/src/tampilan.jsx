// Komponen tampilan bersama (penyempurnaan tampilan Sistem A, K43 keputusan ketiga): ikon, tombol yang terkunci selama
// aksi berjalan, status aksi, pemformat pesan, dan pemformat hasil panel Pengujian. Teks pesan dan hasil berasal dari
// panel dan modul rekam*.js apa adanya; komponen ini hanya menata dan menandainya.
import { useContext } from 'react'
import { AksiCtx } from './aksi.js'
import { ISI_CONTOH } from './isiContoh.js'

// Satu set ikon garis (20 × 20, tebal garis sama); status tidak pernah dibedakan hanya dengan warna
const GAMBAR = {
  selesai: <path d="M4.5 10.5l3.5 3.5 7.5-8" />,
  galat: <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />,
  peringatan: <><path d="M10 3.2 2.6 16.3h14.8z" /><path d="M10 8.3v3.6M10 14.2v.1" /></>,
  tertutup: <><rect x="4.5" y="9" width="11" height="8" rx="1.5" /><path d="M7 9V6.8a3 3 0 0 1 6 0V9" /></>,
  terbuka: <><rect x="2.5" y="9" width="11" height="8" rx="1.5" /><path d="M11 9V6.3a3 3 0 0 1 6 0v1.4" /></>,
  info: <><circle cx="10" cy="10" r="7" /><path d="M10 9.2v4.4M10 6.6v.1" /></>,
  memuat: <path d="M10 3a7 7 0 1 1-7 7" />,
}

export function Ikon({ nama }) {
  return (
    <svg className={`ikon ikon-${nama}`} viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{GAMBAR[nama]}</svg>
  )
}

/** Tombol aksi: terkunci selama aksi apa pun berjalan; tombol yang sedang berjalan memperlihatkan ikon memuat. */
export function Tombol({ asal, utama = false, onClick, children, className = '', disabled = false, ...lain }) {
  const ctx = useContext(AksiCtx)
  const jalan = ctx.berjalan !== null && ctx.berjalan === asal
  return (
    <button type="button" {...lain} className={['tombol', utama && 'utama', className].filter(Boolean).join(' ')}
      disabled={disabled || ctx.berjalan !== null} aria-busy={jalan || undefined}
      onClick={() => {
        if (ctx.terkunci()) return
        ctx.tandai(asal)
        onClick?.()
      }}>
      {jalan && <Ikon nama="memuat" />}
      {children}
    </button>
  )
}

// Asal status cocok dengan bagian ini: sama persis, atau asal bertingkat "bagian:rincian"
const cocok = (asal, bagian) =>
  [].concat(bagian).some((b) => asal === b || String(asal).startsWith(`${b}:`))

const LABEL = { memuat: 'Memproses…', selesai: 'Selesai', galat: 'Gagal', peringatan: 'Perhatian' }

/** Status aksi terakhir panel, ditampilkan di bagian tombol asalnya. */
export function Status({ status, asal, id = 'pesan-panel', isi }) {
  const ctx = useContext(AksiCtx)
  if (!status || !cocok(status.asal, asal)) return null
  const { keadaan, pesan } = status
  return (
    <div id={id} className={`status status-${keadaan}`} data-keadaan={keadaan} role="status">
      <p className="status-kepala">
        <Ikon nama={keadaan} />
        <strong>{LABEL[keadaan]}</strong>
        {keadaan === 'memuat' && ctx?.mode === 'metamask' && <span>Konfirmasi di jendela MetaMask bila muncul.</span>}
      </p>
      {pesan !== '' && <div className="status-isi">{isi && keadaan === 'selesai' ? isi(pesan) : <TeksPesan teks={pesan} />}</div>}
    </div>
  )
}

// Alamat Ethereum, CID, dan nilai heksadesimal panjang ditulis dengan huruf monospace
const POLA_NILAI = /(0x[0-9a-fA-F]{40}(?![0-9a-fA-F])|0x[0-9a-fA-F]{8,}…?|Qm[1-9A-HJ-NP-Za-km-z]{44})/
// Isi berkas JSON bertingkat di dalam pesan (berkas contoh K30), boleh diapit tanda kutip
const POLA_ISI = /"?(\{\n[\s\S]*?\n\}\n?)"?/

function Teks({ teks }) {
  return teks.split(POLA_NILAI).map((b, i) => (i % 2 ? <code key={i} className="nilai">{b}</code> : b))
}

/** Isi berkas apa adanya, dalam kotak monospace yang dapat digulir. */
export function IsiBerkas({ isi, judul = 'Isi berkas', lipat = false }) {
  const kotak = <pre className="isi-berkas" tabIndex={0}>{isi}</pre>
  if (!lipat) return <div className="isi"><p className="isi-judul">{judul}</p>{kotak}</div>
  return <details className="isi"><summary>{judul}</summary>{kotak}</details>
}

/** Pesan aksi: teks apa adanya, nilai teknis monospace, dan isi berkas JSON dalam kotak tersendiri. */
export function TeksPesan({ teks, lipat = false, judulIsi }) {
  const bagian = []
  let sisa = teks
  for (let m = sisa.match(POLA_ISI); m; m = sisa.match(POLA_ISI)) {
    bagian.push({ teks: sisa.slice(0, m.index).replace(/:\s*$/, '') })
    bagian.push({ isi: m[1].replace(/\n$/, '') })
    sisa = sisa.slice(m.index + m[0].length).replace(/^\n+/, '')
  }
  bagian.push({ teks: sisa })
  return (
    <div className="pesan">
      {bagian.map((b, i) => b.isi !== undefined
        ? <IsiBerkas key={i} isi={b.isi} lipat={lipat} judul={judulIsi} />
        : b.teks && <p key={i} className="pesan-teks"><Teks teks={b.teks} /></p>)}
    </div>
  )
}

// Awal setiap baris hasil panel Pengujian. Isi berkas yang ikut di dalam baris tidak pernah diawali pola ini, karena
// berkas JSON bertingkat selalu diawali spasi, "{", atau "}" pada setiap barisnya
const AWAL_BARIS = /^(?=izin Dokter dicabut pada blok |S1a: |S1b: |S2: |S2-sub: |S2-proxy: |jalur resmi |pembanding — |belum ada |capsule )/m

// Penanda keadaan isi bagi Dokter yang izinnya dicabut: terbuka, tertutup, atau perlu perhatian
function urai(baris) {
  let m = baris.match(/^(S1a|S1b|S2|S2-sub|S2-proxy): serangan (BERHASIL|GAGAL|TIDAK DAPAT DINILAI(?: \([^)]*\))?) — ([\s\S]*)$/)
  if (m) return { kode: m[1], hasil: `serangan ${m[2]}`, rinci: m[3],
    tanda: m[2] === 'BERHASIL' ? 'terbuka' : m[2] === 'GAGAL' ? 'tertutup' : 'peringatan' }
  if ((m = baris.match(/^(S2-sub): (tidak dapat dievaluasi) — ([\s\S]*)$/)))
    return { kode: m[1], hasil: m[2], rinci: m[3], tanda: 'peringatan' }
  if ((m = baris.match(/^jalur resmi (ambilVersi\(\d+, \d+\)): ([\s\S]*)$/)))
    return { kode: 'Jalur resmi', hasil: m[2], rinci: m[1],
      tanda: /^ditolak/.test(m[2]) ? 'tertutup' : m[2] === 'diterima' ? 'terbuka' : 'peringatan' }
  if ((m = baris.match(/^pembanding — (berkas BARU \d+ \(blok \d+\)): ([\s\S]*)$/)))
    return { kode: 'Pembanding', hasil: m[2], rinci: m[1],
      tanda: /tertutup$/.test(m[2]) ? 'tertutup' : /TERBUKA|^ada bungkusan/.test(m[2]) ? 'terbuka' : 'peringatan' }
  if ((m = baris.match(/^capsule ([\s\S]*) (SAMA|berbeda) dengan capsule ([\s\S]*)$/)))
    return { kode: 'Capsule', hasil: m[2], rinci: `capsule ${m[1]} ${m[2]} dengan capsule ${m[3]}`,
      tanda: m[2] === 'berbeda' ? 'info' : 'peringatan' }
  if (baris.startsWith('belum ada ')) return { kode: 'Prasyarat', hasil: 'belum terpenuhi', rinci: baris, tanda: 'peringatan' }
  return { kode: '', hasil: '', rinci: baris, tanda: 'info' }
}

/** Hasil panel Pengujian sebagai daftar baris berstatus; kata hasil setiap baris adalah teks asli jalan itu. */
export function HasilPengujian({ teks }) {
  const baris = teks.split(AWAL_BARIS).map((b) => b.replace(/\n+$/, '')).filter(Boolean)
  const konteks = baris[0]?.startsWith('izin Dokter dicabut pada blok ') ? baris.shift() : null
  const hasil = baris.map(urai)
  const bergembok = hasil.some((b) => b.tanda === 'terbuka' || b.tanda === 'tertutup')
  return (
    <div className="hasil-uji">
      {konteks && <p className="hasil-konteks"><Teks teks={konteks} /></p>}
      <ol className="hasil-daftar">
        {hasil.map((b, i) => (
          <li key={i} className={`hasil-baris tanda-${b.tanda}`} data-tanda={b.tanda}>
            <span className="hasil-kode">{b.kode}</span>
            <span className="hasil-kata"><Ikon nama={b.tanda} />{b.hasil}</span>
            <div className="hasil-rinci"><TeksPesan teks={b.rinci} lipat judulIsi="Isi yang diperoleh Dokter" /></div>
          </li>
        ))}
      </ol>
      {bergembok && (
        <p className="hasil-keterangan">
          <Ikon nama="terbuka" /> terbuka: isi terbaca oleh Dokter yang izinnya dicabut. <Ikon nama="tertutup" /> tertutup: tidak terbaca.
        </p>
      )}
    </div>
  )
}

/** Pemilih isi contoh rekam medis dari testdata/skenario (K30); isinya dimuat ke kotak teks dan tetap dapat disunting. */
export function PemilihIsi({ id, nama, pilih }) {
  return (
    <label className="pemilih-isi" htmlFor={id}>
      <span>Isi contoh</span>
      <select id={id} value={nama} onChange={(e) => pilih(e.target.value)}>
        {ISI_CONTOH.map((b) => <option key={b.nama} value={b.nama}>testdata/skenario/{b.nama}</option>)}
      </select>
    </label>
  )
}

/** Jejak audit panel Pasien: satu baris per kejadian kontrak, dari teks "blok n  Kejadian  isi" apa adanya. */
export function JejakAudit({ baris }) {
  return (
    <table id="audit" className="tabel tabel-audit">
      <thead><tr><th>Blok</th><th>Kejadian</th><th>Isi kejadian</th></tr></thead>
      <tbody>
        {baris.map((b, i) => {
          const m = b.match(/^blok (\d+) {2}(\S+) {2}([\s\S]*)$/)
          return m
            ? <tr key={i}><td className="angka">{m[1]}</td><td>{m[2]}</td><td><Teks teks={m[3]} /></td></tr>
            : <tr key={i}><td colSpan={3}><Teks teks={b} /></td></tr>
        })}
      </tbody>
    </table>
  )
}
