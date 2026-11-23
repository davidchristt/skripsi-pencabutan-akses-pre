// Operasi rekam medis Varian 3 (Proxy Re-Encryption; K1, K2, K9, K35, K36) di sisi klien, dipakai panel Varian 3.
// Bedanya dengan Varian 1 dan 2: bahan kunci di kontrak hanya untuk pasien (capsule 98 + ciphertext kunci 72 = 170
// bita per versi, K9); penerima memperoleh kunci AES lewat proxy (kfrag → cfrag) dan klien-umbral. Enkripsi berkas
// AES-256-GCM tetap di peramban (K1, K21). Kunci privat Umbral tidak pernah keluar dari klien-umbral (K35), dan setiap
// panggilan klien-umbral memakai kunci milik akun panel itu sendiri. Logika sama dengan blockchain/skenario/varian3.js.
import { concat, getBytes, hexlify } from 'ethers'
import { kontrakBacaV3 as k, kontrakTulisV3 } from './kontrakV3.js'
import { klien, proxy, statusProxy } from './layananV3.js'
import { namaDariAlamat } from './peran.js'
import { buatKunci, enkripsi, dekripsi } from '../../shared/enkripsi.js'
import { hashBerkas, periksaIntegritas } from '../../shared/integritas.js'
import { unggah, unduh } from '../../shared/ipfs.js'
import { catatAsli } from './catatanAsli.js'

const PANJANG_BAHAN = 170 // capsule 98 + ciphertext kunci 72 (K9)
const PANJANG_CAPSULE = 98
export const bita = (heks) => getBytes(heks).length
export const sama = (a, b) => String(a).toLowerCase() === String(b).toLowerCase()

/**
 * Tombol "Daftarkan kunci enkripsi saya": POST /kunci (kunci dibuat bila belum ada), lalu kunci publik dan kunci
 * verifikasi didaftarkan pemiliknya di kontrak bila belum sama (K35; K36 pertama). Sama dengan skrip skenario.
 */
export async function daftarkanKunciUmbral(signer, alamat) {
  const r = await klien('/kunci', { pemilik: alamat })
  const tulis = kontrakTulisV3(signer)
  const daftar = []
  if (!sama(await k.kunciPublik(alamat), r.kunciPublik)) {
    await (await tulis.daftarkanKunciPublik(r.kunciPublik)).wait()
    daftar.push('kunci publik')
  }
  if (!sama(await k.kunciVerifikasi(alamat), r.kunciVerifikasi)) {
    await (await tulis.daftarkanKunciVerifikasi(r.kunciVerifikasi)).wait()
    daftar.push('kunci verifikasi')
  }
  return { ...r, daftar }
}

/**
 * Pemeriksaan sebelum setiap tindakan panel, padanan pemeriksaan kunci ECIES Varian 1 dan 2: klien-umbral memegang
 * kunci akun ini, dan kunci publik serta kunci verifikasinya sama dengan yang terdaftar di kontrak. Tidak membuat kunci.
 */
export async function periksaKunciUmbral(alamat) {
  const st = await klien('/status')
  if (!st.pemilikKunci.some((a) => sama(a, alamat)))
    throw new Error('klien-umbral belum memegang kunci Umbral akun ini; klik Daftarkan kunci enkripsi saya')
  const r = await klien('/kunci', { pemilik: alamat }) // kunci sudah ada, sehingga hanya dimuat
  if (!sama(await k.kunciPublik(alamat), r.kunciPublik) || !sama(await k.kunciVerifikasi(alamat), r.kunciVerifikasi))
    throw new Error('kunci Umbral di klien-umbral tidak sama dengan yang terdaftar di kontrak; klik Daftarkan kunci enkripsi saya')
  return { pemilik: alamat, kunciPublik: r.kunciPublik, kunciVerifikasi: r.kunciVerifikasi }
}

/** Bahan kunci satu versi (getter bahanKunci, tanpa pencarian event, K33) beserta kunci publik dan verifikasi pasien. */
export async function bahanVersi(id, versiKe) {
  const [pasien, bahan] = await k.bahanKunci(id, versiKe)
  const b = getBytes(bahan)
  if (b.length !== PANJANG_BAHAN) throw new Error(`bahan kunci berkas ${id} versi ${Number(versiKe) + 1} ${b.length} bita, bukan ${PANJANG_BAHAN}`)
  return {
    pasien,
    capsule: hexlify(b.slice(0, PANJANG_CAPSULE)),
    ciphertextKunci: hexlify(b.slice(PANJANG_CAPSULE)),
    kunciPublikPasien: await k.kunciPublik(pasien),
    kunciVerifikasiPasien: await k.kunciVerifikasi(pasien),
  }
}

