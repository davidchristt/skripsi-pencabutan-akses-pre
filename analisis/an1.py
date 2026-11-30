# -*- coding: utf-8 -*-
r"""AN1 Tahap 7 (K41): pemilihan data pengukuran dan pemeriksaan jumlah.

Baca saja: membaca results/pengukuran/ tanpa mengubahnya, dan hanya menulis ke
results/analisis/. Jalankan dari folder sistem:

    py -3.12 analisis\an1.py

Pustaka bawaan Python saja; berjalan pada Python 3.10 sampai 3.13.

Urutan (Rancangan Tahap 7 AN1; K41 keputusan pertama dan tambahan versi 61):
 1. cocokkan SHA-256 pengecualian_data.csv dan koreksi_koneksi.csv;
 2. muat CSV tanpa mengubahnya;
 3. terapkan pengecualian; berhenti bila jumlah terpilih tidak sama dengan jumlah_baris;
 4. kelompokkan menurut kunci sel di kolom catatan, bukan jumlah_berkas_pasien;
 5. pisahkan baris pemanasan (kondisi=pertama, nomor 0) dari ulangan;
 6. periksa jumlah baris dan kelompok, sebelum dan sesudah pengecualian.
Bila satu pemeriksaan tidak sesuai, keluaran tidak ditulis dan kode keluar 1.

Skrip AN2 dan seterusnya memakai fungsi muat(), sehingga aturan pemilihan data
hanya ditulis di sini.
"""
import csv
import hashlib
import math
import platform
import sys
from collections import defaultdict
from pathlib import Path

AKAR = Path(__file__).resolve().parent.parent  # folder sistem
DIR_UKUR = "results/pengukuran"
DIR_KELUAR = "results/analisis"

# SHA-256 isi berkas aturan, dengan CRLF dinormalkan ke LF. Dihitung 30 November 2026
# lewat jembatan pada HEAD 53e61c4 (salinan kerja bersih); cocok dengan potongan yang
# tercatat di Serah Terima Sistem D bagian 5.4.
SHA_ATURAN = {
    "pengecualian_data.csv": "1030a6266494e3b3e44b1b31516c4c1e7369f28c2d7ba40b65c98ce4c5959dc4",
    "koreksi_koneksi.csv": "a6deb354059c41581d22b821e1eccff6cc120b7ae1b1bc28ad21effac0d9b5e5",
}

SUMBER = ("sepolia", "sepolia-d7", "osaka")
VARIAN = ("1", "2", "3")
KOLOM = ["waktu", "varian", "kode_metrik", "nomor_pengulangan", "nilai", "satuan",
         "alamat_kontrak", "jaringan", "ukuran_berkas", "jumlah_penerima",
         "jumlah_berkas_pasien", "catatan"]  # K19
SATUAN = {"M2": "gas", "M3": "gas", "M4": "ms", "M5": "ms", "M6": "ms",
          "D1": "gas", "D2": "gas", "D3": "bita", "D4": "operasi", "D5": "operasi",
          "D6": "ms", "D7": "ms"}  # K19
URUT_KODE = list(SATUAN)
JARINGAN = {"sepolia": "sepolia", "sepolia-d7": "sepolia", "osaka": "hardhat-lokal"}
ULANGAN = {"D2": 10}  # K39: D2 10 ulangan per sel; kode lain 30
ULANGAN_BAKU = 30
UKURAN = {"10KB": 1, "100KB": 2, "1MB": 3, "5MB": 4, "10MB": 5}  # urutan tampilan saja


def _v(a, b, c):
    return dict(zip(VARIAN, (a, b, c)))


