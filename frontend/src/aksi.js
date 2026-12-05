// Keadaan aksi antarmuka (penyempurnaan tampilan Sistem A, K43 keputusan ketiga). Hanya mengatur tampilan: satu aksi
// berjalan dalam satu waktu; selama itu tombol aksi, pemilih varian, pemilih mode, dan navigasi terkunci; setiap aksi
// berakhir dengan keadaan selesai atau galat. Isi aksi (rekam*.js dan fungsi di panel) tidak diubah.
import { createContext, useContext, useMemo, useRef, useState } from 'react'
import { pesanGalat } from './rekam.js'

export const AksiCtx = createContext(null)

/** Penahan aksi untuk seluruh antarmuka; dibuat sekali di App dan dibagikan lewat AksiCtx. */
export function useKunciAksi(mode) {
  const kunci = useRef(false) // penjaga sinkron: klik kedua sebelum tombol sempat terkunci diabaikan
  const asalKlik = useRef(null) // tombol yang terakhir diklik, untuk menaruh status di bagian tombol itu
  const [berjalan, setBerjalan] = useState(null) // asal aksi yang sedang berjalan; null bila tidak ada
  return useMemo(() => ({
    berjalan,
    mode,
    terkunci: () => kunci.current,
    tandai: (asal) => {
      if (!kunci.current) asalKlik.current = asal
    },
    mulai: () => {
      if (kunci.current) return null
      kunci.current = true
      const asal = asalKlik.current ?? 'aksi'
      setBerjalan(asal)
      return asal
    },
    lepas: () => {
      kunci.current = false
      asalKlik.current = null
      setBerjalan(null)
    },
  }), [berjalan, mode])
}

/** Keadaan aksi sebuah panel: memuat, selesai, atau galat, beserta asal tombolnya. */
export function useAksi(penahan) {
  const ctx = useContext(AksiCtx) ?? penahan
  const [status, setStatus] = useState(null)

  async function lakukan(fn) {
    const asal = ctx.mulai()
    if (asal === null) return
    setStatus({ asal, keadaan: 'memuat', pesan: '' })
    try {
      setStatus({ asal, keadaan: 'selesai', pesan: await fn() })
    } catch (e) {
      setStatus({ asal, keadaan: 'galat', pesan: uraiGalat(e) })
    } finally {
      ctx.lepas()
    }
  }

  const tetapkan = (asal, pesan, keadaan = 'selesai') => setStatus({ asal, keadaan, pesan })
  const kosongkan = () => setStatus(null)
  return { status, lakukan, tetapkan, kosongkan }
}

// Teks pertama yang cocok dengan pola di dalam objek galat RPC (MetaMask membungkus pesan simpul beberapa lapis)
function cariTeks(obj, pola, dalam = 0) {
  if (obj == null || dalam > 6) return null
  if (typeof obj === 'string') return pola.test(obj) ? obj : null
  if (typeof obj !== 'object') return null
  for (const v of Object.values(obj)) {
    const t = cariTeks(v, pola, dalam + 1)
    if (t) return t
  }
  return null
}

/**
 * Pesan galat yang terbaca. Galat nonce MetaMask yang oleh Ethers hanya disebut "could not coalesce error" (Laporan
 * Tahap 5 bagian 6.3) diberi alasan dan langkah pemulihannya; penolakan di MetaMask disebut jelas; selain itu
 * pesanGalat apa adanya, termasuk nama custom error kontrak (misalnya AksesDitolak).
 */
export function uraiGalat(e) {
  if (e?.code === 'ACTION_REJECTED') return 'transaksi dibatalkan di MetaMask; tidak ada transaksi yang dikirim'
  const rpc = e?.error ?? e?.info?.error
  const nonce = e?.code === 'NONCE_EXPIRED' ? (e.shortMessage ?? 'nonce has already been used') : cariTeks(rpc, /nonce/i)
  if (nonce)
    return `nonce akun di MetaMask tidak cocok dengan simpul Hardhat lokal (${nonce.trim().replace(/\.$/, '')}). Hapus data aktivitas dan nonce ` +
      'akun ini di MetaMask: Settings, Developer tools, Delete activity and nonce data (Setup langkah A5), lalu ulangi tindakan'
  if (e?.shortMessage === 'could not coalesce error') {
    const dalam = rpc?.data?.message ?? rpc?.data?.data?.message ?? rpc?.message
    if (dalam) return `galat dari MetaMask: ${dalam}`
  }
  return pesanGalat(e)
}
