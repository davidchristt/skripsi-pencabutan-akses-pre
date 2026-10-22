// Lapisan penanda tangan transaksi (K18 keputusan keempat): dua mode, keduanya menghasilkan Signer Ethers.js.
import { BrowserProvider } from 'ethers'
import { infoKontrak, penyedia } from './kontrak.js'

// Indeks akun bawaan simpul Hardhat per peran. Akun #0 dipakai skrip penerapan kontrak.
// Ketiga akun yang sama diimpor ke MetaMask, sehingga alamat dan kunci enkripsinya sama di kedua mode.
export const AKUN_SIMPUL = { pasien: 1, rumahSakit: 2, dokter: 3 }

/** Mode utama: akun yang sedang aktif di MetaMask. */
export async function penandaTanganMetaMask() {
  if (!window.ethereum) throw new Error('MetaMask tidak ditemukan di peramban ini')
  const bp = new BrowserProvider(window.ethereum)
  const { chainId } = await bp.getNetwork()
  if (Number(chainId) !== infoKontrak.chainId)
    throw new Error(`MetaMask berada di chainId ${chainId}, kontrak di chainId ${infoKontrak.chainId}`)
  return bp.getSigner()
}

/** Mode pengembangan: akun bawaan simpul per peran, hanya di Hardhat lokal. */
export async function penandaTanganPengembangan(peran) {
  const { chainId } = await penyedia.getNetwork()
  if (Number(chainId) !== 31337) throw new Error('Mode pengembangan hanya diizinkan di Hardhat lokal (chainId 31337)')
  return penyedia.getSigner(AKUN_SIMPUL[peran])
}