/** Versi baru: kunci AES baru (K2), IV baru (K21), kunci AES dibungkus untuk kunci publik pasien di klien-umbral. */
async function siapkanIsiVersi(pasien, isi) {
  const kunciAes = buatKunci()
  const objek = await enkripsi(kunciAes, isi)
  const cid = await unggah(objek)
  const kp = await k.kunciPublik(pasien)
  if (kp === '0x') throw new Error(`${namaDariAlamat(pasien)} belum mendaftarkan kunci publik`)
  const r = await klien('/enkripsi', { kunciPublikPasien: kp, kunciAes: hexlify(kunciAes) })
  const bahan = concat([r.capsule, r.ciphertextKunci])
  if (bita(bahan) !== PANJANG_BAHAN) throw new Error(`bahan kunci ${bita(bahan)} bita, bukan ${PANJANG_BAHAN}`)
  // K37: SHA-256 atas objek terenkripsi (IV, ciphertext, tag), bukan isi asli
  return { cid, hash: await hashBerkas(objek), bahan }
}

/** Berkas baru: bahan kunci untuk pasien saja; penulis tidak membaca daftar penerima (K7 keunggulan pertama). */
export async function daftarkanBerkasBaru(signer, pasien, isi) {
  const v = await siapkanIsiVersi(pasien, isi)
  const rc = await (await kontrakTulisV3(signer).daftarBerkas(pasien, v.cid, v.hash, v.bahan)).wait()
  await catatAsli(v.cid, isi) // pembanding S1–S2 Panel Pengujian (K37, pilihan N)
  const id = rc.logs.map((l) => k.interface.parseLog(l)).find((e) => e?.name === 'BerkasDidaftarkan').args.idBerkas
  return { id, cid: v.cid }
}

/** Versi baru dengan kunci AES baru dan capsule baru untuk pasien (K2; jebakan pertama). */
export async function tambahVersiBaru(signer, id, isi) {
  const v = await siapkanIsiVersi(await k.pasienBerkas(id), isi)
  await (await kontrakTulisV3(signer).tambahVersi(id, v.cid, v.hash, v.bahan)).wait()
  await catatAsli(v.cid, isi) // pembanding S1–S2 Panel Pengujian (K37, pilihan N)
  return { cid: v.cid }
}

/** Pasien membuka bahan kunci miliknya sendiri dengan kuncinya di klien-umbral. */
export async function bukaMilikPasien(alamat, id, versiKe) {
  const b = await bahanVersi(id, versiKe)
  if (!sama(b.pasien, alamat)) throw new Error(`berkas ${id} bukan milik ${namaDariAlamat(alamat)}`)
  const r = await klien('/buka', { pemilik: alamat, capsule: b.capsule, ciphertextKunci: b.ciphertextKunci })
  return getBytes(r.kunciAes)
}

/** Jalur penerima berizin (K6, K13): proxy mentransformasi capsule (kfrag → cfrag), penerima membuka dengan kuncinya sendiri. */
export async function bukaLewatProxy(alamat, id, versiKe) {
  await statusProxy()
  const b = await bahanVersi(id, versiKe)
  const t = await proxy('/transformasi', { idBerkas: Number(id), versiKe: Number(versiKe), penerima: alamat })
  const r = await klien('/buka-transformasi', { pemilik: alamat, kunciPublikPasien: b.kunciPublikPasien,
    kunciVerifikasiPasien: b.kunciVerifikasiPasien, capsule: b.capsule, ciphertextKunci: b.ciphertextKunci, cfrag: t.cfrag })
  return { kunciAes: getBytes(r.kunciAes), cfrag: t.cfrag, capsule: b.capsule, rpc: t.rpc,
    durasi: `proxy ${t.durasiMs} ms; klien-umbral ${r.durasiMs} ms` }
}

/**
 * Izin per pasien tanpa bahan kunci di rantai (K17 kelima, K36 ketiga): transaksi berikanIzin; sesudah terkonfirmasi,
 * kfrag dibuat klien-umbral dengan kunci pasien dan diteruskan ke proxy, yang memverifikasi tanda tangannya dengan
 * kunci verifikasi pasien dari kontrak (paket usulan Varian 3 bagian 1). Panel Pasien tidak membuka bahan atas nama
 * penerima; pembukaan oleh penerima terlihat di panel penerima, sama dengan Varian 2.
 */