_KODE_SEPOLIA = "M2 M3 M4 D1 D2 D3 D4 D5 D6"
# Harapan. "baris" dan "kelompok" sepolia: Serah Terima Sistem D 5.2-5.3. Sisanya turunan:
# sepolia-d7 = D7, M2, D5 (Varian 3 juga M5) x 4 sel; osaka = M2, M3 x 4 sel; sesudah
# pengecualian, sepolia kehilangan 4 kelompok D7 (124 baris) dan sepolia-d7 tinggal D7.
HARAPAN = {
    "baris": {"sepolia": _v(1687, 1687, 1966), "sepolia-d7": _v(372, 372, 496),
              "osaka": _v(248, 248, 248)},
    "kelompok": {"sepolia": _v(57, 57, 66), "sepolia-d7": _v(12, 12, 16),
                 "osaka": _v(8, 8, 8)},
    "baris_sesudah": {"sepolia": _v(1563, 1563, 1842), "sepolia-d7": _v(124, 124, 124),
                      "osaka": _v(248, 248, 248)},
    "kelompok_sesudah": {"sepolia": _v(53, 53, 62), "sepolia-d7": _v(4, 4, 4),
                         "osaka": _v(8, 8, 8)},
    "kode_sesudah": {"sepolia": _v(_KODE_SEPOLIA, _KODE_SEPOLIA, "M2 M3 M4 M5 M6 D1 D2 D3 D4 D5 D6"),
                     "sepolia-d7": _v("D7", "D7", "D7"), "osaka": _v("M2 M3", "M2 M3", "M2 M3")},
}
KOLOM_PENGECUALIAN = ["kelompok", "berkas", "kode_metrik", "sesi", "jumlah_berkas_pasien",
                      "jumlah_baris", "baris_pemanasan", "waktu_pertama_utc",
                      "waktu_terakhir_utc", "status", "penyajian", "alasan", "rujukan"]
KOLOM_KOREKSI = ["sesi", "waktu_mulai_utc", "koneksi_tercatat", "koneksi_terkoreksi", "lokasi",
                 "dasar_lokasi", "label_tercatat_di", "baris_data", "dampak", "rujukan"]
KOLOM_DIBUANG = ["waktu", "sesi", "varian", "sel", "nomor", "sebab", "hash", "catatan"]


class Berhenti(Exception):
    """Pelanggaran yang membuat data tidak boleh dipakai."""


class Pemeriksaan:
    """Kumpulan butir pemeriksaan: (butir, uraian, harapan, hasil)."""

    def __init__(self):
        self.butir = []

    def cek(self, butir, uraian, harapan, hasil):
        self.butir.append((butir, uraian, str(harapan), str(hasil)))
        return str(harapan) == str(hasil)

    def wajib(self, butir, uraian, harapan, hasil):
        if not self.cek(butir, uraian, harapan, hasil):
            raise Berhenti(f"{butir}: harapan {harapan}, hasil {hasil}")

    def gagal(self):
        return [b for b in self.butir if b[2] != b[3]]


class Baris:
    """Satu baris data CSV beserta isi catatan yang sudah diurai. Kolom asli tidak diubah."""

    __slots__ = ("sumber", "varian", "berkas", "no", "kolom", "cat", "kode", "sel", "sesi",
                 "nomor", "pemanasan", "kedudukan")

    def __init__(self, sumber, varian, berkas, no, kolom):
        asal = f"{berkas} baris data {no}"
        if None in kolom or any(v is None for v in kolom.values()):
            raise Berhenti(f"jumlah medan tidak sama dengan kepala: {asal}")
        self.sumber, self.varian, self.berkas, self.no, self.kolom = sumber, varian, berkas, no, kolom
        self.cat = urai_catatan(kolom["catatan"], asal)
        self.kode = kolom["kode_metrik"]
        self.sel = self.cat.get("sel", "")
        self.sesi = self.cat.get("sesi", "")
        try:
            self.nomor = int(kolom["nomor_pengulangan"])
        except ValueError:
            raise Berhenti(f"nomor_pengulangan bukan bilangan bulat: {asal}") from None
        self.pemanasan = self.cat.get("kondisi") == "pertama"
        self.kedudukan = None  # 'resmi', 'pendukung', atau nama kelompok pengecualian


