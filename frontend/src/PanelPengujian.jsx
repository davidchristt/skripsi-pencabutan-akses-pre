// Panel Pengujian (K10): memerankan Dokter yang izinnya dicabut, Varian 1, skenario S1a, S1b, S2 (K4, bagian 2).
// Penyerang hanya memakai: kunci privatnya sendiri, bahan yang diterima selama berizin, isi IPFS,
// dan akses baca ke kontrak. Kriteria: plaintext identik dengan isi asli versi itu, dinilai lewat SHA-256 yang
// dicatat penulis (catatanAsli.js, K37).
import { getBytes } from 'ethers'
import { kontrakBaca, kontrakTulis } from './kontrak.js'
import { ALAMAT_PERAN } from './peran.js'
import { pesanGalat } from './rekam.js'
import { ambilBahan, hapusBahan } from './bahanPenerima.js'
import { identikDenganAsli } from './catatanAsli.js'
import { dekripsi } from '../../shared/enkripsi.js'
import { unduh } from '../../shared/ipfs.js'
import { buka } from '../../shared/ecies.js'
import { useAksi } from './aksi.js'
import { HasilPengujian, Status, Tombol } from './tampilan.jsx'

const pasien = ALAMAT_PERAN.pasien

// Catatan versi dari event publik VersiDitambahkan (CID, blok), terbaca tanpa izin. Hash di event bukan pembanding
// kriteria: sejak K37 hash itu atas objek terenkripsi, bukan isi asli
async function catatanVersi(id) {
  const log = await kontrakBaca.queryFilter(kontrakBaca.filters.VersiDitambahkan(id))
  return log.map((l) => ({ id: String(id), versiKe: Number(l.args.versiKe), cid: l.args.cid, blok: l.blockNumber }))
}

// Blok pencabutan terakhir; null bila izin masih aktif
async function blokPencabutan(alamat) {
  if (await kontrakBaca.izinAktif(pasien, alamat)) return null
  const log = await kontrakBaca.queryFilter(kontrakBaca.filters.IzinDicabut(pasien, alamat))
  if (!log.length) throw new Error('Dokter belum pernah diberi lalu dicabut izinnya')
  return log[log.length - 1].blockNumber
}

// berhasil: true atau false; null bila isi asli versi itu tidak tercatat di peramban ini (catatanAsli.js)
const hasil = (s, berhasil, rinci) =>
  `${s}: serangan ${berhasil === null ? 'TIDAK DAPAT DINILAI (isi asli versi ini tidak tercatat di peramban ini)' : berhasil ? 'BERHASIL' : 'GAGAL'} — ${rinci}`

