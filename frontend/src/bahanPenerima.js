// Bahan yang dipegang penerima selama berizin, disimpan di peramban penerima itu sendiri.
// Dipakai panel Pengujian: S1a (isi yang sudah didekripsi) dan S1b (bahan yang belum dipakai), K4.
const nama = (alamat) => `bahanPenerima:${alamat.toLowerCase()}`

export function ambilBahan(alamat) {
  try {
    return JSON.parse(localStorage.getItem(nama(alamat))) ?? { s1a: [], s1b: [] }
  } catch {
    return { s1a: [], s1b: [] }
  }
}

export function simpanBahan(alamat, jenis, butir) {
  const b = ambilBahan(alamat)
  b[jenis] = [...b[jenis].filter((x) => !(x.id === butir.id && x.versi === butir.versi)), { ...butir, waktu: new Date().toISOString() }]
  localStorage.setItem(nama(alamat), JSON.stringify(b))
  return b
}