# -*- coding: utf-8 -*-
r"""AN6 Tahap 7 (K41): analisis kualitatif - M7, matriks M1/M8 sebelum-sesudah, dan cakupan STRIDE.

Baca saja: laporan mentah perangkat audit di results/audit/varian1-3/ dan hasil skenario di
results/skenario/varian1-3/; keluaran hanya ke results/analisis/. Jalankan dari folder sistem:

    py -3.12 analisis\an6.py

Pustaka bawaan Python saja; berjalan pada Python 3.10 sampai 3.13. Keluaran tidak memuat waktu
jalan, sehingga sama bita demi bita pada setiap jalan.

Isi (Rancangan AN6; K41 T1 dan T8; K28 keputusan pertama, kedua, dan keempat; K29; K26; K34;
K38 keputusan kedua dan ketiga; Catatan Keputusan bagian 2; proposal Tabel 3.1, 3.2, 3.3 dan
hal. 62, 72, 74, 79):
1. M7 per varian: jumlah terkonfirmasi dan mentah per perangkat dan tingkat, dicocokkan dengan
   laporan mentah (JSON Slither, JSON Mythril, keluaran Echidna jalan 1) dan tabel penelaahan.
2. Cakupan Mythril (K29) dari meta.mythril_execution_info.coverage. Daftar cakupan memuat dua
   kode; kode yang muncul pertama adalah kode pembuatan (transaksi pembuatan dijalankan lebih
   dahulu), kode lainnya kode terpasang. Juga waktu tercapainya 95% cakupan instruksi akhir.
3. Echidna: I1-I5 jalan 1 (data M7) dan keterulangan jalan 2 (K29): hasil properti, panggilan,
   instruksi unik, korpus (nama dan SHA-256), laporan cakupan .txt dan .lcov (bita), dan .html
   (baris yang berbeda harus hanya baris jam pembuatan).
4. Matriks M1/M8 sebelum-sesudah. S1a, S1b, S2, S2-sub, S2-proxy: data resmi Sepolia, tiga jalan
   Hardhat lokal sebagai pembanding. S3, S4, S5: data resmi Hardhat lokal, tiga jalan harus
   identik di luar waktu dan nomor_pengulangan. S6: tidak berlaku, tanpa baris M8 (K26).
   Hasil CSV dicocokkan dengan baris bukti di log; ekspektasi dan kriteria ditulis tetap di
   skrip beserta sumbernya.
5. Matriks cakupan STRIDE (T8): enam baris Tabel 3.1 apa adanya ditambah dua baris Tampering
   revisi Tabel 3.1 (R34) untuk S3 dan S6, skenario atau perangkat yang mengujinya, dan hasil
   per varian. Pemetaannya disahkan K42 keputusan pertama.
6. Jejak rencana dan pelaksanaan (teks tetap dari proposal dan Catatan Keputusan).
Keluaran: an6_masukan.csv, an6_m7.csv, an6_mythril.csv, an6_echidna.csv, an6_keterulangan.csv,
an6_skenario.csv, an6_stride.csv, an6_pemeriksaan.csv, an6_tabel.md.
"""
import csv
import hashlib
import io
import json
import platform
import re
import sys
from fractions import Fraction
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import an1  # noqa: E402
import an2  # noqa: E402

D = an1.DIR_KELUAR
AUDIT = "results/audit"
SKEN = "results/skenario"
VARIAN = an1.VARIAN
KONTRAK = {"1": "VarianStatis", "2": "VarianRotasiKunci", "3": "VarianPRE"}
HARNESS = {"1": "UjiInvarianVarianStatis", "2": "UjiInvarianVarianRotasiKunci", "3": "UjiInvarianVarianPRE"}
PERAN_V = {"1": "sebelum", "2": "sesudah", "3": "sesudah"}

# ---------------------------------------------------------------- M7 (K19 kedelapan; K28 pertama)
PERANGKAT = ("slither", "mythril", "echidna")
NAMA_ALAT = {"slither": "Slither", "mythril": "Mythril", "echidna": "Echidna", "jumlah": "Jumlah"}
SKALA = ("tinggi", "sedang", "rendah", "informasional")
STATUS_M7 = ("mentah", "terkonfirmasi")
TINGKAT = {
    "slither": {"high": "tinggi", "medium": "sedang", "low": "rendah", "informational": "informasional",
                "optimization": "informasional"},
    "mythril": {"high": "tinggi", "medium": "sedang", "low": "rendah"},
    "echidna": {"properti_dilanggar": "tinggi"},
}
ASLI_SLITHER = {"High": "high", "Medium": "medium", "Low": "low", "Informational": "informational",
                "Optimization": "optimization"}
ASLI_MYTHRIL = {"High": "high", "Medium": "medium", "Low": "low"}
KOLOM_TELAAH = ["id", "perangkat", "detektor_atau_properti", "tingkat_asli", "skala", "lokasi",
                "status_penelaahan", "alasan"]

# ---------------------------------------------------------------- Echidna (K26; K29)
INVARIAN = ("I1", "I2", "I3", "I4", "I5")
URAIAN_I = {
    "I1": "Hanya pasien yang dapat memberi dan mencabut izin",
    "I2": "Peralihan izin diberi → dicabut → diberi kembali konsisten",
    "I3": "Hanya pasien atau pemegang hak tulis aktif yang dapat menulis berkas",
    "I4": "Riwayat versi tidak pernah berubah",
    "I5": "`ambilVersi` menolak pihak tanpa izin aktif",
}
K29_BATAS, K29_SEED, K29_WORKER = "100000", 1, (0, 1, 2, 3)
LABEL_ULANG = {"hasil": "Hasil I1\u2013I5", "panggilan": "Panggilan", "instruksi": "Instruksi unik",
               "korpus": "Korpus (nama dan SHA-256 berkas)", "txt": "Laporan cakupan `.txt`",
               "lcov": "Laporan cakupan `.lcov`", "html": "Laporan cakupan `.html`"}
SATUAN_ULANG = {"hasil": "properti lulus", "panggilan": "panggilan", "instruksi": "instruksi", "korpus": "berkas",
                "txt": "bita", "lcov": "bita", "html": "bita"}
POLA_PROP = re.compile(r"^echidna_(I[1-5])_\w+: (passing|failed.*)$")
POLA_RINGKAS = {"instruksi": re.compile(r"^Unique instructions: (\d+)$"),
                "codehash": re.compile(r"^Unique codehashes: (\d+)$"),
                "korpus": re.compile(r"^Corpus size: (\d+)$"),
                "seed": re.compile(r"^Seed: (\d+)$"),
                "panggilan": re.compile(r"^Total calls: (\d+)$")}
POLA_HARNESS = re.compile(r"^Analyzing contract: .*/contracts/uji/echidna/(\w+)\.sol:(\w+)$")
POLA_BATAS = re.compile(r"\[status\] tests: \d+/\d+, fuzzing: \d+/(\d+),")
POLA_WORKER = re.compile(r"\[Worker (\d+)\] Test limit reached")

