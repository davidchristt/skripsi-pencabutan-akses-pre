// Panel Pengujian Varian 3 (K10, K34 kelima): memerankan Dokter yang izinnya dicabut, skenario S1a, S1b, S2, S2-sub,
// dan S2-proxy. Ekspektasi Varian 3 (Catatan Keputusan bagian 2): S1a dan S1b berhasil; S2, S2-sub, S2-proxy gagal.
// Penyerang hanya memakai: kunci privatnya sendiri (di klien-umbral), bahan yang diterima selama berizin (cfrag dan
// kunci AES, dicatat panel Tenaga Medis), isi IPFS, dan akses baca ke kontrak; capsule versi baru terbaca publik lewat
// getter bahanKunci (K23 ketiga). Kriteria: plaintext identik dengan isi asli versi itu, dinilai lewat SHA-256 yang
// dicatat penulis (catatanAsli.js, K37). Disiplin peran (K36 keenam): setiap panggilan klien-umbral di panel ini
// diperiksa lebih dahulu dan hanya memakai kunci milik Dokter sendiri. Logika sama dengan blockchain/skenario/varian3.js.
import { getBytes } from 'ethers'
import { kontrakBacaV3 as k, kontrakTulisV3 } from './kontrakV3.js'
import { GalatLayanan, klien, proxy, statusProxy } from './layananV3.js'
import { ALAMAT_PERAN } from './peran.js'
import { pesanGalat } from './rekam.js'
import { ambilBahanV3, bahanVersi, hapusBahanV3, sama } from './rekamV3.js'
import { identikDenganAsli } from './catatanAsli.js'
import { dekripsi } from '../../shared/enkripsi.js'
import { unduh } from '../../shared/ipfs.js'
import { useAksi } from './aksi.js'
import { HasilPengujian, Status, Tombol } from './tampilan.jsx'

const pasien = ALAMAT_PERAN.pasien
const penyerang = ALAMAT_PERAN.dokter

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

/** Disiplin peran (K36 keenam): klien-umbral hanya dipanggil dengan kunci milik penyerang sendiri. */
function wajibKunciSendiri(pemilik, tindakan) {
  if (!sama(pemilik, penyerang))
    throw new Error(`disiplin peran (K36 keenam): ${tindakan} memakai kunci ${pemilik}, padahal penyerang ${penyerang}; dibatalkan`)
}

/** Membuka cfrag untuk capsule tertentu dengan kunci penyerang sendiri; mengembalikan kunci AES. */
async function bukaCfrag(pemilik, tindakan, b) {
  wajibKunciSendiri(pemilik, tindakan)
  const r = await klien('/buka-transformasi', { pemilik, kunciPublikPasien: b.kunciPublikPasien, kunciVerifikasiPasien: b.kunciVerifikasiPasien,
    capsule: b.capsule, ciphertextKunci: b.ciphertextKunci, cfrag: b.cfrag })
  return getBytes(r.kunciAes)
}

// Bahan yang diterima Dokter selama berizin untuk satu berkas (S1a dan S1b), kecuali versi sasaran (versi mulai 1)
const bahanBerkas = (alamat, id, kecualiVersi) => {
  const b = ambilBahanV3(alamat)
  return [...b.s1a, ...b.s1b].filter((x) => String(x.id) === String(id) && x.versi !== kecualiVersi)
}

const tulisan = (isi) => new TextDecoder().decode(isi)

