# -*- coding: utf-8 -*-
r"""AN2 Tahap 7 (K41): statistik per sel dari data resmi.

Baca saja: data dimuat lewat an1.muat() (pemilihan dan pemeriksaan AN1); keluaran hanya
ke results/analisis/. Jalankan dari folder sistem:

    py -3.12 analisis\an2.py

Pustaka bawaan Python saja; berjalan pada Python 3.10 sampai 3.13. Perhitungan memakai
pecahan eksak (fractions) dan akar Decimal 50 digit, sehingga hasilnya sama pada setiap
versi Python.

Isi (Rancangan AN2; K40 keputusan kelima; K41 keputusan pertama dan kedua; tambahan v61):
- Gas (M2, M3, D1, D2): rata-rata, simpangan baku sampel (pembagi n - 1), n, jumlah ulangan
  nol > 0, dan pelengkap rata-rata ulangan tanpa nol beserta n-nya untuk sel yang memuat
  nol > 0. Kunci nol yang tidak tercatat berarti tidak berlaku (D2 Varian 1, M3, Varian 3).
- D1 r = 0 (T2): kelima ukuran berkas digabung bila nilai ulangan tanpa nol hanya berbeda
  kelipatan 12 gas (selisih biaya satu bita calldata bukan nol dan nol, 16 - 4). Bila
  tidak, tidak digabung dan dilaporkan.
- D3, D4, D5: rata-rata dan simpangan baku; bila semua ulangan sama, ditandai nilai tetap.
- Latensi (M4, M5, M6, D6, D7): rata-rata, simpangan baku, median, Q1, Q3 (metode inclusive,
  tipe 7, sama dengan statistics.quantiles(method='inclusive') dan QUARTILE.INC), nilai
  terkecil dan terbesar; pencilan tidak dibuang. Pelengkap P-3 untuk D6, D7, M4: nilai
  dikurangi rpc_ms. Sel yang memuat baris rpc_429 juga dihitung tanpa baris itu.
- Box plot (K41 tambahan versi 62): IQR = Q3 - Q1; batas 1,5 x IQR; whisker = data terjauh
  di dalam batas; titik di luar batas dicatat sebagai pencilan (tidak dibuang), beserta nomor
  ulangannya untuk versi total. Angka ini dihitung di sini agar skrip gambar tidak menghitung.
CSV memuat angka dengan 6 desimal (titik desimal). an2_tabel.md memuat format naskah:
bilangan bulat untuk gas, bita, dan operasi; ms satu desimal; simpangan baku sepresisi
rata-ratanya; pembulatan setengah ke atas; koma desimal dan titik ribuan.
"""
import csv
import hashlib
import sys
from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal, localcontext
from fractions import Fraction
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import an1  # noqa: E402

KODE_GAS = ("M2", "M3", "D1", "D2")
KODE_HITUNG = ("D3", "D4", "D5")
SEL_D1_R0 = ("d1:10KB:r0", "d1:100KB:r0", "d1:1MB:r0", "d1:5MB:r0", "d1:10MB:r0")
SEL_D1_GABUNG = "d1:r0"
CALLDATA = 12  # gas: 16 per bita calldata bukan nol dikurangi 4 per bita nol
# nol berlaku (FAKTA, klien6.js): bungkusan ECIES ditulis pada D1 dan M2 Varian 1-2, serta D2
# Varian 2 (Varian 1 memakai kunci lama untuk versi baru, K2). M3 dan Varian 3 tanpa bungkusan.
NOL_BERLAKU = {("1", "M2"), ("1", "D1"), ("2", "M2"), ("2", "D1"), ("2", "D2")}
HARAPAN_N = {"D2": 10}  # selain itu 30; D1 gabungan 150
KODE_LATENSI = ("M4", "M5", "M6", "D6", "D7")
KODE_P3 = ("M4", "D6", "D7")  # latensi yang memuat pembacaan rantai oleh klien (rpc_ms)
SEL_LATENSI = {"1": 17, "2": 17, "3": 26}  # D6 8, M4 5, D7 4; Varian 3 juga M5 4, M6 5
BARIS_429 = 1  # Serah Terima Sistem D 5.3: satu baris pada data resmi (D7 Varian 2 n = 10)