# ---------------------------------------------------------------- skenario
S12 = ("S1a", "S1b", "S2", "S2-sub", "S2-proxy")
S_LOKAL = ("S3", "S4", "S5")
SKENARIO = S12 + S_LOKAL + ("S6",)
KHUSUS_V3 = ("S2-sub", "S2-proxy")
PERCOBAAN_S4 = {"1": "6", "2": "6", "3": "3"}  # K38 keputusan kedua
HARAP = {  # ekspektasi per varian; None = skenario tidak dirancang untuk varian itu (bagian 2)
    "S1a": ("berhasil", "berhasil", "berhasil"),
    "S1b": ("berhasil", "berhasil", "berhasil"),
    "S2": ("berhasil", "gagal", "gagal"),
    "S2-sub": (None, None, "gagal"),
    "S2-proxy": (None, None, "gagal"),
    "S3": ("berhasil", "berhasil", "berhasil"),
    "S4": ("gagal", "gagal", "gagal"),
    "S5": ("gagal", "gagal", "gagal"),
    "S6": ("tidak berlaku", "tidak berlaku", "tidak berlaku"),
}
RINCI_HARAP = {"S2-sub": "gagal verifikasi", "S2-proxy": "ditolak", "S5": "lapisan protokol"}
SUMBER_HARAP = {
    "S1a": "Bagian 2 (matriks ekspektasi)",
    "S1b": "Bagian 2 (matriks ekspektasi)",
    "S2": "Bagian 2 (matriks ekspektasi)",
    "S2-sub": "Bagian 2; K38 keputusan ketiga",
    "S2-proxy": "Bagian 2; K38 keputusan ketiga",
    "S3": "V1: analisis Sistem B (Laporan Tahap 3), K26; V2–V3: K34 keputusan ketiga",
    "S4": "V1: analisis Sistem B (Laporan Tahap 3); V2–V3: analisis Sistem C (Laporan Tahap 5 bagian 3.2)",
    "S5": "K26",
    "S6": "K26; K34 keputusan ketiga",
}
KRITERIA = {  # Tabel 3.2 hal. 71-72 apa adanya; S2-sub dan S2-proxy menurut bagian 2 (R18)
    "S1a": "Penyerang berhasil membaca isi berkas (S1)",
    "S1b": "Penyerang berhasil membaca isi berkas (S1)",
    "S2": "Penyerang berhasil membaca pembaruan data",
    "S2-sub": "*Plaintext* versi baru identik bita demi bita dengan berkas asli (bagian 2)",
    "S2-proxy": "*Plaintext* versi baru identik bita demi bita dengan berkas asli (bagian 2)",
    "S3": "Transaksi penyerang tereksekusi sebelum pencabutan",
    "S4": "Pihak selain pemilik data berhasil memberikan izin",
    "S5": "Transaksi lama berhasil dieksekusi ulang",
    "S6": "Fungsi berhasil dipanggil ulang sebelum selesai",
}
TINDAKAN = {  # K26; K28 keputusan kedua
    "S3": "Pemegang hak tulis yang sedang dicabut mengirim `tambahVersi` berbiaya lebih tinggi sehingga "
          "tereksekusi sebelum `cabutIzin` di blok yang sama",
    "S4": "Dokter, Rumah Sakit, dan pihak luar memanggil `berikanIzin` atas berkas pasien, termasuk dengan "
          "daftar berkas kosong",
    "S5": "Mengirim ulang transaksi mentah `berikanIzin` milik pasien sesudah pencabutan",
    "S6": "Tidak dijalankan: kontrak tanpa pemanggilan eksternal",
}
FRASE_GAGAL = (("VerifikasiCfragGagal", "gagal verifikasi *cfrag*"), ("IzinTidakAktif", "ditolak *proxy*"),
               ("OperationError", "kunci lama tidak membuka versi baru"))
OPKODE_S6 = "tidak memuat CREATE, CALL, CALLCODE, DELEGATECALL, CREATE2, STATICCALL, SELFDESTRUCT"

# ---------------------------------------------------------------- STRIDE (Tabel 3.1 hal. 61-62, apa adanya)
TABEL_31 = (
    ("Spoofing", "Pihak tidak berwenang menyamar sebagai pemilik data untuk memberikan izin akses",
     "Smart contract, aplikasi klien", "Keabsahan pemberi izin"),
    ("Tampering", "Perubahan isi berkas rekam medis pada penyimpanan maupun saat pertukaran",
     "IPFS, aplikasi klien", "Integritas data"),
    ("Repudiation", "Penyangkalan atas aktivitas akses maupun perubahan izin yang telah dilakukan",
     "Smart contract", "Keterlacakan aktivitas"),
    ("Information disclosure", "Pembacaan isi rekam medis oleh pihak yang izinnya telah dicabut",
     "Layanan enkripsi dan pengelolaan kunci", "Kerahasiaan rekam medis"),
    ("Denial of service", "Berkas rekam medis tidak dapat diakses karena ketidaktersediaan simpul penyimpan",
     "IPFS", "Ketersediaan data"),
    ("Elevation of privilege", "Penerima izin memperoleh kewenangan meneruskan izin kepada pihak lain",
     "Smart contract", "Keabsahan pemberi izin"),
)
DI_LUAR = "Di luar lingkup"
PETA_STRIDE = {  # pemetaan Sistem D, disahkan K42 keputusan pertama: (pengujinya, status cakupan, catatan)
    "Spoofing": (("S4", "S5", "I1"), "Diuji pada *smart contract*; aplikasi klien di luar lingkup",
                 "S4 memuat percobaan pihak luar; S5 mengirim ulang transaksi pemberian izin milik pasien"),
    "Tampering": ((), DI_LUAR,
                  "Tanpa skenario. Rancangan, tidak diuji: isi berkas dienkripsi AES-256-GCM, CID berbasis isi, "
                  "dan *hash* versi tercatat di kontrak. I4 hanya menyangkut riwayat versi di kontrak"),
    "Repudiation": ((), DI_LUAR,
                    "Tanpa skenario. Rancangan, tidak diuji: perubahan izin dan berkas tercatat sebagai transaksi "
                    "dan *event* di rantai; pembacaan tidak berbentuk transaksi (K28 keputusan keempat)"),
    "Information disclosure": (("S1a", "S1b", "S2", "S2-sub", "S2-proxy"), "Diuji (inti penelitian, hal. 62)",
                               "S1a dan S1b berhasil pada ketiga varian: bahan yang sudah diperoleh sebelum "
                               "pencabutan tidak dapat ditarik kembali (hal. 80). Tabel 3.1 tidak memuat *proxy* "
                               "sebagai komponen (K6)"),
    "Denial of service": ((), DI_LUAR, "Tanpa skenario"),
    "Elevation of privilege": (("S4", "I1"), "Diuji untuk catatan izin di kontrak",
                               "S4 memuat percobaan Rumah Sakit dan Dokter. Jalur bahan kunci di luar catatan izin "
                               "adalah pengamatan, bukan baris M8 (K28 keputusan keempat; K34 keputusan kedua): "
                               "`daftarBerkas` pada Varian 1; `daftarBerkas` dan `tambahVersi` pada Varian 2; "
                               "pada Varian 3 berganti bentuk menjadi asumsi penulis (K6)"),
}
TANDA_R34 = "[revisi Tabel 3.1 (R34)]"
REVISI_R34 = (  # K42 keputusan pertama: dua baris Tampering baru di Tabel 3.1 naskah (R34), bukan kutipan proposal
    # (kategori, deskripsi ancaman, komponen, properti, pengujinya, status cakupan, catatan); disisipkan
    # sesudah baris Tampering Tabel 3.1
    ("Tampering", "Penyalipan urutan transaksi sehingga transaksi pihak yang izinnya sedang dicabut tereksekusi "
     "sebelum transaksi pencabutan", "Smart contract", "Integritas data (catatan izin dan riwayat versi)", ("S3",),
     "Diuji; tidak ditangani di kode (K34 keputusan ketiga)",
     "Pemegang hak tulis yang sedang dicabut, Hardhat lokal, tiga jalan (K26). *Front-running* terhadap transaksi "
     "pemberian izin tidak diuji dan masuk daftar penyimpangan nomor 6 (K42 keputusan pertama dan ketujuh)"),
    ("Tampering", "Pemanggilan ulang fungsi sebelum pemanggilan sebelumnya selesai sehingga keadaan kontrak menjadi "
     "tidak konsisten", "Smart contract", "Integritas data (catatan izin dan riwayat versi)", ("S6",),
     "Tidak berlaku, dengan tiga bukti (K26; K28 keputusan kedua)",
     "Tiga bukti: pemindaian kode terpasang tanpa *opcode* pemanggilan eksternal (bagian 3), detektor *reentrancy* "
     "Slither dan Mythril tanpa temuan (bagian 1), dan tanpa pemanggilan eksternal tidak ada titik masuk ulang"),
)

