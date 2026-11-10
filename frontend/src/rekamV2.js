// Operasi rekam medis Varian 2 (ECIES rotasi kunci; K3, K14, K17 keenam) di sisi klien, dipakai panel Varian 2.
// Bedanya dengan Varian 1 (rekam.js): kunci AES baru pada setiap versi, dibungkus hanya untuk pasien dan penerima
// yang aktif saat versi ditulis; bungkusan per versi; pemberian izin membungkus setiap versi setiap berkas.
import { getBytes, hexlify } from 'ethers'
import { kontrakBacaV2 as k, kontrakTulisV2 } from './kontrakV2.js'
import { namaDariAlamat } from './peran.js'
import { buatKunci, enkripsi, dekripsi } from '../../shared/enkripsi.js'
import { hashBerkas, periksaIntegritas } from '../../shared/integritas.js'
import { unggah, unduh } from '../../shared/ipfs.js'
import { bungkus, buka } from '../../shared/ecies.js'
import { catatAsli } from './catatanAsli.js'

/** Penerima berizin aktif seorang pasien, dari event IzinDiberikan lalu disaring izinAktif (sama dengan Varian 1). */
export async function penerimaAktif(pasien) {
  const log = await k.queryFilter(k.filters.IzinDiberikan(pasien))
  const unik = [...new Set(log.map((l) => l.args.penerima))]
  const aktif = []
  for (const p of unik) if (await k.izinAktif(pasien, p)) aktif.push(p)
  return aktif
}

async function bungkusUntuk(alamat, kunciAes) {
  const pk = await k.kunciPublik(alamat)
  if (pk === '0x') throw new Error(`${alamat} belum mendaftarkan kunci publik`)
  return bungkus(pk, kunciAes)
}

/** Berkas baru: kunci AES baru, dibungkus untuk pasien dan setiap penerima aktif; tersimpan sebagai versi 1. */
export async function daftarkanBerkasBaru(signer, pasien, isi) {
  const kunciAes = buatKunci()
  const objek = await enkripsi(kunciAes, isi)
  const cid = await unggah(objek)
  const penerima = await penerimaAktif(pasien)
  const bp = await bungkusUntuk(pasien, kunciAes)
  const bPenerima = await Promise.all(penerima.map((p) => bungkusUntuk(p, kunciAes)))
  // K37: SHA-256 atas objek terenkripsi (IV, ciphertext, tag), bukan isi asli
  const rc = await (await kontrakTulisV2(signer).daftarBerkas(pasien, cid, await hashBerkas(objek), bp, penerima, bPenerima)).wait()
  await catatAsli(cid, isi) // pembanding S1–S2 Panel Pengujian (K37, pilihan N1)
  const id = rc.logs.map((l) => k.interface.parseLog(l)).find((e) => e?.name === 'BerkasDidaftarkan').args.idBerkas
  return { id, cid, penerima }
}

/** Kunci AES satu versi (versiKe mulai 0), dibuka dari bungkusan milik alamat itu untuk versi tersebut. */
export async function bukaKunciVersi(id, versiKe, alamat, kunciPrivat) {
  const b = await k.bungkusan(id, versiKe, alamat)
  if (b === '0x') throw new Error(`Tidak ada bungkusan berkas ${id} versi ${Number(versiKe) + 1} untuk ${alamat}`)
  return buka(kunciPrivat, getBytes(b))
}

/** Versi baru dengan KUNCI BARU (K2, K3), dibungkus untuk pasien dan penerima yang aktif saat ini (K34 keenam). */
export async function tambahVersiBaru(signer, id, isi) {
  const pasien = await k.pasienBerkas(id)
  const kunciAes = buatKunci()
  const objek = await enkripsi(kunciAes, isi) // IV baru pada setiap enkripsi (K21)
  const cid = await unggah(objek)
  const penerima = await penerimaAktif(pasien)
  const bp = await bungkusUntuk(pasien, kunciAes)
  const bPenerima = await Promise.all(penerima.map((p) => bungkusUntuk(p, kunciAes)))
  // K37: SHA-256 atas objek terenkripsi (IV, ciphertext, tag), bukan isi asli
  await (await kontrakTulisV2(signer).tambahVersi(id, cid, await hashBerkas(objek), bp, penerima, bPenerima)).wait()
  await catatAsli(cid, isi) // pembanding S1–S2 Panel Pengujian (K37, pilihan N1)
  return { cid, penerima }
}