# ---------------------------------------------------------------- angka eksak dan format
def pecahan(teks):
    return Fraction(teks)


def rerata(x):
    return sum(x, Fraction(0)) / len(x)


def ke_desimal(v):
    if isinstance(v, Decimal):
        return v
    v = Fraction(v)
    with localcontext() as c:
        c.prec = 50
        return Decimal(v.numerator) / Decimal(v.denominator)


def sd_sampel(x):
    m = rerata(x)
    var = sum(((a - m) ** 2 for a in x), Fraction(0)) / (len(x) - 1)
    with localcontext() as c:
        c.prec = 50
        return ke_desimal(var).sqrt()


def bulatkan(v, desimal):
    with localcontext() as c:
        c.prec = 50
        d = ke_desimal(v).quantize(Decimal(1).scaleb(-desimal), rounding=ROUND_HALF_UP)
    return d if d != 0 else abs(d)


def csv_angka(v):
    return "" if v is None else str(bulatkan(v, 6))


def angka_id(v, desimal=0):
    """Format naskah: titik ribuan, koma desimal, tanda minus tipografis."""
    s = format(bulatkan(v, desimal), f",.{desimal}f")
    return s.replace(",", "\x00").replace(".", ",").replace("\x00", ".").replace("-", "−")


# ---------------------------------------------------------------- data
def baris_resmi(data):
    """Baris resmi tanpa pemanasan (sepolia dan sepolia-d7)."""
    return [b for (s, v), d in data.items() if s != "osaka" for b in d
            if b.kedudukan == "resmi" and not b.pemanasan]


def nilai_bulat(b):
    try:
        return int(b.kolom["nilai"])
    except ValueError:
        raise an1.Berhenti(f"nilai bukan bilangan bulat: {b.berkas} baris data {b.no}") from None


def sesi_dari(daftar):
    return "|".join(sorted({b.sesi for b in daftar}, key=int))


def ringkas(daftar, kode, varian):
    """Statistik satu sel. nol hanya untuk kode gas yang memang menulis bungkusan."""
    x = [nilai_bulat(b) for b in daftar]
    hasil = {"n": len(x), "rerata": rerata(x), "sd": sd_sampel(x), "min": min(x), "maks": max(x),
             "tetap": min(x) == max(x), "sesi": sesi_dari(daftar), "nol_berlaku": None,
             "ulangan_nol": None, "rerata_tanpa_nol": None, "n_tanpa_nol": None}
    if kode in KODE_GAS:
        tercatat = [b.cat.get("nol") is not None for b in daftar]
        berlaku = (varian, kode) in NOL_BERLAKU
        if tercatat != [berlaku] * len(daftar):
            raise an1.Berhenti(f"kunci nol tidak sesuai harapan pada {kode} Varian {varian} {daftar[0].sel}")
        hasil["nol_berlaku"] = berlaku
        if berlaku:
            nol = [int(b.cat["nol"]) for b in daftar]
            hasil["ulangan_nol"] = sum(1 for z in nol if z > 0)
            if hasil["ulangan_nol"]:
                bersih = [a for a, z in zip(x, nol) if z == 0]
                hasil["rerata_tanpa_nol"], hasil["n_tanpa_nol"] = rerata(bersih), len(bersih)
    return hasil


def periksa_t2(baris, varian):
    """T2: nilai D1 r = 0 tanpa nol dari kelima ukuran hanya berbeda kelipatan 12 gas."""
    per_ukuran, bersih_semua = [], []
    for sel in SEL_D1_R0:
        d = [b for b in baris if b.varian == varian and b.kode == "D1" and b.sel == sel]
        bersih = [nilai_bulat(b) for b in d if int(b.cat.get("nol") or 0) == 0]
        bersih_semua += bersih
        per_ukuran.append((sel, ringkas(d, "D1", varian), rerata(bersih), len(bersih)))
    residu = sorted({a % CALLDATA for a in bersih_semua})
    r_bersih = [u[2] for u in per_ukuran]
    return per_ukuran, residu, len(residu) == 1, max(r_bersih) - min(r_bersih)


def pecahan_dari(b, kunci=None):
    teks = b.kolom["nilai"] if kunci is None else b.cat.get(kunci)
    try:
        return Fraction(teks)
    except (TypeError, ValueError, ZeroDivisionError):
        raise an1.Berhenti(f"{kunci or 'nilai'} tidak terbaca: {b.berkas} baris data {b.no}") from None