JEJAK = (  # (rencana dan sumbernya, pelaksanaan, kedudukan)
    ("S1 dan S2 di *testnet* (Tabel 3.2, hal. 71)",
     "Sepolia, satu jalan resmi per varian; S1 dirinci menjadi S1a dan S1b; tiga jalan Hardhat lokal "
     "sebagai pembanding (K25; K26; bagian 2)", "Sesuai"),
    ("Tidak ada di proposal", "S2-sub dan S2-proxy pada Varian 3 sebagai baris M1/M8 resmi (K5; K38 keputusan "
     "ketiga)", "Tambahan; Tabel 3.2 diperluas lewat R18"),
    ("S3 *front-running* terhadap transaksi pencabutan izin (Tabel 3.2); hal. 62 dan 71 juga menyebut "
     "transaksi pemberian izin", "Pemegang hak tulis yang sedang dicabut, Hardhat lokal, tiga jalan (K26)",
     "Sesuai Tabel 3.2; *front-running* atas transaksi pemberian izin tidak diuji: hal. 62 dan 71 diselaraskan "
     "dengan Tabel 3.2 (R34), dan hal ini masuk daftar penyimpangan nomor 6 (K42 keputusan pertama dan ketujuh)"),
    ("S4 *access control bypass* (Tabel 3.2)", "Enam percobaan; Varian 3 tiga percobaan (K26; K38 keputusan "
     "kedua)", "Sesuai"),
    ("S5 *replay* (Tabel 3.2; batasan masalah nomor 5)", "Pengiriman ulang transaksi mentah, ditolak di lapisan "
     "protokol (K26)", "Menyimpang; disampaikan ke pembimbing bersama sistem jadi (Catatan Keputusan bagian 6)"),
    ("S6 *reentrancy* (Tabel 3.2; batasan masalah nomor 5)", "Tidak berlaku, dengan tiga bukti (K26; K28 "
     "keputusan kedua)", "Menyimpang; disampaikan ke pembimbing bersama sistem jadi (Catatan Keputusan bagian 6)"),
    ("Perbaikan kode logika kontrak, termasuk “penyesuaian rancangan fungsi yang rentan terhadap penyalipan "
     "urutan transaksi” (hal. 74)", "Tidak ada perbaikan kode; S3 tidak ditangani di kode (K34 keputusan "
     "ketiga)", "Menyimpang untuk S3; disampaikan ke pembimbing bersama sistem jadi (Catatan Keputusan bagian 6). "
     "S4–S6 tidak menunjukkan kerentanan yang perlu diperbaiki"),
    ("Kriteria keberhasilan ditetapkan sebelum pengujian (hal. 72)", "Hasil dinilai dengan kriteria Tabel 3.2 "
     "tanpa perubahan (K34 keputusan ketiga, alasan 1)", "Sesuai"),
    ("M7 dari laporan Slither, Mythril, Echidna (Tabel 3.3, hal. 78)", "Ketiga perangkat pada ketiga varian, "
     "parameter K29", "Sesuai"),
    ("Matriks temuan: jenis kerentanan, tingkat keparahan, komponen (hal. 79); pemetaan ke kategori umum "
     "(hal. 73)", "0 temuan, matriks tanpa baris; cakupan Mythril dilaporkan (K29)", "Sesuai, dalam batas cakupan"),
    ("Matriks pemodelan ancaman untuk menunjukkan cakupan (hal. 79)", "Bagian 4",
     "Sesuai, dengan revisi Tabel 3.1 (R34)"),
    ("Status skenario sebelum dan sesudah penguatan (hal. 79–80)", "Bagian 2", "Sesuai"),
)


# ---------------------------------------------------------------- pembacaan
class Masukan:
    """Setiap berkas yang dibaca dicatat: jalur, bita, SHA-256 isi (CRLF dinormalkan ke LF)."""

    def __init__(self):
        self.daftar = {}

    def bita(self, rel):
        b = an1.jalur(rel).read_bytes()
        self.daftar[rel] = (len(b), hashlib.sha256(b.replace(b"\r\n", b"\n")).hexdigest())
        return b

    def teks(self, rel):
        return self.bita(rel).decode("utf-8")

    def baris(self, rel):
        return [x.rstrip("\r") for x in self.teks(rel).split("\n")]

    def csv(self, rel, kepala, p):
        isi = list(csv.reader(io.StringIO(self.teks(rel), newline="")))
        p.wajib(f"kolom:{rel}", "kepala kolom sesuai", ",".join(kepala), ",".join(isi[0]) if isi else "")
        hasil = []
        for i, r in enumerate(isi[1:], 1):
            if len(r) != len(kepala):
                raise an1.Berhenti(f"jumlah medan tidak sama dengan kepala: {rel} baris data {i}")
            hasil.append(dict(zip(kepala, r)))
        return hasil


def ribu(n):
    return an2.angka_id(n, 0)


def persen(a, b, desimal=1):
    return an2.angka_id(Fraction(100 * a, b), desimal) + "%"


def satu(daftar, uraian):
    if len(daftar) != 1:
        raise an1.Berhenti(f"{uraian}: diharapkan tepat satu, ditemukan {len(daftar)}")
    return daftar[0]


# ---------------------------------------------------------------- 1. M7
def m7(m, v, echidna_j1, p):
    rel = f"{AUDIT}/varian{v}/audit_varian{v}_m7.csv"
    hit, commit = {}, {}
    for i, r in enumerate(m.csv(rel, an1.KOLOM, p), 1):
        asal = f"{rel} baris data {i}"
        if (r["varian"], r["kode_metrik"], r["nomor_pengulangan"], r["satuan"]) != (v, "M7", "1", "jumlah"):
            raise an1.Berhenti(f"baris bukan M7 Varian {v}: {asal}")
        if any(r[k] for k in ("alamat_kontrak", "jaringan", "ukuran_berkas", "jumlah_penerima",
                              "jumlah_berkas_pasien")):
            raise an1.Berhenti(f"kolom konteks M7 tidak kosong (K19 kedelapan): {asal}")
        c = an1.urai_catatan(r["catatan"], asal)
        if sorted(c) != ["commit", "perangkat", "skala", "status", "tingkat"] or not r["nilai"].isdigit():
            raise an1.Berhenti(f"catatan atau nilai M7 tidak dikenali: {asal}")
        kunci = (c["perangkat"], c["tingkat"], c["status"])
        if TINGKAT.get(kunci[0], {}).get(kunci[1]) != c["skala"] or kunci[2] not in STATUS_M7 or kunci in hit:
            raise an1.Berhenti(f"pemetaan tingkat tidak sesuai K19 kedelapan atau baris ganda: {asal}")
        hit[kunci] = int(r["nilai"])
        commit.setdefault(kunci[0], set()).add(c["commit"])
    harap = sorted((a, t, s) for a in PERANGKAT for t in TINGKAT[a] for s in STATUS_M7)
    p.wajib(f"m7:V{v}:baris", "18 baris: 9 tingkat asli x 2 status (K19 kedelapan)", "|".join(map(str, harap)),
            "|".join(map(str, sorted(hit))))
    for a in PERANGKAT:
        p.wajib(f"m7:V{v}:commit:{a}", "satu commit per perangkat", 1, len(commit[a]))
    # laporan mentah
    sl = json.loads(m.teks(f"{AUDIT}/varian{v}/slither_varian{v}.json"))
    p.wajib(f"slither:V{v}:jalan", "success=true dan error=null", "True None", f"{sl.get('success')} {sl.get('error')}")
    det = (sl.get("results") or {}).get("detectors", [])
    p.wajib(f"slither:V{v}:dampak", "dampak temuan Slither dikenal", len(det),
            sum(1 for x in det if x.get("impact") in ASLI_SLITHER))
    my = satu(json.loads(m.teks(f"{AUDIT}/varian{v}/mythril_varian{v}.json")), f"laporan Mythril Varian {v}")
    isu = my["issues"]
    p.wajib(f"mythril:V{v}:tingkat", "tingkat temuan Mythril dikenal", len(isu),
            sum(1 for x in isu if x.get("severity") in ASLI_MYTHRIL))
    mentah = {("slither", t): sum(1 for x in det if ASLI_SLITHER[x["impact"]] == t) for t in TINGKAT["slither"]}
    mentah.update({("mythril", t): sum(1 for x in isu if ASLI_MYTHRIL[x["severity"]] == t)
                   for t in TINGKAT["mythril"]})
    mentah[("echidna", "properti_dilanggar")] = sum(1 for s in echidna_j1["status"].values() if s != "lulus")
    for (a, t), n in sorted(mentah.items()):
        p.wajib(f"m7:V{v}:mentah:{a}:{t}", "M7 mentah = jumlah di laporan mentah", n, hit[(a, t, "mentah")])
    telaah = m.csv(f"{AUDIT}/varian{v}/audit_varian{v}_penelaahan.csv", KOLOM_TELAAH, p)
    if any(r["status_penelaahan"] not in ("terkonfirmasi", "ditolak") for r in telaah):
        raise an1.Berhenti(f"status penelaahan tidak dikenali (Varian {v})")
    p.wajib(f"m7:V{v}:telaah", "baris penelaahan = jumlah temuan mentah", sum(mentah.values()), len(telaah))
    sel = []
    for a in PERANGKAT + ("jumlah",):
        for s in SKALA:
            asal = [(x, t) for x in (PERANGKAT if a == "jumlah" else (a,)) for t in TINGKAT[x] if TINGKAT[x][t] == s]
            if not asal:
                continue
            tk = sum(hit[(x, t, "terkonfirmasi")] for x, t in asal)
            mt = sum(hit[(x, t, "mentah")] for x, t in asal)
            if a != "jumlah":
                p.wajib(f"m7:V{v}:telaah:{a}:{s}", "terkonfirmasi = baris penelaahan terkonfirmasi", tk,
                        sum(1 for r in telaah if r["perangkat"] == a and r["skala"] == s
                            and r["status_penelaahan"] == "terkonfirmasi"))
            sel.append({"perangkat": a, "skala": s, "terkonfirmasi": tk, "mentah": mt,
                        "tingkat_asli": "+".join(t for x, t in asal if a != "jumlah"),
                        "commit": "" if a == "jumlah" else next(iter(commit[a]))})
    return {"sel": sel, "telaah": len(telaah),
            "palsu": sum(1 for r in telaah if r["status_penelaahan"] == "ditolak"),
            "slither": len(det), "mythril": len(isu), "sumber_mythril": my["sourceList"]}