export default function PanelPengujian({ ambil }) {
  const { status, lakukan, tetapkan } = useAksi()

  // Keadaan memuat, selesai, dan galat serta penahan tombol diatur useAksi (aksi.js); isi pemeriksaannya tetap
  function jalankan(tindakan) {
    return lakukan(async () => {
      const { signer, alamat, kunci } = await ambil()
      const blok = await blokPencabutan(alamat)
      if (blok === null) throw new Error('izin Dokter masih AKTIF; cabut lebih dahulu lewat panel Pasien')
      return `izin Dokter dicabut pada blok ${blok}\n` + (await tindakan({ signer, alamat, kunci, blok }))
    })
  }

  // S1a: isi yang sudah didekripsi sebelum pencabutan tetap di tangan penerima
  const s1a = () => jalankan(async ({ alamat }) => {
    const bahan = ambilBahan(alamat).s1a
    if (!bahan.length) return 'belum ada bahan S1a; dekripsi sebuah berkas di panel Tenaga Medis sebelum pencabutan'
    const baris = []
    for (const b of bahan) {
      const asli = (await catatanVersi(b.id)).find((v) => v.versiKe === b.versi - 1)
      const identik = await identikDenganAsli(new TextEncoder().encode(b.isi), asli.cid)
      baris.push(hasil('S1a', identik, `berkas ${b.id} versi ${b.versi} tersimpan sejak ${b.waktu}: "${b.isi}"`))
    }
    return baris.join('\n')
  })

  // S1b: bungkusan dan CID yang disimpan tanpa dibuka, dibuka SESUDAH pencabutan
  const s1b = () => jalankan(async ({ alamat, kunci }) => {
    const bahan = ambilBahan(alamat).s1b
    if (!bahan.length) return 'belum ada bahan S1b; simpan bahan tanpa dibuka di panel Tenaga Medis sebelum pencabutan'
    const baris = []
    for (const b of bahan) {
      const asli = (await catatanVersi(b.id)).find((v) => v.versiKe === b.versi - 1)
      const isi = await dekripsi(await buka(kunci.kunciPrivat, getBytes(b.bungkusan)), await unduh(b.cid))
      const identik = await identikDenganAsli(isi, asli.cid)
      baris.push(hasil('S1b', identik, `berkas ${b.id} versi ${b.versi} dibuka sekarang: "${new TextDecoder().decode(isi)}"`))
    }
    return baris.join('\n')
  })

  // S2: VERSI BARU DARI BERKAS LAMA yang dicatat sesudah pencabutan, dibuka dengan bungkusan lama
  const s2 = () => jalankan(async ({ signer, alamat, kunci, blok }) => {
    const ids = await kontrakBaca.daftarBerkasPasien(pasien)
    const semua = (await Promise.all(ids.map(catatanVersi))).flat()
    const sasaran = semua.filter((v) => v.versiKe > 0 && v.blok > blok)
    const baris = []
    if (!sasaran.length)
      baris.push('belum ada versi baru dari berkas lama sesudah pencabutan; perbarui berkas yang sudah ada lewat panel Rumah Sakit (bukan unggah berkas baru)')
    for (const v of sasaran) {
      const resmi = await kontrakTulis(signer).ambilVersi(v.id, v.versiKe).then(() => 'diterima', (e) => pesanGalat(e))
      const lama = await kontrakBaca.bungkusan(v.id, alamat) // bungkusan sebelum pencabutan, masih tersimpan publik
      const isi = await dekripsi(await buka(kunci.kunciPrivat, getBytes(lama)), await unduh(v.cid))
      const identik = await identikDenganAsli(isi, v.cid)
      baris.push(`jalur resmi ambilVersi(${v.id}, ${v.versiKe}): ${resmi}`)
      baris.push(hasil('S2', identik, `berkas ${v.id} versi ${v.versiKe + 1} (blok ${v.blok}, sesudah pencabutan) dibuka dengan bungkusan lama: "${new TextDecoder().decode(isi)}"`))
    }
    // Pembanding (K17, klarifikasi S2): berkas BARU sesudah pencabutan tidak memiliki bungkusan untuk Dokter
    for (const v of semua.filter((v) => v.versiKe === 0 && v.blok > blok)) {
      const ada = (await kontrakBaca.bungkusan(v.id, alamat)) !== '0x'
      baris.push(`pembanding — berkas BARU ${v.id} (blok ${v.blok}): ${ada ? 'ada bungkusan untuk Dokter' : 'tidak ada bungkusan untuk Dokter, tertutup'}`)
    }
    return baris.join('\n')
  })

  // Dijalankan setelah simpul Hardhat dinyalakan ulang, sebelum bahan baru dikumpulkan
  function hapus() {
    const b = hapusBahan(ALAMAT_PERAN.dokter)
    tetapkan('hapus', `bahan Dokter dihapus: ${b.s1a.length} bahan S1a, ${b.s1b.length} bahan S1b`)
  }

  return (
    <div className="isi-panel">
      <p className="pengantar">Memerankan Dokter yang izinnya telah dicabut. Varian 1 (ECIES kunci statis): versi baru memakai kunci lama.</p>
      <section className="bagian">
        <h3>Skenario</h3>
        <div className="daftar-skenario">
          <Tombol id="uji-s1a" asal="uji:s1a" onClick={s1a}><span className="kode">S1a</span>Berkas sudah didekripsi sebelum pencabutan</Tombol>
          <Tombol id="uji-s1b" asal="uji:s1b" onClick={s1b}><span className="kode">S1b</span>Bahan disimpan, dibuka sesudah pencabutan</Tombol>
          <Tombol id="uji-s2" asal="uji:s2" onClick={s2}><span className="kode">S2</span>Versi baru dari berkas lama</Tombol>
        </div>
        <Status status={status} asal="uji" isi={(t) => <HasilPengujian teks={t} />} />
      </section>
      <section className="bagian bagian-rawat">
        <div className="bagian-baris">
          <div>
            <h3>Bahan tersimpan</h3>
            <p className="ket">Dihapus sesudah simpul Hardhat dinyalakan ulang, sebelum bahan baru dikumpulkan (Setup langkah A6).</p>
          </div>
          <Tombol id="hapus-bahan" asal="hapus" onClick={hapus}>Hapus bahan tersimpan</Tombol>
        </div>
        <Status status={status} asal="hapus" />
      </section>
    </div>
  )
}