def kuantil(x, p):
    """Kuantil tipe 7 (inclusive) atas daftar terurut: h = (N - 1) p, interpolasi linear."""
    h = (len(x) - 1) * p
    j = h.numerator // h.denominator
    g = h - j
    return x[j] + g * (x[j + 1] - x[j]) if g else x[j]


def ringkas_latensi(nilai):
    x = sorted(nilai)
    r = {"n": len(x), "rerata": rerata(x), "sd": sd_sampel(x), "median": kuantil(x, Fraction(1, 2)),
         "q1": kuantil(x, Fraction(1, 4)), "q3": kuantil(x, Fraction(3, 4)), "min": x[0], "maks": x[-1]}
    r["iqr"] = r["q3"] - r["q1"]
    r["batas_bawah"], r["batas_atas"] = r["q1"] - Fraction(3, 2) * r["iqr"], r["q3"] + Fraction(3, 2) * r["iqr"]
    r["whisker_bawah"] = min(a for a in x if a >= r["batas_bawah"])
    r["whisker_atas"] = max(a for a in x if a <= r["batas_atas"])
    r["n_pencilan"] = sum(1 for a in x if a < r["batas_bawah"] or a > r["batas_atas"])
    return r


def pencilan(daftar, r):
    """(nomor ulangan, nilai, posisi) untuk titik di luar batas 1,5 x IQR, versi total."""
    out = []
    for b in sorted(daftar, key=lambda b: b.nomor):
        a = pecahan_dari(b)
        if a < r["batas_bawah"] or a > r["batas_atas"]:
            out.append((b.nomor, a, "bawah" if a < r["batas_bawah"] else "atas"))
    return out


def hitung_latensi(baris, p):
    hasil, n429 = [], 0
    for v in an1.VARIAN:
        g = defaultdict(list)
        for b in baris:
            if b.varian == v and b.kode in KODE_LATENSI:
                g[(b.kode, b.sel)].append(b)
        for (kode, sel), d in sorted(g.items(), key=lambda k: (an1.urut_kode(k[0][0]), an1.kunci_sel(k[0][1]))):
            p.cek(f"n:V{v}:{kode}:{sel}", "jumlah ulangan dalam sel", 30, len(d))
            kena = [b for b in d if int(b.cat.get("rpc_429") or 0) > 0]
            n429 += len(kena)
            versi = [("total", d)] + ([("total_tanpa_429", [b for b in d if b not in kena])] if kena else [])
            for nama, dd in versi:
                r = ringkas_latensi([pecahan_dari(b) for b in dd])
                if nama == "total":
                    r["pencilan"] = pencilan(dd, r)
                    p.cek(f"pencilan:V{v}:{kode}:{sel}", "jumlah pencilan sama dengan daftar bernomor",
                          r["n_pencilan"], len(r["pencilan"]))
                hasil.append((v, kode, sel, sesi_dari(d), nama, len(kena), r))
                if kode in KODE_P3:
                    sisa = [pecahan_dari(b) - pecahan_dari(b, "rpc_ms") for b in dd]
                    p.cek(f"p3_positif:V{v}:{kode}:{sel}:{nama}", "nilai tanpa rpc_ms yang tidak positif", 0,
                          sum(1 for x in sisa if x <= 0))
                    hasil.append((v, kode, sel, sesi_dari(d), nama.replace("total", "tanpa_rpc"), len(kena),
                                  ringkas_latensi(sisa)))
        p.cek(f"sel_latensi:V{v}", "jumlah sel latensi", SEL_LATENSI[v], len(g))
    p.cek("rpc_429:baris", "baris resmi latensi yang memuat rpc_429", BARIS_429, n429)
    return hasil