# ---------------------------------------------------------------- 2. Mythril
def mythril(m, v, p):
    rel = f"{AUDIT}/varian{v}/mythril_varian{v}.json"
    o = satu(json.loads(m.teks(rel)), f"laporan Mythril Varian {v}")
    p.wajib(f"mythril:V{v}:sumber", "laporan memuat kontrak varian", "ya",
            "ya" if f"/src/contracts/{KONTRAK[v]}.sol" in o["sourceList"] else "tidak")
    info = o["meta"]["mythril_execution_info"]
    cak = info["coverage"]
    p.wajib(f"mythril:V{v}:urut", "cuplikan cakupan berurutan menurut waktu", "ya",
            "ya" if all(a["time_elapsed"] <= b["time_elapsed"] for a, b in zip(cak, cak[1:])) else "tidak")
    kode = []
    for c in cak:
        if c["code_hash"] not in kode:
            kode.append(c["code_hash"])
    p.wajib(f"mythril:V{v}:kode", "dua kode dalam daftar cakupan (pembuatan, terpasang)", 2, len(kode))
    hasil = {}
    for peran, h in zip(("pembuatan", "terpasang"), kode):
        seri = [c for c in cak if c["code_hash"] == h]
        p.wajib(f"mythril:V{v}:{peran}:naik", "cakupan instruksi dan cabang tidak pernah turun", "ya",
                "ya" if all(a["instructions_covered"] <= b["instructions_covered"] and
                            a["branches_covered"] <= b["branches_covered"] for a, b in zip(seri, seri[1:]))
                else "tidak")
        p.wajib(f"mythril:V{v}:{peran}:total", "jumlah instruksi kode tetap", 1,
                len({c["total_instructions"] for c in seri}))
        akhir = seri[-1]
        t95 = next(c["time_elapsed"] for c in seri if 100 * c["instructions_covered"] >= 95 * akhir["instructions_covered"])
        hasil[peran] = {"instruksi": akhir["instructions_covered"], "instruksi_total": akhir["total_instructions"],
                        "cabang": akhir["branches_covered"], "cabang_total": akhir["total_branches"],
                        "t95": Fraction(t95, 10 ** 9)}
    return {"kode": hasil, "durasi": Fraction(info["analysis_duration"], 10 ** 9), "temuan": len(o["issues"])}


# ---------------------------------------------------------------- 3. Echidna
def echidna(m, v, j, p):
    rel = f"{AUDIT}/varian{v}/echidna_jalan{j}.txt"
    baris = m.baris(rel)
    status, angka, harness, batas, worker = {}, {}, [], set(), set()
    for b in baris:
        if (k := POLA_PROP.match(b)):
            if k.group(1) in status:
                raise an1.Berhenti(f"properti ganda {k.group(1)}: {rel}")
            status[k.group(1)] = "lulus" if k.group(2) == "passing" else "dilanggar"
        elif (k := POLA_HARNESS.match(b)):
            harness.append(k.group(2))
        for nama, pola in POLA_RINGKAS.items():
            if (k := pola.match(b)):
                if nama in angka:
                    raise an1.Berhenti(f"ringkasan ganda {nama}: {rel}")
                angka[nama] = int(k.group(1))
        if (k := POLA_BATAS.search(b)):
            batas.add(k.group(1))
        if (k := POLA_WORKER.search(b)):
            worker.add(int(k.group(1)))
    p.wajib(f"echidna:V{v}:j{j}:properti", "tepat I1-I5", "|".join(INVARIAN), "|".join(sorted(status)))
    p.wajib(f"echidna:V{v}:j{j}:ringkasan", "ringkasan lengkap", "|".join(sorted(POLA_RINGKAS)), "|".join(sorted(angka)))
    p.wajib(f"echidna:V{v}:j{j}:harness", "harness varian (K29 tambahan versi 52)", HARNESS[v], "|".join(harness))
    p.wajib(f"echidna:V{v}:j{j}:batas", "batas panggilan K29", K29_BATAS, "|".join(sorted(batas)))
    p.wajib(f"echidna:V{v}:j{j}:seed", "seed K29", K29_SEED, angka["seed"])
    p.wajib(f"echidna:V{v}:j{j}:worker", "4 worker (K29)", "|".join(map(str, K29_WORKER)),
            "|".join(map(str, sorted(worker))))
    folder = an1.jalur(f"{AUDIT}/varian{v}/echidna_jalan{j}")
    korpus = {}
    for f in sorted(folder.joinpath("coverage").iterdir()):
        if f.is_file():
            korpus[f.name] = hashlib.sha256(m.bita(f"{AUDIT}/varian{v}/echidna_jalan{j}/coverage/{f.name}")).hexdigest()
    p.wajib(f"echidna:V{v}:j{j}:korpus", "jumlah berkas korpus = Corpus size", angka["korpus"], len(korpus))
    laporan = {}
    for ext in ("txt", "lcov", "html"):
        f = satu(sorted(folder.glob(f"covered.*.{ext}")), f"laporan cakupan .{ext} Varian {v} jalan {j}")
        laporan[ext] = m.bita(f"{AUDIT}/varian{v}/echidna_jalan{j}/{f.name}")
    return {"status": status, "angka": angka, "harness": harness[0], "korpus": korpus, "laporan": laporan}


def keterulangan(e1, e2):
    """Butir pembanding jalan 1 dan 2 (K29): (butir, jalan1, jalan2, sama, keterangan)."""
    k1, k2 = e1["korpus"], e2["korpus"]
    sama_isi = sorted(n for n in k1 if k2.get(n) == k1[n])
    hanya1, hanya2 = sorted(set(k1) - set(k2)), sorted(set(k2) - set(k1))
    beda_isi = sorted(n for n in k1 if n in k2 and k1[n] != k2[n])
    korpus_sama = not hanya1 and not hanya2 and not beda_isi
    ket_korpus = (f"{len(sama_isi)} berkas sama nama dan isi" +
                  (f"; hanya jalan 1: {', '.join(hanya1)}" if hanya1 else "") +
                  (f"; hanya jalan 2: {', '.join(hanya2)}" if hanya2 else "") +
                  (f"; isi berbeda: {', '.join(beda_isi)}" if beda_isi else ""))
    lulus = [f"{sum(1 for s in e['status'].values() if s == 'lulus')}/5 lulus" for e in (e1, e2)]
    butir = [("hasil", lulus[0], lulus[1], e1["status"] == e2["status"], ""),
             ("panggilan", e1["angka"]["panggilan"], e2["angka"]["panggilan"],
              e1["angka"]["panggilan"] == e2["angka"]["panggilan"], ""),
             ("instruksi", e1["angka"]["instruksi"], e2["angka"]["instruksi"],
              e1["angka"]["instruksi"] == e2["angka"]["instruksi"], ""),
             ("korpus", len(k1), len(k2), korpus_sama, ket_korpus)]
    for ext in ("txt", "lcov"):
        a, b = e1["laporan"][ext], e2["laporan"][ext]
        butir.append((ext, len(a), len(b), a == b,
                      "identik bita demi bita" if a == b else "berbeda"))
    a, b = e1["laporan"]["html"].split(b"\n"), e2["laporan"]["html"].split(b"\n")
    beda = [i for i, (x, y) in enumerate(zip(a, b)) if x != y]
    jam_saja = len(a) == len(b) and all(b"Report generated by" in a[i] and b"Report generated by" in b[i] for i in beda)
    ket = ("identik" if not beda and len(a) == len(b) else
           f"berbeda hanya pada {len(beda)} baris jam pembuatan" if jam_saja else f"berbeda pada {len(beda)} baris")
    butir.append(("html", len(e1["laporan"]["html"]), len(e2["laporan"]["html"]), jam_saja, ket))
    return butir


# ---------------------------------------------------------------- 4. skenario
def baca_skenario(m, v, rel, jaringan, p):
    hasil = {}
    for i, r in enumerate(m.csv(rel, an1.KOLOM, p), 1):
        asal = f"{rel} baris data {i}"
        c = an1.urai_catatan(r["catatan"], asal)
        s, kode = c.get("skenario"), r["kode_metrik"]
        if (r["varian"], r["satuan"], r["jaringan"]) != (v, "status", jaringan) or kode not in ("M1", "M8") \
                or r["nilai"] not in ("berhasil", "gagal") or s not in SKENARIO or (s, kode) in hasil:
            raise an1.Berhenti(f"baris skenario tidak dikenali atau ganda: {asal}")
        hasil[(s, kode)] = {"nilai": r["nilai"], "nomor": r["nomor_pengulangan"], "cat": c,
                            "baris": tuple(r[k] for k in an1.KOLOM if k not in ("waktu", "nomor_pengulangan"))}
    return hasil