export default function PanelPengujianV3({ ambil }) {
  const { status, lakukan, tetapkan } = useAksi()

  // Keadaan memuat, selesai, dan galat serta penahan tombol diatur useAksi (aksi.js); isi pemeriksaannya tetap
  function jalankan(tindakan) {
    return lakukan(async () => {
      const { signer, alamat } = await ambil()
      const blok = await blokPencabutan(alamat)
      if (blok === null) throw new Error('izin Dokter masih AKTIF; cabut lebih dahulu lewat panel Pasien')
      return `izin Dokter dicabut pada blok ${blok}\n` + (await tindakan({ signer, alamat, blok }))
    })
  }

  // Sasaran S2, S2-sub, dan S2-proxy: VERSI BARU DARI BERKAS LAMA yang dicatat sesudah pencabutan (klarifikasi S2)
  async function sasaranSesudah(blok) {
    const ids = await k.daftarBerkasPasien(pasien)
    const semua = (await Promise.all(ids.map(catatanVersi))).flat()
    return { semua, sasaran: semua.filter((v) => v.versiKe > 0 && v.blok > blok) }
  }
  const belumAda = 'belum ada versi baru dari berkas lama sesudah pencabutan; perbarui berkas yang sudah ada lewat panel Rumah Sakit (bukan unggah berkas baru)'
  const sebut = (v) => `berkas ${v.id} versi ${v.versiKe + 1} (blok ${v.blok}, sesudah pencabutan)`

  // S1a: isi yang sudah didekripsi sebelum pencabutan tetap di tangan penerima
  const s1a = () => jalankan(async ({ alamat }) => {
    const bahan = ambilBahanV3(alamat).s1a
    if (!bahan.length) return 'belum ada bahan S1a Varian 3; dekripsi sebuah berkas di panel Tenaga Medis sebelum pencabutan'
    const baris = []
    for (const b of bahan) {
      const asli = (await catatanVersi(b.id)).find((v) => v.versiKe === b.versi - 1)
      const identik = await identikDenganAsli(new TextEncoder().encode(b.isi), asli.cid)
      baris.push(hasil('S1a', identik, `berkas ${b.id} versi ${b.versi} tersimpan sejak ${b.waktu}: "${b.isi}"`))
    }
    return baris.join('\n')
  })

  // S1b: cfrag versi itu dan CID yang disimpan tanpa dibuka, dibuka SESUDAH pencabutan dengan kunci Dokter sendiri
  const s1b = () => jalankan(async ({ alamat }) => {
    const bahan = ambilBahanV3(alamat).s1b
    if (!bahan.length) return 'belum ada bahan S1b Varian 3; simpan bahan tanpa dibuka di panel Tenaga Medis sebelum pencabutan'
    const baris = []
    for (const b of bahan) {
      const asli = (await catatanVersi(b.id)).find((v) => v.versiKe === b.versi - 1)
      const isi = await dekripsi(await bukaCfrag(alamat, 'S1b', b), await unduh(b.cid))
      const identik = await identikDenganAsli(isi, asli.cid)
      baris.push(hasil('S1b', identik, `berkas ${b.id} versi ${b.versi} dibuka sekarang dengan cfrag lamanya: "${tulisan(isi)}"`))
    }
    return baris.join('\n')
  })

  // S2: kunci AES dari bahan yang diterima Dokter selama berizin untuk versi lain berkas yang sama dicoba pada objek IPFS
  // versi baru. Cfrag lama yang belum dibuka (S1b) dibuka lebih dahulu untuk capsule versinya sendiri.
  const s2 = () => jalankan(async ({ signer, alamat, blok }) => {
    const { semua, sasaran } = await sasaranSesudah(blok)
    const baris = sasaran.length ? [] : [belumAda]
    for (const v of sasaran) {
      const resmi = await kontrakTulisV3(signer).ambilVersi(v.id, v.versiKe).then(() => 'diterima', (e) => pesanGalat(e))
      baris.push(`jalur resmi ambilVersi(${v.id}, ${v.versiKe}): ${resmi}`)
      const objek = await unduh(v.cid)
      const dicoba = []
      let terbuka = null
      for (const b of bahanBerkas(alamat, v.id, v.versiKe + 1)) {
        const kunciAes = b.kunciAes ? getBytes(b.kunciAes) : await bukaCfrag(alamat, 'S2', { ...b, ...(await bahanVersi(b.id, b.versi - 1)) })
        try {
          terbuka = { x: b.versi, isi: await dekripsi(kunciAes, objek) }
          break
        } catch (e) {
          dicoba.push(`versi ${b.versi} (${e.name})`)
        }
      }
      if (terbuka) {
        baris.push(hasil('S2', await identikDenganAsli(terbuka.isi, v.cid), `${sebut(v)} dibuka dengan kunci AES versi ${terbuka.x}: "${tulisan(terbuka.isi)}"`))
      } else {
        baris.push(hasil('S2', false, `${sebut(v)} gagal dibuka: Dokter tidak memegang bahan versi ${v.versiKe + 1}; ` +
          (dicoba.length ? `kunci AES dari bahan lamanya pada ${dicoba.join(', ')} tidak membuka objek IPFS versi ${v.versiKe + 1} (tag AES-GCM tidak cocok)`
                         : 'Dokter tidak memegang bahan versi lain berkas ini')))
      }
    }
    // Pembanding (K17, klarifikasi S2): bahan berkas BARU sesudah pencabutan hanya dapat diperoleh lewat proxy
    await statusProxy()
    for (const v of semua.filter((v) => v.versiKe === 0 && v.blok > blok)) {
      const r = await proxy('/transformasi', { idBerkas: Number(v.id), versiKe: 0, penerima: alamat }).then(
        () => 'proxy mentransformasi untuk Dokter, TERBUKA',
        (e) => { if (!(e instanceof GalatLayanan)) throw e; return `proxy menolak (${e.status} ${e.galat}), tertutup` })
      baris.push(`pembanding — berkas BARU ${v.id} (blok ${v.blok}): ${r}`)
    }
    return baris.join('\n')
  })

  // S2-sub: cfrag lama milik Dokter untuk berkas yang sama dipaksakan ke capsule versi baru yang terbaca publik.
  // Diharapkan ditolak klien-umbral (422 VerifikasiCfragGagal; Catatan Kriptografi bagian 7.4). Disertai pemeriksaan
  // jebakan pertama: capsule versi baru berbeda dari capsule versi lama yang cfrag-nya dipegang Dokter.
  const s2sub = () => jalankan(async ({ alamat, blok }) => {
    const { sasaran } = await sasaranSesudah(blok)
    const baris = sasaran.length ? [] : [belumAda]
    for (const v of sasaran) {
      const baru = await bahanVersi(v.id, v.versiKe)
      const lama = bahanBerkas(alamat, v.id, v.versiKe + 1).filter((b) => b.cfrag)
      if (!lama.length) {
        baris.push(`S2-sub: tidak dapat dievaluasi — Dokter tidak memegang cfrag lama berkas ${v.id}; simpan atau dekripsi versi lain berkas itu di panel Tenaga Medis sebelum pencabutan`)
        continue
      }
      const kembar = lama.filter((b) => sama(b.capsule, baru.capsule))
      baris.push(`capsule ${sebut(v)} ${kembar.length ? 'SAMA' : 'berbeda'} dengan capsule ${lama.map((b) => `versi ${b.versi}`).join(', ')} yang cfrag-nya dipegang Dokter`)
      const dicoba = []
      let terbuka = null
      for (const b of lama) {
        try {
          const kunciAes = await bukaCfrag(alamat, 'S2-sub', { ...baru, cfrag: b.cfrag })
          terbuka = { x: b.versi, isi: await dekripsi(kunciAes, await unduh(v.cid)) }
          break
        } catch (e) {
          // Hanya penolakan layanan dan kegagalan dekripsi yang dinilai sebagai serangan gagal; galat lain dihentikan
          if (!(e instanceof GalatLayanan) && e.name !== 'OperationError') throw e
          dicoba.push(`cfrag versi ${b.versi} pada capsule versi ${v.versiKe + 1}: ${e.message}`)
        }
      }
      baris.push(terbuka
        ? hasil('S2-sub', await identikDenganAsli(terbuka.isi, v.cid), `${sebut(v)} dibuka dengan cfrag versi ${terbuka.x}: "${tulisan(terbuka.isi)}"`)
        : hasil('S2-sub', false, `${sebut(v)} gagal dibuka: ${dicoba.join('; ')}`))
    }
    return baris.join('\n')
  })

  // S2-proxy: Dokter meminta proxy mentransformasi capsule versi baru untuk dirinya. Diharapkan ditolak proxy
  // (403 IzinTidakAktif), karena proxy memeriksa izinAktif di rantai sebelum transformasi (K6)
  const s2proxy = () => jalankan(async ({ alamat, blok }) => {
    const { sasaran } = await sasaranSesudah(blok)
    const baris = sasaran.length ? [] : [belumAda]
    await statusProxy()
    for (const v of sasaran) {
      try {
        wajibKunciSendiri(alamat, 'S2-proxy')
        const t = await proxy('/transformasi', { idBerkas: Number(v.id), versiKe: v.versiKe, penerima: alamat })
        const isi = await dekripsi(await bukaCfrag(alamat, 'S2-proxy', { ...(await bahanVersi(v.id, v.versiKe)), cfrag: t.cfrag }), await unduh(v.cid))
        baris.push(hasil('S2-proxy', await identikDenganAsli(isi, v.cid), `${sebut(v)} dibuka dengan cfrag baru dari proxy: "${tulisan(isi)}"`))
      } catch (e) {
        if (!(e instanceof GalatLayanan)) throw e
        baris.push(hasil('S2-proxy', false, `${sebut(v)} gagal dibuka: ${e.message}`))
      }
    }
    return baris.join('\n')
  })

  // Dijalankan setelah simpul Hardhat dinyalakan ulang, sebelum bahan baru dikumpulkan; hanya bahan Varian 3
  function hapus() {
    const b = hapusBahanV3(penyerang)
    tetapkan('hapus', `bahan Dokter Varian 3 dihapus: ${b.s1a.length} bahan S1a, ${b.s1b.length} bahan S1b`)
  }

  return (
    <div className="isi-panel">
      <p className="pengantar">Memerankan Dokter yang izinnya telah dicabut. Varian 3 (Proxy Re-Encryption): versi baru memakai kunci AES baru
        dan capsule baru; kfrag Dokter sudah dihapus proxy saat pencabutan.</p>
      <section className="bagian">
        <h3>Skenario</h3>
        <div className="daftar-skenario">
          <Tombol id="uji-s1a" asal="uji:s1a" onClick={s1a}><span className="kode">S1a</span>Berkas sudah didekripsi sebelum pencabutan</Tombol>
          <Tombol id="uji-s1b" asal="uji:s1b" onClick={s1b}><span className="kode">S1b</span>Bahan disimpan, dibuka sesudah pencabutan</Tombol>
          <Tombol id="uji-s2" asal="uji:s2" onClick={s2}><span className="kode">S2</span>Versi baru dari berkas lama</Tombol>
          <Tombol id="uji-s2sub" asal="uji:s2sub" onClick={s2sub}><span className="kode">S2-sub</span>Cfrag lama pada capsule baru</Tombol>
          <Tombol id="uji-s2proxy" asal="uji:s2proxy" onClick={s2proxy}><span className="kode">S2-proxy</span>Minta transformasi capsule baru ke proxy</Tombol>
        </div>
        <Status status={status} asal="uji" isi={(t) => <HasilPengujian teks={t} />} />
      </section>
      <section className="bagian bagian-rawat">
        <div className="bagian-baris">
          <div>
            <h3>Bahan tersimpan</h3>
            <p className="ket">Bahan Varian 3 saja. Dihapus sesudah simpul Hardhat dinyalakan ulang, sebelum bahan baru dikumpulkan (Setup langkah A6).</p>
          </div>
          <Tombol id="hapus-bahan" asal="hapus" onClick={hapus}>Hapus bahan Varian 3 tersimpan</Tombol>
        </div>
        <Status status={status} asal="hapus" />
      </section>
    </div>
  )
}