def hitung(data, p):
    baris = baris_resmi(data)
    sel_gas, sel_hitung, t2 = [], [], {}
    for v in an1.VARIAN:
        bv = [b for b in baris if b.varian == v and b.sumber == "sepolia"]
        t2[v] = periksa_t2(bv, v)
        gabung = t2[v][2]
        g = defaultdict(list)
        for b in bv:
            if b.kode in KODE_GAS + KODE_HITUNG:
                sel = SEL_D1_GABUNG if (gabung and b.kode == "D1" and b.sel in SEL_D1_R0) else b.sel
                g[(b.kode, sel)].append(b)
        for (kode, sel), d in sorted(g.items(), key=lambda k: (an1.urut_kode(k[0][0]), an1.kunci_sel(k[0][1]))):
            r = ringkas(d, kode, v)
            n_harap = 150 if sel == SEL_D1_GABUNG else HARAPAN_N.get(kode, 30)
            p.cek(f"n:V{v}:{kode}:{sel}", "jumlah ulangan dalam sel", n_harap, r["n"])
            (sel_gas if kode in KODE_GAS else sel_hitung).append((v, kode, sel, r))
        p.cek(f"sel_gas:V{v}", "jumlah sel gas (M2 4, M3 4, D1 4 atau 8, D2 4)", 16 if gabung else 20,
              sum(1 for x in sel_gas if x[0] == v))
        p.cek(f"sel_hitung:V{v}", "jumlah sel bita dan operasi (D3 8, D4 8, D5 4)", 20,
              sum(1 for x in sel_hitung if x[0] == v))
    return sel_gas, sel_hitung, t2, hitung_latensi(baris, p)


# ---------------------------------------------------------------- keluaran
def label_sel(sel):
    bagian = sel.split(":")
    out = []
    for t in bagian[1:]:
        if t[:1] in ("n", "r") and t[1:].isdigit():
            out.append(f"*{t[0]}* = {t[1:]}")
        else:
            out.append(t.replace("KB", " KB").replace("MB", " MB"))
    teks = ", ".join(out)
    return teks + " (5 ukuran)" if sel == SEL_D1_GABUNG else teks


def tulis_csv(rel, kepala, isi):
    p = an1.jalur(rel)
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(kepala)
        w.writerows(isi)
    return rel


def baris_csv(v, kode, sel, r):
    nol = "" if r["nol_berlaku"] is None else ("tidak berlaku" if not r["nol_berlaku"] else r["ulangan_nol"])
    return [v, kode, sel, an1.SATUAN[kode], r["sesi"], r["n"], csv_angka(r["rerata"]), csv_angka(r["sd"]),
            r["min"], r["maks"], "ya" if r["tetap"] else "tidak", nol, csv_angka(r["rerata_tanpa_nol"]),
            "" if r["n_tanpa_nol"] is None else r["n_tanpa_nol"]]


KEPALA_SEL = ["varian", "kode_metrik", "sel", "satuan", "sesi", "n", "rerata", "sd", "min", "maks",
              "nilai_tetap", "ulangan_nol", "rerata_tanpa_nol", "n_tanpa_nol"]


JUDUL_LAT = {"M4": "M4 — latensi menyeluruh", "M5": "M5 — durasi pembuatan kunci re-enkripsi",
             "M6": "M6 — durasi transformasi *ciphertext* oleh *proxy*", "D6": "D6 — latensi sisi klien saat pendaftaran",
             "D7": "D7 — latensi sisi klien saat pemberian izin (sesi 8)"}
NAMA_VERSI = {"total": "total", "total_tanpa_429": "total, tanpa baris 429", "tanpa_rpc": "P-3",
              "tanpa_rpc_tanpa_429": "P-3, tanpa baris 429"}


def blok_latensi(lat, versi, kode_list):
    L, per = [], defaultdict(dict)
    for v, kode, sel, sesi, nama, n429, r in lat:
        if nama == versi and kode in kode_list:
            per[(kode, sel)][v] = (sesi, r)
    for kode in kode_list:
        sel_k = [k for k in per if k[0] == kode]
        var = [v for v in an1.VARIAN if any(v in per[k] for k in sel_k)]
        L += ["", f"### {JUDUL_LAT[kode]}", "", "| Sel | Sesi | *n* | " + " | ".join(f"Varian {v}" for v in var) + " |",
              "|---|---|---|" + "---|" * len(var)]
        for k in sel_k:
            sesi = "; ".join(sorted({per[k][v][0] for v in per[k]}))
            n = "; ".join(sorted({str(per[k][v][1]["n"]) for v in per[k]}))
            L.append(f"| {label_sel(k[1])} | {sesi} | {n} | " + " | ".join(
                f"{angka_id(per[k][v][1]['rerata'], 1)} ± {angka_id(per[k][v][1]['sd'], 1)}" for v in var) + " |")
        L += ["", "| Sel | " + " | ".join(f"Median [Q1; Q3] Varian {v}" for v in var) + " |", "|---|" + "---|" * len(var)]
        for k in sel_k:
            L.append(f"| {label_sel(k[1])} | " + " | ".join(
                f"{angka_id(per[k][v][1]['median'], 1)} [{angka_id(per[k][v][1]['q1'], 1)}; "
                f"{angka_id(per[k][v][1]['q3'], 1)}]" for v in var) + " |")
    return L