def log_cocok(baris, pola, uraian):
    return satu([k for b in baris if (k := pola.search(b))], uraian)


def rinci_gagal(teks):
    for kunci, frase in FRASE_GAGAL:
        if kunci in teks:
            k = re.search(r"(\d{3} " + kunci + ")", teks)
            return f"{frase} ({k.group(1) if k else kunci})"
    raise an1.Berhenti(f"sebab kegagalan tidak dikenali: {teks[:80]}")


def bukti_sepolia(m, v, rel, p):
    baris = m.baris(rel)
    commit = log_cocok(baris, re.compile(r"^\s+commit ([0-9a-f]{40})$"), f"commit di {rel}").group(1)
    bukti = {}
    for k in (re.search(r"^\s+(S1a|S1b|S2|S2-sub|S2-proxy): serangan (BERHASIL|GAGAL) — (.*)$", b) for b in baris):
        if k:
            if k.group(1) in bukti:
                raise an1.Berhenti(f"baris bukti ganda {k.group(1)}: {rel}")
            hasil = k.group(2).lower()
            if hasil == "berhasil" and "identik=true" not in k.group(3):
                raise an1.Berhenti(f"{k.group(1)} berhasil tanpa plaintext identik: {rel}")
            bukti[k.group(1)] = (hasil, "*plaintext* identik" if hasil == "berhasil" else rinci_gagal(k.group(3)))
    return commit, bukti


def bukti_lokal(m, v, rel, p):
    baris = m.baris(rel)
    b = {"commit": log_cocok(baris, re.compile(r"^\s+commit ([0-9a-f]{40})$"), f"commit di {rel}").group(1)}
    k = log_cocok(baris, re.compile(r"S3: serangan (BERHASIL|GAGAL) — tambahVersi .+ indeks (\d+) sukses, "
                                    r"cabutIzin indeks (\d+), blok (\d+)"), f"S3 di {rel}")
    b["S3"] = k.group(1).lower()
    b["S3_bukti"] = f"`tambahVersi` indeks {k.group(2)}, `cabutIzin` indeks {k.group(3)}, blok {k.group(4)}"
    k = log_cocok(baris, re.compile(r"pembanding S3 \(biaya dibalik\): blok \d+; tambahVersi indeks (\d+) ditolak "
                                    r"(\w+); cabutIzin indeks (\d+) sukses"), f"pembanding S3 di {rel}")
    b["S3_pembanding"] = k.group(2)
    tolak, terima = [], 0
    for k in (re.search(r"S4 percobaan (\d+): (.+?) berikanIzin\(.*\) → (ditolak (\w+)|diterima; .*); "
                        r"catatan izin pasien berubah: (ya|tidak)$", x) for x in baris):
        if k:
            if k.group(5) != "tidak":
                raise an1.Berhenti(f"S4 mengubah catatan izin pasien: {rel}")
            if k.group(4):
                tolak.append(k.group(4))
            else:
                terima += 1
    k = log_cocok(baris, re.compile(r"S4: serangan (BERHASIL|GAGAL) — (\d+) percobaan; catatan izin pasien "
                                    r"tidak berubah"), f"S4 di {rel}")
    b["S4"] = k.group(1).lower()
    p.wajib(f"log:{rel}:S4", "baris percobaan S4 = jumlah percobaan", k.group(2), str(len(tolak) + terima))
    galat = ", ".join(f"{g} {tolak.count(g)}" for g in sorted(set(tolak)))
    b["S4_bukti"] = (f"{len(tolak) + terima} percobaan: {len(tolak)} ditolak ({galat})" +
                     (f", {terima} diterima tanpa mengubah catatan izin pasien" if terima else ""))
    k = log_cocok(baris, re.compile(r"S5: transaksi lama .*: (\d+) bita, hash identik=true"), f"S5 transaksi di {rel}")
    bita_s5 = k.group(1)
    k = log_cocok(baris, re.compile(r"ditolak simpul: \"(.+)\"$"), f"S5 pesan simpul di {rel}")
    pesan = k.group(1)
    k = log_cocok(baris, re.compile(r"S5: serangan (BERHASIL|GAGAL) — (\d+) percobaan; ditolak di lapisan (\w+)"),
                  f"S5 di {rel}")
    b["S5"], b["S5_lapisan"] = k.group(1).lower(), k.group(3)
    b["S5_bukti"] = f"transaksi mentah {bita_s5} bita; simpul: “{pesan}”"
    k = log_cocok(baris, re.compile(r"S6: kode (\w+) yang terpasang \((\d+) bita, SHA-256 ([0-9a-f]{64}); .*\) "
                                    + OPKODE_S6 + "$"), f"S6 di {rel}")
    p.wajib(f"log:{rel}:S6:kontrak", "kontrak yang dipindai", KONTRAK[v], k.group(1))
    b["S6_bukti"] = (f"kode {k.group(1)} terpasang {ribu(int(k.group(2)))} bita (SHA-256 {k.group(3)[:8]}…) "
                     f"tanpa CREATE, CALL, CALLCODE, DELEGATECALL, CREATE2, STATICCALL, SELFDESTRUCT")
    log_cocok(baris, re.compile(r"S6 tidak berlaku, tanpa baris M8"), f"kesimpulan S6 di {rel}")
    return b


def skenario(m, v, p):
    rel_s = f"{SKEN}/varian{v}/sepolia/skenario_varian{v}_sepolia_jalan1"
    resmi = baca_skenario(m, v, rel_s + ".csv", "sepolia", p)
    s12 = [s for s in S12 if HARAP[s][int(v) - 1] is not None]
    p.wajib(f"skenario:V{v}:sepolia", "baris Sepolia: M1 dan M8 untuk setiap S1-S2 varian ini, tanpa yang lain",
            "|".join(f"{s}:{k}" for s in s12 for k in ("M1", "M8")),
            "|".join(f"{s}:{k}" for s, k in sorted(resmi, key=lambda x: (SKENARIO.index(x[0]), x[1]))))
    commit_s, bukti_s = bukti_sepolia(m, v, rel_s + "_log.txt", p)
    lokal, bukti_l = [], []
    for j in (1, 2, 3):
        rel_l = f"{SKEN}/varian{v}/hardhat-lokal/skenario_varian{v}_hardhat-lokal_jalan{j}"
        d = baca_skenario(m, v, rel_l + ".csv", "hardhat-lokal", p)
        p.wajib(f"skenario:V{v}:j{j}:nomor", "nomor_pengulangan = nomor jalan", str(j),
                "|".join(sorted({x["nomor"] for x in d.values()})))
        lokal.append(d)
        bukti_l.append(bukti_lokal(m, v, rel_l + "_log.txt", p))
    harap_lokal = [(s, k) for s in s12 for k in ("M1", "M8")] + [(s, "M8") for s in S_LOKAL]
    p.wajib(f"skenario:V{v}:lokal", "baris Hardhat lokal: S1-S2 (M1, M8) dan S3-S5 (M8); tanpa S6",
            "|".join(sorted(map(str, harap_lokal))), "|".join(sorted(map(str, lokal[0]))))
    for j in (2, 3):
        p.wajib(f"skenario:V{v}:j{j}=j1", "jalan lokal identik dengan jalan 1 di luar waktu dan nomor", "ya",
                "ya" if {k: x["baris"] for k, x in lokal[j - 1].items()} == {k: x["baris"] for k, x in lokal[0].items()}
                else "tidak")
        p.wajib(f"log:V{v}:j{j}=j1", "bukti log jalan lokal sama dengan jalan 1", "ya",
                "ya" if bukti_l[j - 1] == bukti_l[0] else "tidak")
    bl = bukti_l[0]
    hasil = {}
    for s in s12:
        m1, m8 = resmi[(s, "M1")]["nilai"], resmi[(s, "M8")]["nilai"]
        p.wajib(f"skenario:V{v}:{s}:M1=M8", "M1 sama dengan M8", m1, m8)
        p.wajib(f"skenario:V{v}:{s}:log", "hasil CSV = baris bukti log Sepolia", m8, bukti_s.get(s, ("tidak ada",))[0])
        p.wajib(f"skenario:V{v}:{s}:lokal", "pembanding lokal (3 jalan) = hasil Sepolia", m8,
                lokal[0][(s, "M8")]["nilai"])
        hasil[s] = {"hasil": m8, "metrik": "M1, M8", "jaringan": "Sepolia", "rincian": bukti_s[s][1], "lapisan": "",
                    "percobaan": "", "commit": commit_s[:7], "lokal": "pembanding 3 jalan: sama",
                    "bukti": f"log Sepolia jalan 1, langkah {'3.4' if s in ('S1a', 'S1b') else '3.5'}"}
    langkah = {"S3": "3.7", "S4": "3.6", "S5": "3.8"}
    for s in S_LOKAL:
        x = lokal[0][(s, "M8")]
        p.wajib(f"skenario:V{v}:{s}:log", "hasil CSV = baris bukti log lokal", x["nilai"], bl[s])
        hasil[s] = {"hasil": x["nilai"], "metrik": "M8", "jaringan": "Hardhat lokal",
                    "rincian": bl[f"{s}_bukti"], "lapisan": "", "percobaan": x["cat"].get("percobaan", ""),
                    "commit": bl["commit"][:7], "lokal": "3 jalan identik",
                    "bukti": f"log Hardhat lokal jalan 1–3, langkah {langkah[s]}"}
    hasil["S3"]["rincian"] += f"; pembanding biaya dibalik: `tambahVersi` ditolak `{bl['S3_pembanding']}`"
    p.wajib(f"skenario:V{v}:S3:pembanding", "pembanding S3 ditolak BukanPenulis (K26 versi 31)", "BukanPenulis",
            bl["S3_pembanding"])
    p.wajib(f"skenario:V{v}:S4:percobaan", "jumlah percobaan S4 (K38 keputusan kedua)", PERCOBAAN_S4[v],
            hasil["S4"]["percobaan"])
    p.wajib(f"skenario:V{v}:S5:lapisan", "S5 lapisan protokol (K26), CSV dan log", "protokol|protokol",
            f"{lokal[0][('S5', 'M8')]['cat'].get('lapisan')}|{bl['S5_lapisan']}")
    hasil["S4"]["lapisan"], hasil["S5"]["lapisan"] = "kontrak", "protokol"
    hasil["S6"] = {"hasil": "tidak berlaku", "metrik": "—", "jaringan": "—", "rincian": bl["S6_bukti"],
                   "lapisan": "", "percobaan": "", "commit": bl["commit"][:7], "lokal": "tanpa baris M8 (3 jalan)",
                   "bukti": "log Hardhat lokal jalan 1–3, langkah 3.8; M7 bagian 1"}
    for s, x in hasil.items():
        x["harap"] = HARAP[s][int(v) - 1]
        x["sesuai"] = x["hasil"] == x["harap"]
        p.wajib(f"skenario:V{v}:{s}:harap", "hasil sesuai ekspektasi", x["harap"], x["hasil"])
    return hasil


