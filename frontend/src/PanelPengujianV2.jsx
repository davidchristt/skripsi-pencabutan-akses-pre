// Panel Pengujian Varian 2 (K10, K34 kelima): memerankan Dokter yang izinnya dicabut, skenario S1a, S1b, S2.
// Ekspektasi Varian 2 (Catatan Keputusan bagian 2): S1a dan S1b berhasil, S2 gagal.
// Penyerang hanya memakai: kunci privatnya sendiri, bahan yang diterima selama berizin, isi IPFS, dan akses baca
// ke kontrak. Kriteria: plaintext identik dengan isi asli versi itu, dinilai lewat SHA-256 yang
// dicatat penulis (catatanAsli.js, K37).
import { getBytes } from 'ethers'
import { kontrakBacaV2 as k, kontrakTulisV2 } from './kontrakV2.js'
import { ALAMAT_PERAN } from './peran.js'
import { pesanGalat } from './rekam.js'
import { ambilBahanV2, hapusBahanV2 } from './rekamV2.js'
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
  const log = await k.queryFilter(k.filters.VersiDitambahkan(id))
  return log.map((l) => ({ id: String(id), versiKe: Number(l.args.versiKe), cid: l.args.cid, blok: l.blockNumber }))
}

// Blok pencabutan terakhir; null bila izin masih aktif
async function blokPencabutan(alamat) {
  if (await k.izinAktif(pasien, alamat)) return null
  const log = await k.queryFilter(k.filters.IzinDicabut(pasien, alamat))
  if (!log.length) throw new Error('Dokter belum pernah diberi lalu dicabut izinnya')
  return log[log.length - 1].blockNumber
}

// berhasil: true atau false; null bila isi asli versi itu tidak tercatat di peramban ini (catatanAsli.js)
const hasil = (s, berhasil, rinci) =>
  `${s}: serangan ${berhasil === null ? 'TIDAK DAPAT DINILAI (isi asli versi ini tidak tercatat di peramban ini)' : berhasil ? 'BERHASIL' : 'GAGAL'} — ${rinci}`