export async function beriIzinV3(signer, pasien, penerima, hakTulis) {
  const kp = await k.kunciPublik(penerima)
  if (kp === '0x') throw new Error(`${namaDariAlamat(penerima)} belum mendaftarkan kunci publik`)
  const sebelum = (await statusProxy()).jumlahKfrag
  await (await kontrakTulisV3(signer).berikanIzin(penerima, hakTulis)).wait()
  const kf = await klien('/kfrag', { pemilik: pasien, kunciPublikPenerima: kp })
  const s = await proxy('/kfrag', { pasien, penerima, kfrag: kf.kfrag })
  if (!s.disimpan) throw new Error('proxy tidak menyimpan kfrag')
  const sesudah = (await proxy('/status')).jumlahKfrag
  const ids = [...(await k.daftarBerkasPasien(pasien))]
  let versi = 0
  for (const id of ids) versi += Number(await k.jumlahVersi(id))
  return { berkas: ids.length, versi, bitaKfrag: bita(kf.kfrag), sidik: s.sidik, verifikasiMs: s.durasiVerifikasiMs, sebelum, sesudah }
}

/**
 * Pencabutan: transaksi cabutIzin (di rantai: penanda saja), lalu POST /pencabutan agar proxy memeriksa ulang izin di
 * rantai dan menghapus kfrag tanpa menunggu pemantau event; proxy tidak memercayai pemanggil (paket usulan bagian 3.4).
 * Transaksi tetap dikirim walaupun proxy tidak dapat dihubungi, karena pencabutan berlaku sejak transaksi dikonfirmasi
 * (K6 asumsi nomor 5); proxy menghapus kfrag itu lewat pemantau atau rekonsiliasi saat menyala, dan setiap
 * transformasi tetap memeriksa izin di rantai (K36 keempat dan ketujuh).
 */
export async function cabutIzinV3(signer, pasien, penerima) {
  let sebelum = null
  let galatProxy = null
  try {
    sebelum = (await statusProxy()).jumlahKfrag
  } catch (e) {
    galatProxy = e.message
  }
  const rc = await (await kontrakTulisV3(signer).cabutIzin(penerima)).wait()
  if (galatProxy) return { blok: rc.blockNumber, galatProxy }
  const r = await proxy('/pencabutan', { pasien, penerima })
  const sesudah = (await proxy('/status')).jumlahKfrag
  return { blok: rc.blockNumber, dihapus: r.dihapus, izinAktif: r.izinAktif, sebelum, sesudah }
}

/** Ambil satu versi lewat ambilVersi (pemeriksaan izin Romel), unduh, periksa hash objek (K37), lalu dekripsi. */
export async function bacaVersi(signer, id, versiKe, kunciAes) {
  const v = await kontrakTulisV3(signer).ambilVersi(id, versiKe)
  const objek = await unduh(v.cid)
  // K37: hash diperiksa atas objek yang diunduh SEBELUM dekripsi; bila tidak cocok, objek tidak didekripsi
  if (!(await periksaIntegritas(objek, v.hashBerkas)))
    throw new Error(`hash objek berkas ${id} versi ${Number(versiKe) + 1} tidak cocok dengan nilai di kontrak; tidak didekripsi`)
  return { cid: v.cid, isi: await dekripsi(kunciAes, objek), utuh: true }
}

// Bahan S1a dan S1b Varian 3 di peramban penerima (K4), terpisah dari bahan Varian 1 dan 2, karena nomor berkas
// ketiga kontrak berulang. Bahan Varian 3 adalah cfrag dan kunci AES yang diterima lewat proxy, karena tidak ada di rantai.
const namaBahan = (alamat) => `bahanPenerima:v3:${alamat.toLowerCase()}`

export function ambilBahanV3(alamat) {
  try {
    return JSON.parse(localStorage.getItem(namaBahan(alamat))) ?? { s1a: [], s1b: [] }
  } catch {
    return { s1a: [], s1b: [] }
  }
}

export function simpanBahanV3(alamat, jenis, butir) {
  const b = ambilBahanV3(alamat)
  b[jenis] = [...b[jenis].filter((x) => !(x.id === butir.id && x.versi === butir.versi)), { ...butir, waktu: new Date().toISOString() }]
  localStorage.setItem(namaBahan(alamat), JSON.stringify(b))
  return b
}

export function hapusBahanV3(alamat) {
  const b = ambilBahanV3(alamat)
  localStorage.removeItem(namaBahan(alamat))
  return b
}