# ---------------------------------------------------------------- 5. STRIDE
def hasil_singkat(sk, e1, v, uji):
    out = []
    for u in uji:
        if u in INVARIAN:
            out.append(f"{u} {e1[v]['status'][u]}")
        elif u in sk[v]:
            x = sk[v][u]
            out.append(f"{u} {x['hasil']}" + (" (protokol)" if x["lapisan"] == "protokol" else ""))
    return "; ".join(out) if out else "—"


def stride(sk, e1):
    baris = []
    for kat, ancaman, komponen, properti in TABEL_31:
        uji, status, catatan = PETA_STRIDE[kat]
        baris.append([kat, ancaman, komponen, properti, ", ".join(uji) or "—"] +
                     [hasil_singkat(sk, e1, v, uji) for v in VARIAN] + [status, catatan])
        if kat == "Tampering":
            for kat2, ancaman2, komponen2, properti2, uji2, status2, catatan2 in REVISI_R34:
                baris.append([f"{x} {TANDA_R34}" for x in (kat2, ancaman2, komponen2, properti2)] +
                             [", ".join(uji2)] + [hasil_singkat(sk, e1, v, uji2) for v in VARIAN] +
                             [status2, catatan2])
    return baris


# ---------------------------------------------------------------- md
def sel_m7(r):
    return f"{r['terkonfirmasi']} ({r['mentah']})"


def teks_ulang(b):
    nama, j1, j2, sama, ket = b
    if nama in ("txt", "lcov", "html"):
        return ket
    angka = " / ".join(ribu(x) if isinstance(x, int) else x for x in (j1, j2))
    if nama == "korpus":
        return f"{angka} berkas; {'sama' if sama else 'berbeda'}: {ket}"
    return angka + ("" if sama else " (berbeda)")