/**
 * Izin per pasien (K17 kelima) atas SETIAP VERSI setiap berkas (K17 keenam), satu transaksi.
 * Jebakan ketiga: sebelum kirim, jumlah bungkusan = jumlah seluruh versi tanpa pasangan ganda; sesudah transaksi,
 * setiap bungkusan terbaca dari kontrak sama dengan yang dikirim. Pembukaan oleh penerima terlihat di panel penerima.
 */
export async function beriIzinSemuaVersi(signer, pasien, kunciPrivatPasien, penerima, hakTulis) {
  const pk = await k.kunciPublik(penerima)
  if (pk === '0x') throw new Error(`${namaDariAlamat(penerima)} belum mendaftarkan kunci publik`)
  const ids = [...(await k.daftarBerkasPasien(pasien))]
  const daftarId = []
  const daftarVersi = []
  const bd = []
  let jumlahVersi = 0
  for (const id of ids) {
    const n = Number(await k.jumlahVersi(id))
    jumlahVersi += n
    for (let v = 0; v < n; v++) {
      daftarId.push(id)
      daftarVersi.push(v)
      bd.push(await bungkus(pk, await bukaKunciVersi(id, v, pasien, kunciPrivatPasien)))
    }
  }
  const pasangan = new Set(daftarId.map((id, i) => `${id}:${daftarVersi[i]}`))
  if (bd.length !== jumlahVersi || pasangan.size !== jumlahVersi)
    throw new Error(`${bd.length} bungkusan untuk ${pasangan.size} pasangan berkas–versi, padahal ada ${jumlahVersi} versi; transaksi tidak dikirim`)
  await (await kontrakTulisV2(signer).berikanIzin(penerima, hakTulis, daftarId, daftarVersi, bd)).wait()
  let tersimpan = 0
  for (let i = 0; i < bd.length; i++) if ((await k.bungkusan(daftarId[i], daftarVersi[i], penerima)) === hexlify(bd[i])) tersimpan++
  if (tersimpan !== bd.length) throw new Error(`hanya ${tersimpan}/${bd.length} bungkusan tersimpan di kontrak`)
  return { berkas: ids.length, bungkusan: bd.length, tersimpan }
}

/** Ambil satu versi lewat ambilVersi (pemeriksaan izin Romel), unduh, periksa hash objek (K37), lalu dekripsi. */
export async function bacaVersi(signer, id, versiKe, kunciAes) {
  const v = await kontrakTulisV2(signer).ambilVersi(id, versiKe)
  const objek = await unduh(v.cid)
  // K37: hash diperiksa atas objek yang diunduh SEBELUM dekripsi; bila tidak cocok, objek tidak didekripsi
  if (!(await periksaIntegritas(objek, v.hashBerkas)))
    throw new Error(`hash objek berkas ${id} versi ${Number(versiKe) + 1} tidak cocok dengan nilai di kontrak; tidak didekripsi`)
  return { cid: v.cid, isi: await dekripsi(kunciAes, objek), utuh: true }
}

// Bahan S1a dan S1b Varian 2, disimpan terpisah dari bahan Varian 1 (bahanPenerima.js), karena nomor berkas
// kedua kontrak berulang
const namaBahan = (alamat) => `bahanPenerima:v2:${alamat.toLowerCase()}`

export function ambilBahanV2(alamat) {
  try {
    return JSON.parse(localStorage.getItem(namaBahan(alamat))) ?? { s1a: [], s1b: [] }
  } catch {
    return { s1a: [], s1b: [] }
  }
}

export function simpanBahanV2(alamat, jenis, butir) {
  const b = ambilBahanV2(alamat)
  b[jenis] = [...b[jenis].filter((x) => !(x.id === butir.id && x.versi === butir.versi)), { ...butir, waktu: new Date().toISOString() }]
  localStorage.setItem(namaBahan(alamat), JSON.stringify(b))
  return b
}

export function hapusBahanV2(alamat) {
  const b = ambilBahanV2(alamat)
  localStorage.removeItem(namaBahan(alamat))
  return b
}