def md_latensi(lat):
    L = ["", "## Latensi per sel (ms)", "",
         "Rata-rata ± simpangan baku; median [Q1; Q3] metode *inclusive* (tipe 7). Pencilan tidak dibuang. "
         "Angka mutlak latensi bergantung pada lingkungan pengukuran, sehingga kesimpulan bertumpu pada perbandingan "
         "antarvarian di dalam satu sesi (K40 tambahan versi 59). D7 hanya dibandingkan di dalam sesi 8; "
         "M5 *n* = 100 diukur di sesi 7, terpisah dari *n* = 1–50 di sesi 4 (K41, T4)."]
    L += blok_latensi(lat, "total", ("M4", "M5", "M6", "D6", "D7"))
    L += ["", "## Pelengkap P-3: latensi tanpa porsi pembacaan rantai oleh klien (ms)", "",
          "Nilai setiap ulangan dikurangi `rpc_ms`. Pada Varian 3, nilai ini masih memuat empat pembacaan rantai oleh "
          "*proxy* (`rpc_proxy`); keterbatasan ini dinyatakan (Rancangan AN2 nomor 4)."]
    L += blok_latensi(lat, "tanpa_rpc", ("M4", "D6", "D7"))
    L += ["", "## Sel yang memuat baris `rpc_429` (K40 keputusan kelima)", "",
          "| Kode | Sel | Varian | Versi | Baris 429 di sel | *n* | Rata-rata ± SD | Median [Q1; Q3] |",
          "|---|---|---|---|---|---|---|---|"]
    for v, kode, sel, sesi, nama, n429, r in lat:
        if n429:
            L.append(f"| {kode} | {label_sel(sel)} | {v} | {NAMA_VERSI[nama]} | {n429} | {r['n']} | "
                     f"{angka_id(r['rerata'], 1)} ± {angka_id(r['sd'], 1)} | {angka_id(r['median'], 1)} "
                     f"[{angka_id(r['q1'], 1)}; {angka_id(r['q3'], 1)}] |")
    L += ["", "## Pencilan menurut aturan box plot (versi total; K41 tambahan versi 62)", "",
          "Titik di luar Q1 − 1,5 × IQR atau Q3 + 1,5 × IQR. Tidak dibuang; ditampilkan di box plot dan dipakai "
          "untuk menunjuk ulangan yang menarik rata-rata.", "",
          "| Kode | Sel | Varian | Jumlah | Ulangan: nilai (ms) |", "|---|---|---|---|---|"]
    for v, kode, sel, sesi, nama, n429, r in sorted(lat, key=lambda x: (an1.urut_kode(x[1]), an1.kunci_sel(x[2]), x[0])):
        if nama == "total" and r["pencilan"]:
            L.append(f"| {kode} | {label_sel(sel)} | {v} | {len(r['pencilan'])} | "
                     + "; ".join(f"{no}: {angka_id(a, 1)}" for no, a, pos in r["pencilan"]) + " |")
    L += ["", "## Nilai terkecil dan terbesar (lampiran; versi total)", "",
          "| Kode | Sel | Varian | Terkecil | Terbesar |", "|---|---|---|---|---|"]
    for v, kode, sel, sesi, nama, n429, r in sorted(lat, key=lambda x: (an1.urut_kode(x[1]), an1.kunci_sel(x[2]), x[0])):
        if nama == "total":
            L.append(f"| {kode} | {label_sel(sel)} | {v} | {angka_id(r['min'], 1)} | {angka_id(r['maks'], 1)} |")
    return L