def jalur(rel):
    return AKAR.joinpath(*rel.split("/"))


def sha256_lf(rel):
    return hashlib.sha256(jalur(rel).read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def baca_csv(rel, kolom_harapan, p):
    with open(jalur(rel), encoding="utf-8", newline="") as fh:
        rd = csv.DictReader(fh)
        isi = list(rd)
        kolom = list(rd.fieldnames or [])
    p.wajib(f"kolom:{rel}", "kepala kolom sesuai", ",".join(kolom_harapan), ",".join(kolom))
    return isi


def urai_catatan(teks, asal):
    hasil = {}
    for bagian in teks.split(";"):
        if not bagian:
            continue
        kunci, sep, nilai = bagian.partition("=")
        if not sep or not kunci or kunci in hasil:
            raise Berhenti(f"catatan tidak dapat diurai: {asal}")
        hasil[kunci] = nilai
    return hasil


def berkas_data(sumber, varian):
    return f"{DIR_UKUR}/{sumber}/varian{varian}.csv"


def kelompokkan(daftar):
    g = defaultdict(list)
    for b in daftar:
        g[(b.kode, b.sel)].append(b)
    return g


def ulangan_utuh(daftar, kode):
    """Satu pemanasan bernomor 0 dan ulangan bernomor 1..30 (D2: 1..10) tanpa celah atau ganda."""
    pemanasan = [b for b in daftar if b.pemanasan]
    nomor = sorted(b.nomor for b in daftar if not b.pemanasan)
    n = ULANGAN.get(kode, ULANGAN_BAKU)
    return (len(pemanasan) == 1 and pemanasan[0].nomor == 0
            and nomor == list(range(1, n + 1)))


def angka_terhingga(teks):
    try:
        return math.isfinite(float(teks))
    except ValueError:
        return False


def urut_kode(kode):
    return URUT_KODE.index(kode) if kode in URUT_KODE else len(URUT_KODE)


def kunci_sel(sel):
    hasil = []
    for t in sel.split(":"):
        if t in UKURAN:
            hasil.append((1, UKURAN[t], ""))
        elif t[:1] in ("r", "n") and t[1:].isdigit():
            hasil.append((1, int(t[1:]), t[:1]))
        else:
            hasil.append((0, 0, t))
    return hasil


def daftar_kode(kumpulan):
    return " ".join(sorted(kumpulan, key=urut_kode))


def muat(p=None):
    """Memuat data, menerapkan pengecualian, dan menjalankan seluruh pemeriksaan AN1.

    Mengembalikan dict: data {(sumber, varian): [Baris]}, aturan, koreksi, dibuang,
    masukan, periksa. Kedudukan setiap Baris: 'resmi' (sepolia, sepolia-d7),
    'pendukung' (osaka), atau nama kelompok pengecualian. Bila ada pemeriksaan yang
    tidak sesuai, Berhenti dibangkitkan.
    """
    p = p or Pemeriksaan()

    # 1. SHA-256 berkas aturan
    for nama, harapan in SHA_ATURAN.items():
        p.wajib(f"sha256:{nama}", "SHA-256 isi (CRLF ke LF) sama dengan nilai tercatat",
                harapan, sha256_lf(f"{DIR_UKUR}/{nama}"))

    # 2. Muat tanpa mengubah
    aturan = baca_csv(f"{DIR_UKUR}/pengecualian_data.csv", KOLOM_PENGECUALIAN, p)
    koreksi = baca_csv(f"{DIR_UKUR}/koreksi_koneksi.csv", KOLOM_KOREKSI, p)
    dibuang = baca_csv(f"{DIR_UKUR}/sepolia/dibuang.csv", KOLOM_DIBUANG, p)
    data, masukan = {}, []
    for s in SUMBER:
        for v in VARIAN:
            rel = berkas_data(s, v)
            data[(s, v)] = [Baris(s, v, rel, i, r) for i, r in enumerate(baca_csv(rel, KOLOM, p), 1)]
    for rel in ([f"{DIR_UKUR}/{n}" for n in SHA_ATURAN] + [f"{DIR_UKUR}/sepolia/dibuang.csv"]
                + [berkas_data(s, v) for s in SUMBER for v in VARIAN]):
        with open(jalur(rel), encoding="utf-8", newline="") as fh:
            n_baris = sum(1 for _ in csv.reader(fh)) - 1
        masukan.append((rel, jalur(rel).stat().st_size, n_baris, sha256_lf(rel)))

    # Isi setiap berkas data, sebelum pengecualian
    for (s, v), daftar in data.items():
        rel = berkas_data(s, v)
        p.cek(f"baris:{rel}", "jumlah baris data", HARAPAN["baris"][s][v], len(daftar))
        p.cek(f"varian:{rel}", "nilai kolom varian", v, "|".join(sorted({b.kolom["varian"] for b in daftar})))
        p.cek(f"jaringan:{rel}", "nilai kolom jaringan", JARINGAN[s],
              "|".join(sorted({b.kolom["jaringan"] for b in daftar})))
        p.cek(f"satuan:{rel}", "baris dengan kode atau satuan di luar K19", 0,
              sum(1 for b in daftar if SATUAN.get(b.kode) != b.kolom["satuan"]))
        p.cek(f"nilai:{rel}", "baris dengan nilai bukan angka terhingga", 0,
              sum(1 for b in daftar if not angka_terhingga(b.kolom["nilai"])))
        p.cek(f"sel_sesi:{rel}", "baris tanpa kunci sel atau sesi", 0,
              sum(1 for b in daftar if not b.sel or not b.sesi))
        p.cek(f"pemanasan_nomor0:{rel}", "baris yang pemanasannya tidak sejalan dengan nomor 0", 0,
              sum(1 for b in daftar if b.pemanasan != (b.nomor == 0)))
        p.cek(f"jbp_sama_n:{rel}", "baris sel m2/m3/d7 dengan jumlah_berkas_pasien berbeda dari n", 0,
              sum(1 for b in daftar if b.sel.split(":")[0] in ("m2", "m3", "d7")
                  and b.sel.split(":n")[-1] != b.kolom["jumlah_berkas_pasien"]))
        p.cek(f"kelompok_sebelum:{rel}", "jumlah kelompok (kode x sel) sebelum pengecualian",
              HARAPAN["kelompok"][s][v], len(kelompokkan(daftar)))

    # 3. Pengecualian
    p.cek("pengecualian:jumlah_aturan", "baris aturan di pengecualian_data.csv", 9, len(aturan))
    peta = {berkas_data(s, v): (s, v) for s in SUMBER for v in VARIAN}
    for a in aturan:
        kunci = peta.get(a["berkas"])
        if kunci is None:
            raise Berhenti(f"berkas pengecualian tidak dikenal: {a['berkas']}")
        kode = set(a["kode_metrik"].split("|"))
        jbp = set(a["jumlah_berkas_pasien"].split("|"))
        pilih = [b for b in data[kunci] if b.kode in kode and b.sesi == a["sesi"]
                 and b.kolom["jumlah_berkas_pasien"] in jbp]
        nama = f"pengecualian:{a['kelompok']}:{a['berkas'][len(DIR_UKUR) + 1:]}"
        p.wajib(f"{nama}:baris", "baris terpilih sama dengan jumlah_baris", a["jumlah_baris"], len(pilih))
        waktu = sorted(b.kolom["waktu"] for b in pilih) or ["-"]
        p.cek(f"{nama}:pemanasan", "pemanasan terpilih sama dengan baris_pemanasan",
              a["baris_pemanasan"], sum(1 for b in pilih if b.pemanasan))
        p.cek(f"{nama}:waktu", "waktu pertama dan terakhir baris terpilih",
              f"{a['waktu_pertama_utc']}|{a['waktu_terakhir_utc']}", f"{waktu[0]}|{waktu[-1]}")
        for b in pilih:
            if b.kedudukan is not None:
                raise Berhenti(f"baris terpilih dua kelompok pengecualian: {b.berkas} baris data {b.no}")
            b.kedudukan = a["kelompok"]
    for daftar in data.values():
        for b in daftar:
            if b.kedudukan is None:
                b.kedudukan = "pendukung" if b.sumber == "osaka" else "resmi"

    # 6. Sesudah pengecualian
    for (s, v), daftar in data.items():
        rel = berkas_data(s, v)
        pakai = [b for b in daftar if b.kedudukan in ("resmi", "pendukung")]
        g = kelompokkan(pakai)
        p.cek(f"baris_sesudah:{rel}", "baris data sesudah pengecualian", HARAPAN["baris_sesudah"][s][v], len(pakai))
        p.cek(f"kelompok_sesudah:{rel}", "jumlah kelompok sesudah pengecualian",
              HARAPAN["kelompok_sesudah"][s][v], len(g))
        p.cek(f"kode_sesudah:{rel}", "kode yang tersisa sesudah pengecualian",
              HARAPAN["kode_sesudah"][s][v], daftar_kode({b.kode for b in pakai}))
        p.cek(f"ulangan:{rel}", "kelompok tanpa 1 pemanasan dan 30 ulangan utuh (D2: 10)", 0,
              sum(1 for (k, _), d in g.items() if not ulangan_utuh(d, k)))
    resmi = [b for daftar in data.values() for b in daftar if b.kedudukan == "resmi"]
    p.cek("d7_resmi:sumber", "sumber baris D7 resmi", "sepolia-d7",
          "|".join(sorted({b.sumber for b in resmi if b.kode == "D7"})))
    p.cek("d7_resmi:baris", "baris D7 resmi (3 varian x 4 sel x 31)", 372,
          sum(1 for b in resmi if b.kode == "D7"))
    p.cek("sesi8:bukan_d7_resmi", "baris resmi sesi 8 dengan kode selain D7", 0,
          sum(1 for b in resmi if b.sesi == "8" and b.kode != "D7"))

    # Koreksi label koneksi (K40 keputusan keempat). Nomor sesi osaka berpenomoran sendiri,
    # sehingga hanya data Sepolia yang dihitung.
    p.cek("koreksi:sesi", "sesi di koreksi_koneksi.csv", "1|5|6", "|".join(k["sesi"] for k in koreksi))
    sepolia = [b for daftar in data.values() for b in daftar if b.sumber != "osaka"]
    for k in koreksi:
        d = [b for b in sepolia if b.sesi == k["sesi"]]
        p.cek(f"koreksi:sesi{k['sesi']}:baris_data", "baris data Sepolia pada sesi itu", k["baris_data"], len(d))
        p.cek(f"koreksi:sesi{k['sesi']}:koneksi", "label koneksi yang tercatat pada baris itu",
              k["koneksi_tercatat"] if d else "-",
              "|".join(sorted({b.cat.get("koneksi", "") for b in d})) or "-")

    # dibuang.csv (K39 nomor 12): baris yang dibuang tidak ada di data; penggantinya ada.
    p.cek("dibuang:baris", "baris di dibuang.csv", 1, len(dibuang))
    for i, x in enumerate(dibuang, 1):
        daftar = data.get(("sepolia", x["varian"]), [])
        p.cek(f"dibuang:{i}:hash", "hash transaksi yang dibuang ada di data", "tidak",
              "ya" if x["hash"] in {b.cat.get("tx") for b in daftar} else "tidak")
        p.cek(f"dibuang:{i}:pengganti", "ulangan pengganti D1 resmi pada sel dan nomor yang sama", 1,
              sum(1 for b in daftar if b.kode == "D1" and b.sel == x["sel"] and str(b.nomor) == x["nomor"]
                  and b.kedudukan == "resmi"))

    gagal = p.gagal()
    if gagal:
        raise Berhenti(f"{len(gagal)} butir pemeriksaan tidak sesuai")
    return {"data": data, "aturan": aturan, "koreksi": koreksi, "dibuang": dibuang,
            "masukan": masukan, "periksa": p}


def rentang(nomor):
    """[1, 2, 3, 5] -> '1-3|5'."""
    if not nomor:
        return "-"
    bagian, awal, akhir = [], nomor[0], nomor[0]
    for n in nomor[1:]:
        if n == akhir + 1:
            akhir = n
            continue
        bagian.append(f"{awal}-{akhir}" if akhir > awal else str(awal))
        awal = akhir = n
    bagian.append(f"{awal}-{akhir}" if akhir > awal else str(awal))
    return "|".join(bagian)


def tabel_kelompok(data):
    g = defaultdict(list)
    for (s, v), daftar in data.items():
        for b in daftar:
            g[(s, v, b.kode, b.sel, b.kedudukan)].append(b)
    baris = []
    for (s, v, kode, sel, ked) in sorted(g, key=lambda k: (SUMBER.index(k[0]), k[1], urut_kode(k[2]),
                                                           kunci_sel(k[3]), k[4])):
        d = g[(s, v, kode, sel, ked)]
        nomor = sorted(b.nomor for b in d if not b.pemanasan)
        sesi = sorted({b.sesi for b in d}, key=lambda t: (len(t), t))
        baris.append([s, v, kode, sel, ked, len(d), sum(1 for b in d if b.pemanasan), len(nomor),
                      rentang(nomor), "|".join(sesi)])
    return baris


def tulis_csv(rel, kepala, isi):
    p = jalur(rel)
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)  # akhir baris CRLF
        w.writerow(kepala)
        w.writerows(isi)
    return hashlib.sha256(p.read_bytes()).hexdigest()


