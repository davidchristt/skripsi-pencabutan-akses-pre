// Alamat akun uji Hardhat per peran (K18 keputusan keempat). Sama di mode MetaMask dan mode pengembangan.
export const ALAMAT_PERAN = {
  pasien: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8', // akun #1
  rumahSakit: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC', // akun #2
  dokter: '0x90F79bf6EB2c4f870365E785982E1f101E93b906', // akun #3
}
export const NAMA_PERAN = { pasien: 'Pasien', rumahSakit: 'Rumah Sakit', dokter: 'Dokter' }
export const namaDariAlamat = (a) =>
  NAMA_PERAN[Object.keys(ALAMAT_PERAN).find((k) => ALAMAT_PERAN[k].toLowerCase() === a.toLowerCase())] ?? a