def tabel_md(sel_gas, sel_hitung, t2, lat):
    L = ["# AN2 — statistik per sel (data resmi)", "",
         "Dihasilkan `analisis/an2.py` (Tahap 7, K41). Rata-rata ± simpangan baku sampel (pembagi *n* − 1); "
         "pembulatan setengah ke atas; tanpa uji inferensial.", ""]
    per = defaultdict(dict)
    for v, kode, sel, r in sel_gas:
        per[(kode, sel)][v] = r
    L += ["## Gas per sel (Sepolia)", "", "Satuan gas. Angka utama memakai seluruh ulangan (K40 keputusan kelima).", "",
          "| Kode | Sel | *n* | Varian 1 | Varian 2 | Varian 3 |", "|---|---|---|---|---|---|"]
    for (kode, sel), rv in per.items():
        n = "; ".join(sorted({str(r["n"]) for r in rv.values()}))
        isi = [f"{angka_id(rv[v]['rerata'])} ± {angka_id(rv[v]['sd'])}" if v in rv else "—" for v in an1.VARIAN]
        L.append(f"| {kode} | {label_sel(sel)} | {n} | " + " | ".join(isi) + " |")
    L += ["", "## Ulangan `nol` dan pelengkap (K41 keputusan kedua)", "",
          "Pelengkap: rata-rata ulangan tanpa bungkusan berakhiran `0x00`, beserta *n*-nya. "
          "`nol` tidak berlaku pada M3, D2 Varian 1, dan seluruh Varian 3.", "",
          "| Kode | Sel | Varian | Ulangan `nol` > 0 | Rata-rata tanpa `nol` (*n*) |", "|---|---|---|---|---|"]
    for v, kode, sel, r in sorted(sel_gas, key=lambda x: (an1.urut_kode(x[1]), an1.kunci_sel(x[2]), x[0])):
        if r["ulangan_nol"]:
            L.append(f"| {kode} | {label_sel(sel)} | {v} | {r['ulangan_nol']} | "
                     f"{angka_id(r['rerata_tanpa_nol'])} ({r['n_tanpa_nol']}) |")
    per = defaultdict(dict)
    for v, kode, sel, r in sel_hitung:
        per[(kode, sel)][v] = r
    L += ["", "## Bita dan operasi (D3, D4, D5)", "",
          "\"tetap\": nilai sama pada seluruh ulangan sel itu.", "",
          "| Kode | Sel | *n* | Varian 1 | Varian 2 | Varian 3 |", "|---|---|---|---|---|---|"]
    for (kode, sel), rv in per.items():
        n = "; ".join(sorted({str(r["n"]) for r in rv.values()}))
        isi = []
        for v in an1.VARIAN:
            r = rv[v]
            isi.append(f"{angka_id(r['rerata'])} (tetap)" if r["tetap"] else f"{angka_id(r['rerata'])} ± {angka_id(r['sd'])}")
        L.append(f"| {kode} | {label_sel(sel)} | {n} | " + " | ".join(isi) + " |")
    L += md_latensi(lat)
    L += ["", "## Pemeriksaan T2: D1 *r* = 0 per ukuran berkas (K41 keputusan pertama)", "",
          "Syarat: nilai ulangan tanpa `nol` dari kelima ukuran hanya berbeda kelipatan 12 gas.", "",
          "| Varian | Ukuran | *n* | Ulangan `nol` > 0 | Rata-rata | Rata-rata tanpa `nol` (*n*) |", "|---|---|---|---|---|---|"]
    for v in an1.VARIAN:
        per_ukuran, residu, ok, rentang = t2[v]
        for sel, r, rb, nb in per_ukuran:
            nol = "tidak berlaku" if not r["nol_berlaku"] else str(r["ulangan_nol"])
            L.append(f"| {v} | {label_sel(sel).split(',')[0]} | {r['n']} | {nol} | {angka_id(r['rerata'], 1)} | "
                     f"{angka_id(rb, 1)} ({nb}) |")
    L += ["", "| Varian | Residu mod 12 | Selisih rata-rata tanpa `nol` antarukuran (gas) | Syarat | Keputusan |",
          "|---|---|---|---|---|"]
    for v in an1.VARIAN:
        per_ukuran, residu, ok, rentang = t2[v]
        L.append(f"| {v} | {', '.join(map(str, residu))} | {angka_id(rentang, 1)} | "
                 f"{'terpenuhi' if ok else 'TIDAK terpenuhi'} | {'digabung (150 ulangan)' if ok else 'tidak digabung'} |")
    return "\n".join(L) + "\n"


