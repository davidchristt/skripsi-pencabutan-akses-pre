// Isi contoh rekam medis untuk panel unggah (K30): berkas FHIR R4 JSON bersama di testdata/skenario/, dibaca apa adanya
// saat antarmuka dimuat. Isinya tidak disalin ke kode dan berkasnya tidak diubah; isi tetap dapat disunting di kotak
// teks sebelum diunggah. Sistem memperlakukan isi sebagai bita, tanpa penguraian FHIR (K30).
const berkas = import.meta.glob('../../testdata/skenario/*.json', { eager: true, query: '?raw', import: 'default' })

export const ISI_CONTOH = Object.entries(berkas)
  .map(([jalur, isi]) => ({ nama: jalur.split('/').pop(), isi }))
  .sort((a, b) => a.nama.localeCompare(b.nama))

/** Isi satu berkas contoh menurut namanya; teks kosong bila berkas itu tidak ada. */
export const isiContoh = (nama) => ISI_CONTOH.find((b) => b.nama === nama)?.isi ?? ''