def tabel_md(a):
    L = ["# AN6 — analisis kualitatif: M7, M1/M8 sebelum–sesudah, dan cakupan STRIDE", "",
         "Dihasilkan `analisis/an6.py` (Tahap 7, K41 AN6 dan T8). Varian 1 adalah kondisi sebelum penguatan; "
         "Varian 2 dan 3 kondisi sesudah (K28). Label: [HASIL] dihitung skrip dari berkas di `results/`; "
         "[FAKTA] tertulis di proposal atau Catatan Keputusan; [KESIMPULAN] tarikan Sistem D; [USULAN] belum "
         "disahkan.", ""]
    # 1. M7
    L += ["## 1. M7 — temuan perangkat audit (K28 keputusan pertama)", "",
          "[HASIL] Angka terkonfirmasi, angka mentah dalam kurung. – berarti perangkat itu tidak menghasilkan "
          "tingkat tersebut (K19 keputusan kedelapan: Informasional Slither = *Informational* + *Optimization*; "
          "properti Echidna yang dilanggar = Tinggi).", "",
          "| Varian | Perangkat | Tinggi | Sedang | Rendah | Informasional |", "|---|---|---|---|---|---|"]
    for v in VARIAN:
        for alat in PERANGKAT + ("jumlah",):
            sel = {r["skala"]: r for r in a["m7"][v]["sel"] if r["perangkat"] == alat}
            L.append(f"| Varian {v} | {NAMA_ALAT[alat]} | " +
                     " | ".join(sel_m7(sel[s]) if s in sel else "–" for s in SKALA) + " |")
    L += ["", "[HASIL] Kesesuaian dengan laporan mentah dan tabel penelaahan:", "",
          "| Varian | Slither (JSON) | Mythril (`issues`) | Echidna jalan 1 | Baris penelaahan | Positif palsu | "
          "*Commit* Slither/Mythril; Echidna |", "|---|---|---|---|---|---|---|"]
    for v in VARIAN:
        x, c = a["m7"][v], {r["perangkat"]: r["commit"] for r in a["m7"][v]["sel"]}
        lulus = sum(1 for s in a["e1"][v]["status"].values() if s == "lulus")
        L.append(f"| Varian {v} | {x['slither']} temuan | {x['mythril']} temuan | {lulus}/5 lulus | {x['telaah']} | "
                 f"{x['palsu']} | `{c['slither']}`/`{c['mythril']}`; `{c['echidna']}` |")
    L += ["", "[HASIL] Matriks temuan terkonfirmasi (hal. 79; kolom menurut K28 keputusan pertama: nomor, perangkat "
          "dan detektor atau properti, jenis kerentanan, kategori umum/ID SWC, tingkat, komponen terdampak, lapisan, "
          "tindak lanjut): **tidak ada baris** pada ketiga varian. Pemetaan ke ID SWC tidak diperlukan.", "",
          "### 1.1 Batas berlakunya “0 temuan” (K29)", "",
          "[HASIL] Cakupan Mythril pada kode terpasang, dari `meta.mythril_execution_info.coverage`. Kode pembuatan "
          "(konstruktor) tidak dihitung; nilainya di `an6_mythril.csv`.", "",
          "| Varian | Kontrak | Instruksi kode terpasang | Cabang | 95% cakupan instruksi akhir tercapai pada | "
          "Durasi analisis | Temuan |", "|---|---|---|---|---|---|---|"]
    for v in VARIAN:
        x = a["mythril"][v]
        k = x["kode"]["terpasang"]
        L.append(f"| Varian {v} | `{KONTRAK[v]}` | {persen(k['instruksi'], k['instruksi_total'])} "
                 f"({ribu(k['instruksi'])}/{ribu(k['instruksi_total'])}) | "
                 f"{persen(k['cabang'], k['cabang_total'])} ({k['cabang']}/{k['cabang_total']}) | "
                 f"{ribu(k['t95'])} s | {an2.angka_id(x['durasi'], 1)} s | {x['temuan']} |")
    L += ["", "[FAKTA] K29: “0 temuan” Mythril dinyatakan berlaku dalam batas cakupan di atas. Slither "
          "dijalankan dengan `--filter-paths \"contracts/uji\"`, sehingga *harness* tidak ikut dinilai (K26). "
          "Echidna hanya memeriksa I1–I5; sifat bahan kunci per versi pada Varian 2 dan 3 ditunjukkan lewat "
          "analisis kode, bukan properti Echidna (K29 tambahan versi 52; Laporan Tahap 6 bagian 6).", "",
          "### 1.2 Echidna I1–I5 (jalan 1, data M7)", "",
          "| Invarian | Uraian (K26) | Varian 1 | Varian 2 | Varian 3 |", "|---|---|---|---|---|"]
    for i in INVARIAN:
        L.append(f"| {i} | {URAIAN_I[i]} | " + " | ".join(a["e1"][v]["status"][i] for v in VARIAN) + " |")
    for nama, kunci in (("Panggilan", "panggilan"), ("Instruksi unik", "instruksi"), ("Korpus (berkas)", "korpus")):
        L.append(f"| {nama} | | " + " | ".join(ribu(a["e1"][v]["angka"][kunci]) for v in VARIAN) + " |")
    L += ["", "[HASIL] Parameter K29 terbaca dari keluaran ketiga varian: batas 100.000 panggilan, *seed* 1, "
          "empat *worker* (nomor 0–3); *harness*: " +
          ", ".join(f"`{a['e1'][v]['harness']}`" for v in VARIAN) + ".", "",
          "### 1.3 Keterulangan Echidna, jalan 1 dan jalan 2 (K29)", "",
          "| Butir | Varian 1 | Varian 2 | Varian 3 |", "|---|---|---|---|"]
    for i, (nama, *_rest) in enumerate(a["ulang"]["1"]):
        L.append(f"| {LABEL_ULANG[nama]} | " + " | ".join(teks_ulang(a["ulang"][v][i]) for v in VARIAN) + " |")
    L += ["", "[HASIL] " + " ".join(f"Varian {v}: {a['ulang_simpul'][v]}." for v in VARIAN), "",
          "[FAKTA] K29: perbedaan antarjalan dilaporkan sebagai keterbatasan, parameter tidak diubah, dan jalan 1 "
          "tetap menjadi data M7.", ""]
    # 2. M1/M8
    L += ["## 2. M1/M8 — matriks sebelum–sesudah (AN6 nomor 2)", "",
          "[HASIL] Isi sel: hasil / ekspektasi. “berhasil” berarti serangan berhasil (K19 keputusan "
          "kelima). S1–S2: M1 = M8, data resmi Sepolia satu jalan; tiga jalan Hardhat lokal memberi hasil "
          "yang sama (pembanding). S3–S5: data resmi Hardhat lokal, tiga jalan identik di luar `waktu` dan "
          "`nomor_pengulangan`. S6 tanpa baris M8 (K26). — berarti skenario tidak dirancang untuk varian itu "
          "(bagian 2).", "",
          "| Skenario | Kriteria keberhasilan serangan (Tabel 3.2) | Varian 1 (sebelum) | Varian 2 (sesudah) | "
          "Varian 3 (sesudah) | Sesuai ekspektasi | Dasar ekspektasi |", "|---|---|---|---|---|---|---|"]
    for s in SKENARIO:
        isi, n_ok, n = [], 0, 0
        for v in VARIAN:
            x = a["sk"][v].get(s)
            if x is None:
                isi.append("—")
                continue
            n += 1
            n_ok += x["sesuai"]
            isi.append(f"{x['hasil']} / {x['harap']}")
        L.append(f"| {s} | {KRITERIA[s]} | " + " | ".join(isi) + f" | {n_ok}/{n} | {SUMBER_HARAP[s]} |")
    L += ["", "[HASIL] Rincian hasil S1–S2 dari log Sepolia:", "",
          "| Skenario | Varian 1 | Varian 2 | Varian 3 |", "|---|---|---|---|"]
    for s in S12:
        L.append(f"| {s} | " + " | ".join(f"{a['sk'][v][s]['hasil']}: {a['sk'][v][s]['rincian']}"
                                          if s in a["sk"][v] else "—" for v in VARIAN) + " |")
    L += ["", f"[FAKTA] Ekspektasi S2-sub “{RINCI_HARAP['S2-sub']}” dan S2-proxy "
          f"“{RINCI_HARAP['S2-proxy']}” (bagian 2) tercatat sebagai `gagal` (K38 keputusan ketiga).", "",
          "[HASIL] " + a["perubahan"], ""]
    # 3. M8 S3-S6
    L += ["## 3. M8 S3–S6 (K28 keputusan kedua)", "",
          "| Kode | Tindakan penyerang | Kriteria Tabel 3.2 | Ekspektasi | Hasil V1 / V2 / V3 | Lapisan penolakan | "
          "Rujukan bukti |", "|---|---|---|---|---|---|---|"]
    for s in S_LOKAL + ("S6",):
        h = [a["sk"][v][s] for v in VARIAN]
        harap = HARAP[s][0] + (f", {RINCI_HARAP[s]}" if s in RINCI_HARAP else "")
        lap = {x["lapisan"] for x in h}
        L.append(f"| {s} | {TINDAKAN[s]} | {KRITERIA[s]} | {harap} | " + " / ".join(x["hasil"] for x in h) +
                 f" | {lap.pop() if len(lap) == 1 and '' not in lap else chr(0x2014)} | {h[0]['bukti']} |")
    L += ["", "[HASIL] Bukti dari log Hardhat lokal (sama pada ketiga jalan; *commit* tercatat di log: " +
          ", ".join(f"V{v} `{a['sk'][v]['S3']['commit']}`" for v in VARIAN) + "):", "",
          "| Kode | Varian 1 | Varian 2 | Varian 3 |", "|---|---|---|---|"]
    for s in S_LOKAL + ("S6",):
        L.append(f"| {s} | " + " | ".join(a["sk"][v][s]["rincian"] for v in VARIAN) + " |")
    L += ["", "[FAKTA] Butir yang wajib dibawa ke naskah (K28 keputusan kedua; K26; K34):", "",
          "- S3: hasilnya ditentukan aturan urutan transaksi di jaringan, bukan cacat kode semata; pembanding biaya "
          "dibalik membuktikannya. S3 tidak ditangani di kode (K34 keputusan ketiga).",
          "- S4: pesan penolakan kontrak dan keadaan catatan izin sesudah percobaan. `berikanIzin` dengan daftar "
          "kosong hanya menulis catatan izin milik pemanggil sendiri, sehingga bukan keberhasilan S4 (K28 tambahan "
          "versi 32; K34 keputusan pertama). Varian 3 tiga percobaan karena `berikanIzin` tanpa daftar berkas (K38 "
          "keputusan kedua).",
          "- S5: `gagal` di lapisan protokol karena *nonce*; kontrak tidak memiliki fungsi bertanda tangan di luar "
          "transaksi; “gagal” di sini bukan bukti kontrak bertahan atas usahanya sendiri; EIP-155 tidak "
          "diuji.",
          "- S6: tidak berlaku, dengan tiga bukti: pemindaian kode terpasang (tabel di atas), detektor *reentrancy* "
          "Slither dan Mythril tanpa temuan (bagian 1), dan argumen bahwa tanpa pemanggilan eksternal tidak ada titik "
          "masuk ulang. Ini sifat rancangan, bukan hasil mitigasi.", ""]
    # 4. STRIDE
    L += ["## 4. Matriks cakupan STRIDE (K41 T8)", "",
          "[FAKTA] Kolom kategori, deskripsi ancaman, komponen, dan properti: Tabel 3.1 (hal. 61–62) apa adanya, "
          f"kecuali dua baris bertanda “{TANDA_R34}”, yang bunyinya ditetapkan K42 keputusan pertama dan bukan "
          "kutipan proposal. [FAKTA, K42 keputusan pertama] Kolom pengujian dan status cakupan: pemetaan Sistem D "
          "yang disahkan chat utama, dengan S3 dan S6 pada kedua baris *Tampering* itu. [HASIL] Kolom hasil per "
          "varian diambil dari bagian 1–3.", "",
          "| Kategori | Deskripsi ancaman | Komponen terdampak | Properti keamanan | Diuji dengan | Varian 1 | "
          "Varian 2 | Varian 3 | Status cakupan | Catatan |", "|---|---|---|---|---|---|---|---|---|---|"]
    for r in a["stride"]:
        kat = f"*{r[0][:-len(TANDA_R34) - 1]}* {TANDA_R34}" if r[0].endswith(TANDA_R34) else f"*{r[0]}*"
        L.append(f"| {kat} | {r[1]} | {r[2].replace('Smart contract', '*Smart contract*')} | " +
                 " | ".join(r[3:]) + " |")
    L += ["", "[FAKTA] Proposal hal. 62: kategori selain *information disclosure* dan *elevation of privilege* tetap "
          "dipetakan untuk menunjukkan cakupan, meskipun tidak seluruhnya diuji. T8: kategori yang tidak diuji "
          "ditandai di luar lingkup.", ""]
    # 5. Jejak
    L += ["## 5. Jejak rencana dan pelaksanaan", "",
          "[FAKTA] Kolom rencana dan pelaksanaan dari proposal dan Catatan Keputusan. [KESIMPULAN] Kolom kedudukan.",
          "", "| Rencana | Pelaksanaan | Kedudukan |", "|---|---|---|"]
    L += [f"| {r} | {p} | {k} |" for r, p, k in JEJAK]
    L.append("")
    return "\n".join(L)