def main():
    print("AN2 Tahap 7 (K41): statistik per sel (gas, hitungan, latensi)")
    p = an1.Pemeriksaan()
    try:
        hasil = an1.muat()
        sel_gas, sel_hitung, t2, lat = hitung(hasil["data"], p)
        if p.gagal():
            raise an1.Berhenti(f"{len(p.gagal())} butir pemeriksaan AN2 tidak sesuai")
    except an1.Berhenti as e:
        for b in p.gagal():
            print(f"TIDAK SESUAI  {b[0]}  harapan={b[2]}  hasil={b[3]}")
        print(f"BERHENTI: {e}. Keluaran tidak ditulis (kode keluar 1).")
        return 1
    D = an1.DIR_KELUAR
    t2_isi = []
    for v in an1.VARIAN:
        per_ukuran, residu, ok, rentang = t2[v]
        for sel, r, rb, nb in per_ukuran:
            nol = "tidak berlaku" if not r["nol_berlaku"] else r["ulangan_nol"]
            t2_isi.append([v, sel, r["n"], nol, csv_angka(r["rerata"]), csv_angka(rb), nb,
                           "|".join(map(str, residu)), csv_angka(rentang), "ya" if ok else "tidak"])
    keluaran = [
        tulis_csv(f"{D}/an2_gas.csv", KEPALA_SEL, [baris_csv(*x) for x in sel_gas]),
        tulis_csv(f"{D}/an2_hitungan.csv", KEPALA_SEL, [baris_csv(*x) for x in sel_hitung]),
        tulis_csv(f"{D}/an2_latensi.csv", ["varian", "kode_metrik", "sel", "satuan", "sesi", "versi", "baris_429", "n",
                                           "rerata", "sd", "median", "q1", "q3", "min", "maks", "iqr", "batas_bawah",
                                           "batas_atas", "whisker_bawah", "whisker_atas", "n_pencilan"],
                  [[v, kode, sel, "ms", sesi, nama, n429, r["n"]] + [csv_angka(r[k]) for k in
                   ("rerata", "sd", "median", "q1", "q3", "min", "maks", "iqr", "batas_bawah", "batas_atas",
                    "whisker_bawah", "whisker_atas")] + [r["n_pencilan"]] for v, kode, sel, sesi, nama, n429, r in lat]),
        tulis_csv(f"{D}/an2_pencilan.csv", ["varian", "kode_metrik", "sel", "nomor_pengulangan", "nilai", "posisi"],
                  [[v, kode, sel, no, csv_angka(a), pos] for v, kode, sel, sesi, nama, n429, r in lat
                   if nama == "total" for no, a, pos in r["pencilan"]]),
        tulis_csv(f"{D}/an2_t2_d1r0.csv", ["varian", "sel", "n", "ulangan_nol", "rerata", "rerata_tanpa_nol",
                                           "n_tanpa_nol", "residu_mod12_varian", "selisih_rerata_tanpa_nol_varian",
                                           "digabung"], t2_isi),
        tulis_csv(f"{D}/an2_pemeriksaan.csv", ["butir", "uraian", "harapan", "hasil", "status"],
                  [list(b) + ["sesuai" if b[2] == b[3] else "TIDAK SESUAI"] for b in p.butir]),
    ]
    md = an1.jalur(f"{D}/an2_tabel.md")
    with open(md, "w", encoding="utf-8", newline="\r\n") as fh:
        fh.write(tabel_md(sel_gas, sel_hitung, t2, lat))
    keluaran.append(f"{D}/an2_tabel.md")
    print(f"Pemeriksaan AN2: {len(p.butir)} butir, semuanya sesuai.")
    for v in an1.VARIAN:
        print(f"  T2 Varian {v}: syarat {'terpenuhi, D1 r=0 digabung' if t2[v][2] else 'TIDAK terpenuhi, tidak digabung'}")
    print("Keluaran (SHA-256 berkas):")
    for rel in keluaran:
        print(f"  {rel:<36} {hashlib.sha256(an1.jalur(rel).read_bytes()).hexdigest()}")
    print("SELESAI: kode keluar 0.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
