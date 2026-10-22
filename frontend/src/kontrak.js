// Sambungan ke kontrak VarianStatis di simpul Hardhat lokal (K18 ketiga).
// Alamat dan ABI ditulis skrip blockchain/scripts/terapkanVarianStatis.js.
import { Contract, JsonRpcProvider } from 'ethers'
import data from './kontrak/VarianStatis.json'

export const infoKontrak = { varian: data.varian, alamat: data.alamat, jaringan: data.jaringan, chainId: data.chainId }
export const penyedia = new JsonRpcProvider('http://127.0.0.1:8545')
export const kontrakBaca = new Contract(data.alamat, data.abi, penyedia) // hanya membaca

/** Kontrak yang sama, dengan penanda tangan transaksi (cara memperolehnya menunggu keputusan chat utama). */
export const kontrakTulis = (penandaTangan) => kontrakBaca.connect(penandaTangan)