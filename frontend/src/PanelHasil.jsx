// Penampil hasil pengukuran (K10): membaca berkas CSV keluaran instrumentasi (K19) dan menampilkannya.
// Hanya menampilkan; pengukuran dilakukan skrip dengan kunci di .env, bukan lewat antarmuka (K18 keempat).
import { useState } from 'react'
import { KOLOM } from '../../shared/instrumentasi.js'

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

export default function PanelHasil() {
  const [data, setData] = useState(null)
  const [pesan, setPesan] = useState('')

  async function muat(e) {
    const berkas = e.target.files[0]
    if (!berkas) return
    const [kepala, ...isi] = uraiCsv(await berkas.text())
    if (kepala?.join(',') !== KOLOM.join(',')) {
      setData(null)
      return setPesan(`GAGAL: ${berkas.name} bukan keluaran instrumentasi K19; kolom yang diharapkan: ${KOLOM.join(', ')}`)
    }
    const cacat = isi.findIndex((b) => b.length !== KOLOM.length)
    if (cacat >= 0) {
      setData(null)
      return setPesan(`GAGAL: baris data ke-${cacat + 1} memiliki ${isi[cacat].length} kolom, bukan ${KOLOM.length}`)
    }
    setData(isi)
    setPesan(`${berkas.name}: ${isi.length} baris pengukuran`)
  }

  return (
    <div>
      <input id="berkas-hasil" type="file" accept=".csv" onChange={muat} />
      <pre id="pesan-panel">{pesan}</pre>
      {data?.some((b) => b[11].split(';').includes('status=demonstrasi')) && (
        <p><strong id="label-demonstrasi">data demonstrasi, bukan data penelitian</strong></p>
      )}
      {data && (
        <table id="tabel-hasil">
          <thead><tr>{KOLOM.map((k) => <th key={k}>{k}</th>)}</tr></thead>
          <tbody>{data.map((b, i) => <tr key={i}>{b.map((s, j) => <td key={j}>{s}</td>)}</tr>)}</tbody>
        </table>
      )}
    </div>
  )
}