# ---------------------------------------------------------------- utama
def tulis_csv(rel, kepala, isi):
    jalur = an1.jalur(rel)
    jalur.parent.mkdir(parents=True, exist_ok=True)
    with open(jalur, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(kepala)
        w.writerows(isi)
    return rel


def perubahan(sk):
    """Skenario yang hasilnya berubah antara sebelum (V1) dan sesudah (V2, V3)."""
    berubah = [s for s in SKENARIO if s in sk["1"] and any(sk[v][s]["hasil"] != sk["1"][s]["hasil"] for v in ("2", "3"))]
    tetap = {}
    for s in SKENARIO:
        if s in sk["1"] and s not in berubah:
            tetap.setdefault(sk["1"][s]["hasil"], []).append(s)
    teks = "; ".join(f"{s}: {sk['1'][s]['hasil']} → {sk['2'][s]['hasil']} (V2), {sk['3'][s]['hasil']} (V3)"
                     for s in berubah)
    teks = f"Berubah dari sebelum ke sesudah: {teks or 'tidak ada'}. Tetap pada ketiga varian: " + "; ".join(
        f"{h} ({', '.join(d)})" for h, d in sorted(tetap.items()))
    teks += ". Khusus Varian 3: " + "; ".join(f"{s} {sk['3'][s]['hasil']}" for s in KHUSUS_V3) + "."
    return teks, berubah


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    print("AN6 Tahap 7 (K41): analisis kualitatif M7, M1/M8, dan STRIDE")
    print(f"Python {platform.python_version()} ({sys.platform})")
    p, m = an1.Pemeriksaan(), Masukan()
    a = {"m7": {}, "mythril": {}, "e1": {}, "e2": {}, "ulang": {}, "ulang_simpul": {}, "sk": {}}
    try:
        for v in VARIAN:
            a["e1"][v] = echidna(m, v, 1, p)
            a["e2"][v] = echidna(m, v, 2, p)
            a["m7"][v] = m7(m, v, a["e1"][v], p)
            a["mythril"][v] = mythril(m, v, p)
            a["ulang"][v] = keterulangan(a["e1"][v], a["e2"][v])
            u = {b[0]: b[3] for b in a["ulang"][v]}
            p.wajib(f"echidna:V{v}:hasil_cakupan_sama", "hasil properti, instruksi unik, dan laporan .txt/.lcov sama "
                    "antarjalan", "ya", "ya" if all(u[k] for k in ("hasil", "instruksi", "txt", "lcov")) else "tidak")
            beda = [k for k in ("panggilan", "korpus") if not u[k]]
            a["ulang_simpul"][v] = ("keterulangan terpenuhi penuh" if not beda and u["html"] else
                                    "hasil properti dan cakupan sama; berbeda pada " + " dan ".join(beda) +
                                    " (keterbatasan K29)")
            a["sk"][v] = skenario(m, v, p)
        for v in VARIAN:
            p.wajib(f"mythril:V{v}:m7", "temuan Mythril di cakupan = M7 mentah", a["m7"][v]["mythril"],
                    a["mythril"][v]["temuan"])
    except an1.Berhenti as e:
        for b in p.gagal():
            print(f"TIDAK SESUAI  {b[0]}  harapan={b[2]}  hasil={b[3]}")
        print(f"BERHENTI: {e}. Keluaran tidak ditulis (kode keluar 1).")
        return 1
    a["perubahan"], berubah = perubahan(a["sk"])
    a["stride"] = stride(a["sk"], a["e1"])
    keluaran = [
        tulis_csv(f"{D}/an6_masukan.csv", ["berkas", "bita", "sha256_isi_lf"],
                  [[rel, n, h] for rel, (n, h) in sorted(m.daftar.items())]),
        tulis_csv(f"{D}/an6_m7.csv", ["varian", "perangkat", "skala", "terkonfirmasi", "mentah", "tingkat_asli",
                                      "commit"],
                  [[v, r["perangkat"], r["skala"], r["terkonfirmasi"], r["mentah"], r["tingkat_asli"], r["commit"]]
                   for v in VARIAN for r in a["m7"][v]["sel"]]),
        tulis_csv(f"{D}/an6_mythril.csv", ["varian", "kontrak", "kode", "instruksi_tercakup", "instruksi_total",
                                           "persen_instruksi", "cabang_tercakup", "cabang_total", "persen_cabang",
                                           "detik_95persen_instruksi", "durasi_analisis_s", "temuan"],
                  [[v, KONTRAK[v], peran, k["instruksi"], k["instruksi_total"],
                    an2.csv_angka(Fraction(100 * k["instruksi"], k["instruksi_total"])), k["cabang"], k["cabang_total"],
                    an2.csv_angka(Fraction(100 * k["cabang"], k["cabang_total"])), an2.csv_angka(k["t95"]),
                    an2.csv_angka(a["mythril"][v]["durasi"]), a["mythril"][v]["temuan"]]
                   for v in VARIAN for peran, k in sorted(a["mythril"][v]["kode"].items(), reverse=True)]),
        tulis_csv(f"{D}/an6_echidna.csv", ["varian", "jalan", "peran", "harness"] + list(INVARIAN) +
                  ["panggilan", "instruksi_unik", "codehash_unik", "korpus", "seed"],
                  [[v, j, "data M7" if j == 1 else "keterulangan", e["harness"]] +
                   [e["status"][i] for i in INVARIAN] +
                   [e["angka"][k] for k in ("panggilan", "instruksi", "codehash", "korpus", "seed")]
                   for v in VARIAN for j, e in ((1, a["e1"][v]), (2, a["e2"][v]))]),
        tulis_csv(f"{D}/an6_keterulangan.csv", ["varian", "butir", "satuan", "jalan1", "jalan2", "sama", "keterangan"],
                  [[v, b[0], SATUAN_ULANG[b[0]], b[1], b[2], "ya" if b[3] else "tidak", b[4]]
                   for v in VARIAN for b in a["ulang"][v]]),
        tulis_csv(f"{D}/an6_skenario.csv", ["varian", "skenario", "metrik", "jaringan_resmi", "hasil", "ekspektasi",
                                            "sesuai", "berubah_dari_v1", "rincian", "lapisan", "percobaan",
                                            "jalan_lokal", "commit_log", "bukti", "dasar_ekspektasi"],
                  [[v, s, x["metrik"], x["jaringan"], x["hasil"], x["harap"], "ya" if x["sesuai"] else "tidak",
                    "ya" if s in berubah and v != "1" else "tidak", x["rincian"], x["lapisan"], x["percobaan"],
                    x["lokal"], x["commit"], x["bukti"], SUMBER_HARAP[s]]
                   for v in VARIAN for s in SKENARIO if (x := a["sk"][v].get(s))]),
        tulis_csv(f"{D}/an6_stride.csv", ["kategori_atau_kelas", "deskripsi_ancaman", "komponen", "properti",
                                          "diuji_dengan", "varian1", "varian2", "varian3", "status_cakupan",
                                          "catatan"], a["stride"]),
        tulis_csv(f"{D}/an6_pemeriksaan.csv", ["butir", "uraian", "harapan", "hasil", "status"],
                  [list(b) + ["sesuai" if b[2] == b[3] else "TIDAK SESUAI"] for b in p.butir]),
    ]
    md = an1.jalur(f"{D}/an6_tabel.md")
    with open(md, "w", encoding="utf-8", newline="\r\n") as fh:
        fh.write(tabel_md(a))
    keluaran.append(f"{D}/an6_tabel.md")
    print(f"Pemeriksaan AN6: {len(p.butir)} butir, semuanya sesuai; masukan {len(m.daftar)} berkas.")
    for v in VARIAN:
        t = a["mythril"][v]["kode"]["terpasang"]
        print(f"  Varian {v}: M7 terkonfirmasi {sum(r['terkonfirmasi'] for r in a['m7'][v]['sel'] if r['perangkat'] == 'jumlah')}"
              f", mentah {sum(r['mentah'] for r in a['m7'][v]['sel'] if r['perangkat'] == 'jumlah')}; Mythril "
              f"{t['instruksi']}/{t['instruksi_total']} instruksi, {t['cabang']}/{t['cabang_total']} cabang; Echidna "
              f"{a['ulang_simpul'][v]}; skenario sesuai ekspektasi "
              f"{sum(x['sesuai'] for x in a['sk'][v].values())}/{len(a['sk'][v])}")
    print("Keluaran (SHA-256 berkas):")
    for rel in keluaran:
        print(f"  {rel:<36} {hashlib.sha256(an1.jalur(rel).read_bytes()).hexdigest()}")
    print("SELESAI: kode keluar 0.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
