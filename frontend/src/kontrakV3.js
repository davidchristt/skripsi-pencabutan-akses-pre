// Sambungan ke kontrak VarianPRE (Varian 3) di simpul Hardhat lokal (K18 ketiga, K34 kelima, K36).
// Alamat dan ABI ditulis skrip blockchain/scripts/terapkanVarianPRE.js (A3c, pilihan R). Bila kontrak Varian 3 belum
// dipasang, berkasnya tidak ada dan Varian 3 tidak dapat dipilih; Varian 1 dan 2 tetap berjalan seperti sebelumnya.
import { Contract } from 'ethers'
import { penyedia } from './kontrak.js'

const berkas = import.meta.glob('./kontrak/VarianPRE.json', { eager: true })
const data = berkas['./kontrak/VarianPRE.json']?.default ?? null

export const adaV3 = data !== null
export const infoKontrakV3 = data && { varian: data.varian, alamat: data.alamat, jaringan: data.jaringan, chainId: data.chainId }
export const kontrakBacaV3 = data && new Contract(data.alamat, data.abi, penyedia) // hanya membaca
export const kontrakTulisV3 = (penandaTangan) => kontrakBacaV3.connect(penandaTangan)
