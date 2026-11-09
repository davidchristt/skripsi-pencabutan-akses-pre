// Sambungan ke kontrak VarianRotasiKunci (Varian 2) di simpul Hardhat lokal (K18 ketiga, K34 kelima).
// Alamat dan ABI ditulis skrip blockchain/scripts/terapkanVarianRotasiKunci.js. Bila kontrak Varian 2 belum
// dipasang, berkasnya tidak ada dan Varian 2 tidak dapat dipilih; Varian 1 tetap berjalan seperti sebelumnya.
import { Contract } from 'ethers'
import { penyedia } from './kontrak.js'

const berkas = import.meta.glob('./kontrak/VarianRotasiKunci.json', { eager: true })
const data = berkas['./kontrak/VarianRotasiKunci.json']?.default ?? null

export const adaV2 = data !== null
export const infoKontrakV2 = data && { varian: data.varian, alamat: data.alamat, jaringan: data.jaringan, chainId: data.chainId }
export const kontrakBacaV2 = data && new Contract(data.alamat, data.abi, penyedia) // hanya membaca
export const kontrakTulisV2 = (penandaTangan) => kontrakBacaV2.connect(penandaTangan)