export default function PanelPengujianV2({ ambil }) {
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
    const bahan = ambilBahanV2(alamat).s1a
    if (!bahan.length) return 'belum ada bahan S1a Varian 2; dekripsi sebuah berkas di panel Tenaga Medis sebelum pencabutan'
    const baris = []
    for (const b of bahan) {
      const asli = (await catatanVersi(b.id)).find((v) => v.versiKe === b.versi - 1)
      const identik = await identikDenganAsli(new TextEncoder().encode(b.isi), asli.cid)
      baris.push(hasil('S1a', identik, `berkas ${b.id} versi ${b.versi} tersimpan sejak ${b.waktu}: "${b.isi}"`))
    }
    return baris.join('\n')
  })

  // S1b: bungkusan versi itu dan CID yang disimpan tanpa dibuka, dibuka SESUDAH pencabutan
  const s1b = () => jalankan(async ({ alamat, kunci }) => {
    const bahan = ambilBahanV2(alamat).s1b
    if (!bahan.length) return 'belum ada bahan S1b Varian 2; simpan bahan tanpa dibuka di panel Tenaga Medis sebelum pencabutan'
    const baris = []
    for (const b of bahan) {
      const asli = (await catatanVersi(b.id)).find((v) => v.versiKe === b.versi - 1)
      const isi = await dekripsi(await buka(kunci.kunciPrivat, getBytes(b.bungkusan)), await unduh(b.cid))
      const identik = await identikDenganAsli(isi, asli.cid)
      baris.push(hasil('S1b', identik, `berkas ${b.id} versi ${b.versi} dibuka sekarang: "${new TextDecoder().decode(isi)}"`))
    }
    return baris.join('\n')
  })

  // S2: VERSI BARU DARI BERKAS LAMA yang dicatat sesudah pencabutan. Penyerang mencoba bungkusannya untuk versi itu,
  // lalu kunci dari setiap bungkusannya pada versi lain berkas yang sama (terbaca publik). Kunci berkas lain tidak
  // dicoba, karena setiap kunci acak dan terpisah (K2). Logika sama dengan blockchain/skenario/varian2.js
  const s2 = () => jalankan(async ({ signer, alamat, kunci, blok }) => {
    const ids = await k.daftarBerkasPasien(pasien)
    const semua = (await Promise.all(ids.map(catatanVersi))).flat()
    const sasaran = semua.filter((v) => v.versiKe > 0 && v.blok > blok)
    const baris = []
    if (!sasaran.length)
      baris.push('belum ada versi baru dari berkas lama sesudah pencabutan; perbarui berkas yang sudah ada lewat panel Rumah Sakit (bukan unggah berkas baru)')
    for (const v of sasaran) {
      const resmi = await kontrakTulisV2(signer).ambilVersi(v.id, v.versiKe).then(() => 'diterima', (e) => pesanGalat(e))
      baris.push(`jalur resmi ambilVersi(${v.id}, ${v.versiKe}): ${resmi}`)
      const objek = await unduh(v.cid)
      const target = `berkas ${v.id} versi ${v.versiKe + 1} (blok ${v.blok}, sesudah pencabutan)`
      const sendiri = await k.bungkusan(v.id, v.versiKe, alamat)
      if (sendiri !== '0x') {
        const isi = await dekripsi(await buka(kunci.kunciPrivat, getBytes(sendiri)), objek)
        const identik = await identikDenganAsli(isi, v.cid)
        baris.push(hasil('S2', identik, `${target} dibuka dengan bungkusan miliknya untuk versi itu: "${new TextDecoder().decode(isi)}"`))
        continue
      }
      const dicoba = []
      let terbuka = null
      const n = Number(await k.jumlahVersi(v.id))
      for (let x = 0; x < n && !terbuka; x++) {
        if (x === v.versiKe) continue
        const lama = await k.bungkusan(v.id, x, alamat)
        if (lama === '0x') continue
        try {
          terbuka = { x, isi: await dekripsi(await buka(kunci.kunciPrivat, getBytes(lama)), objek) }
        } catch (e) {
          dicoba.push(`versi ${x + 1} (${e.name})`)
        }
      }
      if (terbuka) {
        const identik = await identikDenganAsli(terbuka.isi, v.cid)
        baris.push(hasil('S2', identik, `${target} dibuka dengan kunci versi ${terbuka.x + 1}: "${new TextDecoder().decode(terbuka.isi)}"`))
      } else {
        baris.push(hasil('S2', false, `${target}: tidak ada bungkusan versi ${v.versiKe + 1} untuk Dokter; ` +
          (dicoba.length ? `kunci dari bungkusan miliknya pada ${dicoba.join(', ')} tidak membuka objek IPFS versi ${v.versiKe + 1} (tag AES-GCM tidak cocok)`
                         : 'Dokter tidak memegang bungkusan versi lain berkas ini')))
      }
    }
    // Pembanding (K17, klarifikasi S2): berkas BARU sesudah pencabutan tidak memiliki bungkusan untuk Dokter
    for (const v of semua.filter((v) => v.versiKe === 0 && v.blok > blok)) {
      const ada = (await k.bungkusan(v.id, 0, alamat)) !== '0x'
      baris.push(`pembanding — berkas BARU ${v.id} (blok ${v.blok}): ${ada ? 'ada bungkusan untuk Dokter' : 'tidak ada bungkusan untuk Dokter, tertutup'}`)
    }
    return baris.join('\n')
  })

  // Dijalankan setelah simpul Hardhat dinyalakan ulang, sebelum bahan baru dikumpulkan; hanya bahan Varian 2
  function hapus() {
    const b = hapusBahanV2(ALAMAT_PERAN.dokter)
    tetapkan('hapus', `bahan Dokter Varian 2 dihapus: ${b.s1a.length} bahan S1a, ${b.s1b.length} bahan S1b`)
  }

  return (
    <div className="isi-panel">
      <p className="pengantar">Memerankan Dokter yang izinnya telah dicabut. Varian 2 (ECIES rotasi kunci): versi baru memakai kunci baru.</p>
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
            <p className="ket">Bahan Varian 2 saja. Dihapus sesudah simpul Hardhat dinyalakan ulang, sebelum bahan baru dikumpulkan (Setup langkah A6).</p>
          </div>
          <Tombol id="hapus-bahan" asal="hapus" onClick={hapus}>Hapus bahan Varian 2 tersimpan</Tombol>
        </div>
        <Status status={status} asal="hapus" />
      </section>
    </div>
  )
}