def main():
    print("AN1 Tahap 7 (K41): pemilihan data dan pemeriksaan jumlah")
    print(f"Python {platform.python_version()} ({sys.platform})")
    p = Pemeriksaan()
    try:
        hasil = muat(p)
    except Berhenti as e:
        for b in p.gagal():
            print(f"TIDAK SESUAI  {b[0]}  harapan={b[2]}  hasil={b[3]}")
        print(f"BERHENTI: {e}. Keluaran tidak ditulis (kode keluar 1).")
        return 1
    data = hasil["data"]
    print(f"Pemeriksaan: {len(p.butir)} butir, semuanya sesuai.")
    print("Data sesudah pengecualian (baris/kelompok):")
    for s in SUMBER:
        isi = []
        for v in VARIAN:
            pakai = [b for b in data[(s, v)] if b.kedudukan in ("resmi", "pendukung")]
            isi.append(f"V{v} {len(pakai):>4}/{len(kelompokkan(pakai)):<2}")
        print(f"  {s:<11} " + "  ".join(isi).rstrip())
    keluaran = [
        (f"{DIR_KELUAR}/an1_masukan.csv", ["berkas", "bita", "baris_data", "sha256_isi_lf"],
         [list(m) for m in hasil["masukan"]]),
        (f"{DIR_KELUAR}/an1_pemeriksaan.csv", ["butir", "uraian", "harapan", "hasil", "status"],
         [list(b) + ["sesuai" if b[2] == b[3] else "TIDAK SESUAI"] for b in p.butir]),
        (f"{DIR_KELUAR}/an1_kelompok.csv", ["sumber", "varian", "kode_metrik", "sel", "kedudukan",
                                            "baris", "pemanasan", "ulangan", "nomor_ulangan", "sesi"],
         tabel_kelompok(data)),
    ]
    print("Keluaran (SHA-256 berkas):")
    for rel, kepala, isi in keluaran:
        print(f"  {rel:<36} {tulis_csv(rel, kepala, isi)}")
    print("SELESAI: kode keluar 0.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
