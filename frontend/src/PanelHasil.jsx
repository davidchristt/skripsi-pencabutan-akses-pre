// Penampil hasil pengukuran (K10): membaca berkas CSV keluaran instrumentasi (K19) dan menampilkannya.
// Hanya menampilkan; pengukuran dilakukan skrip dengan kunci di .env, bukan lewat antarmuka (K18 keempat).
import { useState } from 'react'
import { KOLOM } from '../../shared/instrumentasi.js'
import { useAksi } from './aksi.js'
import { Ikon, Status } from './tampilan.jsx'

// Pengurai CSV RFC 4180: sel bertanda kutip boleh memuat koma, tanda kutip ganda, dan baris baru
function uraiCsv(teks) {
  const baris = [[]]
  let sel = '', kutip = false
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i]
    if (kutip) {
      if (c === '"' && teks[i + 1] === '"') { sel += '"'; i++ }
      else if (c === '"') kutip = false
      else sel += c
    } else if (c === '"') kutip = true
    else if (c === ',') { baris.at(-1).push(sel); sel = '' }
    else if (c === '\n') { baris.at(-1).push(sel.replace(/\r$/, '')); sel = ''; baris.push([]) }
    else sel += c
  }
  if (sel || baris.at(-1).length) baris.at(-1).push(sel)
  return baris.filter((b) => b.length > 1 || b[0])
}

// Titik pemenggalan baris tanpa mengubah teks: sesudah garis bawah nama kolom dan sesudah "T" waktu ISO 8601
const penggal = (teks, pola) => teks.split(pola).flatMap((b, i, a) => (i < a.length - 1 ? [b, <wbr key={i} />] : [b]))

export default function PanelHasil() {
  const [data, setData] = useState(null)
  const { status, tetapkan } = useAksi()

  async function muat(e) {
    const berkas = e.target.files[0]
    if (!berkas) return
    const [kepala, ...isi] = uraiCsv(await berkas.text())
    if (kepala?.join(',') !== KOLOM.join(',')) {
      setData(null)
      return tetapkan('berkas', `${berkas.name} bukan keluaran instrumentasi K19; kolom yang diharapkan: ${KOLOM.join(', ')}`, 'galat')
    }
    const cacat = isi.findIndex((b) => b.length !== KOLOM.length)
    if (cacat >= 0) {
      setData(null)
      return tetapkan('berkas', `baris data ke-${cacat + 1} memiliki ${isi[cacat].length} kolom, bukan ${KOLOM.length}`, 'galat')
    }
    setData(isi)
    tetapkan('berkas', `${berkas.name}: ${isi.length} baris pengukuran`)
  }

  return (
    <div className="isi-panel">
      <p className="pengantar">Menampilkan berkas CSV keluaran skrip pengukuran. Antarmuka hanya membaca berkas; pengukuran dijalankan
        skrip, bukan lewat antarmuka.</p>
      <section className="bagian">
        <h3>Berkas hasil pengukuran</h3>
        <label className="pilih-berkas">
          <span>Pilih berkas CSV</span>
          <input id="berkas-hasil" type="file" accept=".csv" onChange={muat} />
        </label>
        <Status status={status} asal="berkas" />
        {data?.some((b) => b[11].split(';').includes('status=demonstrasi')) && (
          <p className="lencana-data"><Ikon nama="peringatan" /><strong id="label-demonstrasi">data demonstrasi, bukan data penelitian</strong></p>
        )}
      </section>
      {data && (
        <section className="bagian">
          <div className="gulir-tabel">
            <table id="tabel-hasil" className="tabel tabel-hasil">
              <thead><tr>{KOLOM.map((k) => <th key={k}>{penggal(k, /(?<=_)/)}</th>)}</tr></thead>
              <tbody>{data.map((b, i) => <tr key={i}>{b.map((s, j) => <td key={j}>{j === 0 ? penggal(s, /(?<=T)/) : s}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}