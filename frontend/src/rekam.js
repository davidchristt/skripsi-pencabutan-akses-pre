// Operasi rekam medis Varian 1 di sisi klien, dipakai semua panel.
import { getBytes } from 'ethers'
import { kontrakBaca, kontrakTulis } from './kontrak.js'
import { buatKunci, enkripsi, dekripsi } from '../../shared/enkripsi.js'
import { hashBerkas, periksaIntegritas } from '../../shared/integritas.js'
import { unggah, unduh } from '../../shared/ipfs.js'
import { bungkus, buka } from '../../shared/ecies.js'
import { catatAsli } from './catatanAsli.js'

/** Penerima berizin aktif seorang pasien, dari event IzinDiberikan lalu disaring izinAktif. */
export async function penerimaAktif(pasien) {
  const log = await kontrakBaca.queryFilter(kontrakBaca.filters.IzinDiberikan(pasien))
  const unik = [...new Set(log.map((l) => l.args.penerima))]
  const aktif = []
  for (const p of unik) if (await kontrakBaca.izinAktif(pasien, p)) aktif.push(p)
  return aktif
}

async function bungkusUntuk(alamat, kunciAes) {
  const pk = await kontrakBaca.kunciPublik(alamat)
  if (pk === '0x') throw new Error(`${alamat} belum mendaftarkan kunci publik`)
  return bungkus(pk, kunciAes)
}

/** Berkas baru: kunci AES baru, dibungkus untuk pasien dan setiap penerima aktif (K9, K17 kelima). */
export async function daftarkanBerkasBaru(signer, pasien, isi) {
  const kunciAes = buatKunci()
  const objek = await enkripsi(kunciAes, isi)
  const cid = await unggah(objek)
  const penerima = await penerimaAktif(pasien)
  const bp = await bungkusUntuk(pasien, kunciAes)
  const bPenerima = await Promise.all(penerima.map((p) => bungkusUntuk(p, kunciAes)))
  // K37: SHA-256 atas objek terenkripsi (IV, ciphertext, tag), bukan isi asli
  const tx = await kontrakTulis(signer).daftarBerkas(pasien, cid, await hashBerkas(objek), bp, penerima, bPenerima)
  const rc = await tx.wait()
  await catatAsli(cid, isi) // pembanding S1–S2 Panel Pengujian (K37, pilihan N1)
  const id = rc.logs.map((l) => kontrakBaca.interface.parseLog(l)).find((e) => e?.name === 'BerkasDidaftarkan').args.idBerkas
  return { id, cid, penerima }
}

/** Kunci AES sebuah berkas, dibuka dari bungkusan milik alamat itu di kontrak. */
export async function bukaKunciBerkas(id, alamat, kunciPrivat) {
  const b = await kontrakBaca.bungkusan(id, alamat)
  if (b === '0x') throw new Error(`Tidak ada bungkusan berkas ${id} untuk ${alamat}`)
  return buka(kunciPrivat, getBytes(b))
}

/** Versi baru berkas lama dengan kunci lama (K2). Penulis memperoleh kunci dari bungkusannya sendiri (K17 kedua). */
export async function tambahVersiBerkas(signer, id, kunciAes, isi) {
  const objek = await enkripsi(kunciAes, isi)
  const cid = await unggah(objek)
  // K37: SHA-256 atas objek terenkripsi (IV, ciphertext, tag), bukan isi asli
  await (await kontrakTulis(signer).tambahVersi(id, cid, await hashBerkas(objek))).wait()
  await catatAsli(cid, isi) // pembanding S1–S2 Panel Pengujian (K37, pilihan N1)
  return cid
}

/** Ambil satu versi lewat ambilVersi (pemeriksaan izin Romel), unduh, periksa hash objek (K37), lalu dekripsi. */
export async function bacaVersi(signer, id, versi, kunciAes) {
  const v = await kontrakTulis(signer).ambilVersi(id, versi)
  const objek = await unduh(v.cid)
  // K37: hash diperiksa atas objek yang diunduh SEBELUM dekripsi; bila tidak cocok, objek tidak didekripsi
  if (!(await periksaIntegritas(objek, v.hashBerkas)))
    throw new Error(`hash objek berkas ${id} versi ${Number(versi) + 1} tidak cocok dengan nilai di kontrak; tidak didekripsi`)
  return { cid: v.cid, isi: await dekripsi(kunciAes, objek), utuh: true }
}

/** Pesan galat yang terbaca: nama custom error kontrak bila ada (mis. AksesDitolak), selain itu pesan Ethers. */
export const pesanGalat = (e) => (e.revert?.name ? `ditolak kontrak: ${e.revert.name}` : e.shortMessage ?? e.message)