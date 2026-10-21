// Modul instrumentasi (K19): satu baris CSV per pengukuran, dua belas kolom.
// Berjalan sama di peramban dan di Node.js.

export const KOLOM = [
  "waktu", "varian", "kode_metrik", "nomor_pengulangan", "nilai", "satuan",
  "alamat_kontrak", "jaringan", "ukuran_berkas", "jumlah_penerima",
  "jumlah_berkas_pasien", "catatan",
];

// Satuan per kode, disalin dari K19 keputusan ketiga dan keempat
export const SATUAN = {
  M1: "status", M2: "gas", M3: "gas", M4: "ms", M5: "ms", M6: "ms",
  M7: "jumlah", M8: "status", M9: "gas",
  D1: "gas", D2: "gas", D3: "bita", D4: "operasi", D5: "operasi", D6: "ms", D7: "ms",
};

// K19 keputusan kedua: dua parameter pengulangan, nilai awal 30
export const ULANGAN = { ulangan_gas: 30, ulangan_latensi: 30 };
export const KODE_ULANGAN_GAS = ["M2", "M3", "D1", "D2"];
export const KODE_ULANGAN_LATENSI = ["M4", "M5", "M6", "D6", "D7"];

/** Pencatat untuk satu rangkaian pengukuran pada satu varian, satu kontrak, satu jaringan. */
export function buatPencatat({ varian, alamatKontrak, jaringan }) {
  const baris = [];
  return {
    catat({ kode, nomor, nilai, ukuranBerkas, jumlahPenerima, jumlahBerkasPasien, catatan = {} }) {
      if (!(kode in SATUAN)) throw new Error(`Kode metrik tidak dikenal: ${kode}`);
      // K19 kelima: M1 dan M8 bernilai keberhasilan serangan, bukan 1/0
      if ((kode === "M1" || kode === "M8") && nilai !== "berhasil" && nilai !== "gagal")
        throw new Error(`${kode} harus bernilai "berhasil" atau "gagal"`);
      baris.push([
        new Date().toISOString(), varian, kode, nomor, String(nilai), SATUAN[kode],
        alamatKontrak, jaringan, ukuranBerkas, jumlahPenerima, jumlahBerkasPasien, keCatatan(catatan),
    ]);
    },
    keCsv() {
      return [KOLOM, ...baris].map((b) => b.map(selCsv).join(",")).join("\n") + "\n";
    },
  };
}

// K19 kelima: catatan berupa pasangan kunci=nilai dipisah titik koma, misalnya skenario=S2
function keCatatan(catatan) {
  return Object.entries(catatan).map(([k, v]) => {
    if (/[;=]/.test(`${k}${v}`)) throw new Error(`Catatan tidak boleh memuat ";" atau "=": ${k}`);
    return `${k}=${v}`;
  }).join(";");
}

// Sel yang memuat koma, tanda kutip, atau baris baru dibungkus tanda kutip (RFC 4180)
function selCsv(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}


/** Gas terpakai dari transaction receipt. Menerima transaksi Ethers v6 (atau janjinya). */
export async function ukurGas(transaksi) {
  const tx = await transaksi;
  const receipt = await tx.wait();
  return { gas: receipt.gasUsed, receipt };
}

/** Durasi sebuah proses asinkron dalam milidetik, dengan jam monoton performance.now(). */
export async function ukurDurasi(proses) {
  const mulai = performance.now();
  const hasil = await proses();
  return { ms: performance.now() - mulai, hasil };
}