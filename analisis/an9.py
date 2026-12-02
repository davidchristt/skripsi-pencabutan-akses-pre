# -*- coding: utf-8 -*-
r"""AN9 Tahap 7 (K41): perbandingan dengan penelitian terdahulu.

Baca saja: results/analisis/an2_gas.csv, an4_garis.csv (commit 4270d9e), an6_skenario.csv, an6_m7.csv
(commit 3a06888); data pengukuran lewat an1.muat() (osaka sebagai data pendukung, sepolia untuk D1 dan
median M2); results/tahap6/pasca-pengukuran/perkiraan_batas.csv (commit 6180b30); serta ukur6.js (commit
9415395) dan rencana6.js (commit 0920c75) untuk arti kolom jumlah_berkas_pasien pada D1; persiapan.csv osaka
(commit e9d5a69) dan Sepolia (commit be91204) untuk pola berkas pertama-berikutnya (K42 keputusan ketiga).
Sidik isi (CRLF
dinormalkan ke LF) dicocokkan lebih dahulu. Klaim proposal dan bukti halamannya dibaca dari
analisis/an9_data.py; berkas makalah tidak dibaca skrip ini. Jalankan dari folder sistem:

    py -3.12 analisis\an9.py

Pustaka bawaan Python saja; Python 3.10 sampai 3.13; keluaran tanpa waktu jalan.

Isi (Rancangan AN9; K41; K40 keputusan kedua dan ketiga; K24 alasan 4; K32; proposal hal. 50 dan 80):
1. Verifikasi 25 klaim proposal tentang penelitian terdahulu: status dan bukti halaman.
2. Perbandingan kualitatif menurut tiga aspek proposal hal. 80.
3. Pembanding Romel dengan data osaka: pencabutan, pemberian izin sebagai pola, Sepolia terhadap osaka.
4. Pola M6 terhadap ukuran berkas terhadap klaim Rodrigues, tanpa angka Rodrigues (K41 T10).
5. Batas berkas per transaksi menurut perkiraan (K40 keputusan kedua).
6. Pola berkas pertama-berikutnya terhadap addRecord Romel dari data persiapan osaka, data persiapan
   Sepolia sebagai temuan, dan lampiran pemanasan D1 sebagai bukti protokol K24 (K42 keputusan ketiga).
Keluaran: an9_klaim.csv, an9_bukti.csv, an9_kualitatif.csv, an9_kuantitatif.csv, an9_pemanasan.csv,
an9_persiapan.csv, an9_pemeriksaan.csv, an9_tabel.md.
"""
import csv
import hashlib
import io
import platform
import re
import statistics
import sys
from collections import Counter
from fractions import Fraction
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import an1  # noqa: E402
import an2  # noqa: E402
import an3  # noqa: E402
import an9_data as A  # noqa: E402

D = an1.DIR_KELUAR
U = an1.DIR_UKUR
BATAS = "results/tahap6/pasca-pengukuran/perkiraan_batas.csv"
UKUR6 = "blockchain/pengukuran/ukur6.js"
RENCANA6 = "blockchain/pengukuran/rencana6.js"
SIDIK = {  # SHA-256 isi LF; semuanya berkas ter-commit
    f"{D}/an2_gas.csv": "88bb2bf2802e6817f14f5bde8dc0b97794516dc092128ef2b0c4fad91031e46f",
    f"{D}/an4_garis.csv": "7e6c821c8272761b43a56edcd3f7d0831572046b82e533533df4715c16007038",
    f"{D}/an6_skenario.csv": "3e0922ad8cf4076dd60b56e58d5396725f7d29631637ff59456a5bef24b1dc76",
    f"{D}/an6_m7.csv": "c08f5a5ea46a2e73c584dd068d3cf9ef809a6d418e1b94b1a610f67b02825b0c",
    BATAS: "9b34a5b1dfd67aa692ef857c1de831e4648e3a8be32a0965c32fbcc5bf19501a",
    UKUR6: "ad9864f18e703691517814d426b3cd28c41e57d4ddafacfcdd1bc72e78e5e6dc",
    RENCANA6: "38f937dc004cf822f8f4622987047669a8dbe164e5effbbdf2d0d1c5947e56bf",
    f"{U}/osaka/persiapan.csv": "17a326eedc8363c0e0f5d5f03918262b1ee3aff4dd600958f9b421c5c4a8d3d7",  # e9d5a69
    f"{U}/sepolia/persiapan.csv": "b7cd957a6ab3ba4061f4428aaea88d3c404bae6fc6972bf5f9abea8eb930005b",  # be91204
}
SIDIK_DATA = {  # dibaca lewat an1.muat()
    f"{U}/osaka/varian1.csv": "18f8d7b5d83c07d5f485db0fa94f72bf8b01e4a27bd8df16fbc1aa0430c04fbc",
    f"{U}/osaka/varian2.csv": "147035d618aa3b7cded74a864dac43b7c9360657cf5604983f2f4ea044acd6af",
    f"{U}/osaka/varian3.csv": "727321ceb8441160fe79bf492ec6d451caee8500c61c737ee3e9e68be1096ce5",
    f"{U}/sepolia/varian1.csv": "b97318e17a771349d108f4262f70b5b9486c8b87920ad105e82830baffdb6df3",
    f"{U}/sepolia/varian2.csv": "73176b16c976eddbc8caad533e75f97460d3f98c71266b54cf4fc5b3ee3d675c",
    f"{U}/sepolia/varian3.csv": "14ffee7a880527fdaa388c4893ce2b02615b57c708c188f6f1108dad62d60cc4",
}
VARIAN = ("1", "2", "3")
TINGKAT = (1, 10, 50, 100)
F = Fraction
# Romel et al. (2025) Tabel 3, hal. 10 [FAKTA; K40 keputusan ketiga, K24 alasan 1]
ROMEL = {"addRecord (first)": 183742, "addRecord (subsequent)": 166542, "grantPermissionBySig": 78331,
         "revokePermission": 31204}
# Angka K40 keputusan kedua dan ketiga, sebagai penjaga hitungan ulang (dibandingkan sesudah dibulatkan)
K40 = {"M3": ("28.771", "28.793", "28.793"), "M2V3": "48.730", "miring_osaka_V1": "138.899",
       "miring_sepolia_V1": "666.032", "rasio_V1": ("4,23", "4,72", "4,78", "4,79"), "rasio_V3": "2,68",
       "M3_persen": "+4,2", "per_berkas": "4,8", "batas": (211, 210), "gas_batas": ("140,8", "140,2")}
GESER = {"xia": -1, "dub": 649, "romel": 0, "rod": 0, "ettp": 0}  # halaman cetak = halaman PDF + geser
RENTANG = {"xia": (1, 16), "dub": (650, 659), "romel": (1, 14), "rod": (1, 16), "ettp": (1, 24)}
WEB = ("eren", "ett", "ettw", "springer")
NAMA = {"xia": "Xia", "dub": "Dubovitskaya", "romel": "Romel", "rod": "Rodrigues", "eren": "Eren (web)",
        "ett": "Ettaloui (DOAJ)", "ettw": "Ettaloui (cuplikan Wiley)", "ettp": "Ettaloui", "springer": "Springer (web)"}
# Data persiapan (K42 keputusan ketiga): pasien yang memiliki berkas berikutnya pada 10 KB dan r = 0
PERSIAPAN = {"osaka": f"{U}/osaka/persiapan.csv", "sepolia": f"{U}/sepolia/persiapan.csv"}
PASIEN_P = ("account1", "pasien-m2-n10", "pasien-m2-n50")
STUDI = ("Xia et al. (2017)", "Dubovitskaya et al. (2017)", "Romel et al. (2025)", "Rodrigues et al. (2023)")
INI = "Penelitian ini"
ASPEK = (("mekanisme", "Mekanisme pencabutan akses"), ("keamanan", "Cakupan evaluasi keamanan"),
         ("data", "Ketersediaan data pengukuran"))
# Hasil angka Rodrigues hal. 12-13 (ms); tidak boleh muncul di keluaran (K41 T10)
RODRIGUES_ANGKA = r"(?<![\d.,])(1\.?154|3\.?870|2\.?715|869|188|903|2\.?529|1\.?245|2\.?877|342|348)(?![\d.,])"


def A0(v):
    return an2.angka_id(v, 0)


def baca_teks(rel, p):
    b = an1.jalur(rel).read_bytes()
    p.wajib(f"sidik:{rel}", "isi sama dengan berkas ter-commit", SIDIK[rel],
            hashlib.sha256(b.replace(b"\r\n", b"\n")).hexdigest())
    return b.decode("utf-8").replace("\r\n", "\n")


def baris(teks):
    return list(csv.DictReader(io.StringIO(teks, newline="")))


def statistik(daftar):
    x = [F(b.kolom["nilai"]) for b in daftar]
    return {"rerata": an2.rerata(x), "sd": an2.sd_sampel(x), "n": len(x), "median": F(statistics.median(x)),
            "min": min(x), "maks": max(x)}


# ---------------------------------------------------------------- 1. klaim dan bukti
def klaim(p):
    kode = [k[0] for k in A.KLAIM]
    p.wajib("klaim:kode", "25 klaim, kode K01-K25 berurutan", ",".join(f"K{i:02d}" for i in range(1, 26)),
            ",".join(kode))
    p.wajib("klaim:status", "setiap status termasuk enam status yang dipakai", "ya",
            "ya" if all(k[5] in A.STATUS for k in A.KLAIM) else "tidak")
    p.wajib("klaim:bukti", "setiap klaim tentang penelitian terdahulu memiliki bukti", "ya",
            "ya" if all(k[7] or k[1] == INI for k in A.KLAIM) else "tidak")
    sumber = {s[0] for s in A.SUMBER}
    rows, bukti = [], []
    for k in A.KLAIM:
        ringkas = []
        for i, (src, hal, pdf, kut) in enumerate(k[7], 1):
            bukti.append([k[0], i, src, hal, pdf, kut])
            t = f"{NAMA[src]} hal. {hal}" if hal not in ("-", "abstrak") else NAMA[src]
            if t not in ringkas:
                ringkas.append(t)
        rows.append([k[0], k[1], k[2], k[3], k[4], k[5], "; ".join(ringkas), k[6]])
    q = []
    for i, x in enumerate(A.KUALITATIF, 1):
        for j, (src, hal, pdf, kut) in enumerate(x[3], 1):
            bukti.append([f"Q{i:02d}", j, src, hal, pdf, kut])
        q.append([f"Q{i:02d}", x[0], x[1], x[2], "; ".join(dict.fromkeys(
            f"{NAMA[b[0]]} hal. {b[1]}" for b in x[3]))])
    salah = [f"{b[0]}.{b[1]}" for b in bukti if b[2] not in sumber
             or (b[2] in GESER and (str(b[4] + GESER[b[2]]) != b[3]
                                    or not RENTANG[b[2]][0] <= int(b[3]) <= RENTANG[b[2]][1]))
             or (b[2] in WEB and b[4] != 0) or not b[5].strip()]
    p.wajib("bukti:halaman", "halaman cetak = halaman PDF + geser per sumber, di dalam rentang makalah; web = 0",
            "-", ",".join(salah) or "-")
    for x in A.LAIN:
        for j, (src, hal, pdf, kut) in enumerate(x[3], 1):
            bukti.append([x[0], j, src, hal, pdf, kut])
    p.wajib("lain:kode", "bukti lain L01-L03 berurutan", "L01,L02,L03", ",".join(x[0] for x in A.LAIN))
    l01 = A.LAIN[0][3][0][3]
    p.wajib("lain:romel", "angka Romel di skrip sama dengan kutipan Tabel 3 (L01)", "ya",
            "ya" if all(f"{nama} {nilai:,}" in l01 for nama, nilai in ROMEL.items()) else "tidak")
    p.wajib("kualitatif:sel", "12 sel kualitatif: empat penelitian x tiga aspek, berurutan", "ya",
            "ya" if [(x[0], x[1]) for x in A.KUALITATIF] == [(s, a) for s in STUDI for a, _ in ASPEK] else "tidak")
    return rows, bukti, q


# ---------------------------------------------------------------- 2. sel "Penelitian ini"
def sel_ini(t, m, p):
    sk = baris(t[f"{D}/an6_skenario.csv"])
    h = {(r["varian"], r["skenario"]): r["hasil"] for r in sk}
    m7 = {v: sum(int(r["terkonfirmasi"]) for r in baris(t[f"{D}/an6_m7.csv"])
                 if r["varian"] == v and r["perangkat"] == "jumlah") for v in VARIAN}
    perangkat = sorted({r["perangkat"] for r in baris(t[f"{D}/an6_m7.csv"]) if r["perangkat"] != "jumlah"})
    resmi = [b for (s, _), xs in m["data"].items() if s != "osaka" for b in xs if b.kedudukan == "resmi"]
    g = Counter((b.sumber, b.varian, b.kode, b.sel, b.pemanasan) for b in resmi)
    ulangan_ok = all(n == (10 if k[2] == "D2" else 30) for k, n in g.items() if not k[4])
    pemanasan_ok = all(g.get(k[:4] + (True,), 0) == 1 for k in g if not k[4])
    kode = sorted({b.kode for b in resmi}, key=an1.urut_kode)
    jaga = {
        "AN6: seluruh baris skenario sesuai ekspektasi": all(r["sesuai"] == "ya" for r in sk),
        "S1a dan S1b berhasil pada ketiga varian": all(h[(v, s)] == "berhasil" for v in VARIAN for s in ("S1a", "S1b")),
        "S2 berhasil pada Varian 1 dan gagal pada Varian 2-3 (juga S2-sub dan S2-proxy)":
            h[("1", "S2")] == "berhasil" and all(h[x] == "gagal" for x in
                                                  (("2", "S2"), ("3", "S2"), ("3", "S2-sub"), ("3", "S2-proxy"))),
        "M7 terkonfirmasi 0 pada ketiga varian": all(m7[v] == 0 for v in VARIAN),
        "perangkat audit: echidna, mythril, slither": perangkat == ["echidna", "mythril", "slither"],
        "data resmi: 30 ulangan per sel (D2: 10)": ulangan_ok,
        "data resmi: satu pemanasan per sel": pemanasan_ok,
        "kode data resmi M2-M6 dan D1-D7": kode == ["M2", "M3", "M4", "M5", "M6", "D1", "D2", "D3", "D4", "D5",
                                                    "D6", "D7"],
    }
    for uraian, ok in jaga.items():
        p.wajib(f"ini:{uraian}", uraian, "ya", "ya" if ok else "tidak")
    mek = (f"Varian 1: penanda saja (`cabutIzin` menyetel `dicabut = true`). Varian 2: penanda ditambah kunci baru "
           f"untuk setiap versi (K2). Varian 3: PRE Umbral; *proxy* menghapus *kfrag* dan memeriksa izin pada setiap "
           f"transformasi (K6). S2 {h[('1', 'S2')]} pada Varian 1 dan {h[('2', 'S2')]} pada Varian 2–3 (S2-sub dan "
           f"S2-proxy {h[('3', 'S2-sub')]}). S1a dan S1b {h[('1', 'S1a')]} pada ketiga varian, sehingga bahan yang "
           f"diperoleh sebelum pencabutan tetap terbuka (AN6).")
    kea = (f"Skenario S1a–S6 per varian (M1, M8; {len(sk)} baris AN6, seluruhnya sesuai ekspektasi), dengan S1–S2 "
           f"di Sepolia. Audit Slither, Mythril, dan Echidna per varian; M7 terkonfirmasi "
           + (f"{m7['1']} pada ketiga varian" if len(set(m7.values())) == 1 else
              f"{m7['1']}, {m7['2']}, dan {m7['3']}") + ". Matriks cakupan STRIDE (AN6).")
    dat = ("Data resmi Sepolia (aturan Glamsterdam): M2–M6 dan D1–D7, 30 ulangan per sel (D2: 10) ditambah satu "
           "pemanasan; data pendukung `osaka` untuk M2 dan M3. Rerata ± SD sampel, ditambah median dan kuartil untuk "
           "latensi (AN2). CSV mentah, skrip, dan tabel analisis ter-*commit*.")
    return [["Q13", INI, "mekanisme", mek, "AN6 (an6_skenario.csv)"],
            ["Q14", INI, "keamanan", kea, "AN6 (an6_skenario.csv, an6_m7.csv)"],
            ["Q15", INI, "data", dat, "AN1, AN2 (data pengukuran)"]], h


# ---------------------------------------------------------------- 3. Romel, Sepolia, osaka
def gas(m, t, p):
    """Statistik M2 dan M3 per (sumber, varian, n), dari ulangan tanpa pemanasan."""
    a2 = {(r["varian"], r["kode_metrik"], int(r["sel"].split(":n")[1])): r for r in baris(t[f"{D}/an2_gas.csv"])
          if r["kode_metrik"] in ("M2", "M3")}
    g = {}
    for s, ked in (("osaka", "pendukung"), ("sepolia", "resmi")):
        for v in VARIAN:
            for kode in ("M2", "M3"):
                for n in TINGKAT:
                    bs = [b for b in m["data"][(s, v)] if b.kode == kode and b.sel == f"{kode.lower()}:n{n}"]
                    ul = [b for b in bs if not b.pemanasan and b.kedudukan == ked]
                    p.wajib(f"{s}:{v}:{kode}:n{n}", f"30 ulangan berkedudukan {ked} dan 1 pemanasan", "30|1",
                            f"{len(ul)}|{sum(1 for b in bs if b.pemanasan)}")
                    x = statistik(ul)
                    x["nol"] = (sum(1 for b in ul if int(b.cat.get("nol", "0")) > 0)
                                if kode == "M2" and v != "3" else None)
                    g[(s, v, kode, n)] = x
                    if s == "sepolia":
                        r = a2[(v, kode, n)]
                        p.wajib(f"an2:{v}:{kode}:n{n}", "rerata dan SD sama dengan an2_gas.csv (6 desimal)",
                                f"{r['rerata']}|{r['sd']}", f"{an2.csv_angka(x['rerata'])}|{an2.csv_angka(x['sd'])}")
    return g


def garis(y):
    """Garis turunan dari titik n = 1 dan n = 100 (K40 keputusan ketiga); simpangan titik tengah dalam persen."""
    b = (y[100] - y[1]) / 99
    a = y[1] - b
    return a, b, {n: (y[n] - (a + b * n)) / (a + b * n) * 100 for n in (10, 50)}


def romel(g, t, p):
    R = lambda s, v, k, n, f="rerata": g[(s, v, k, n)][f]  # noqa: E731
    o_m3 = {v: R("osaka", v, "M3", 1) for v in VARIAN}
    p.wajib("osaka:M3:tetap", "M3 osaka sama pada keempat tingkat n per varian", "ya",
            "ya" if all(R("osaka", v, "M3", n) == o_m3[v] for v in VARIAN for n in TINGKAT) else "tidak")
    p.wajib("osaka:M2V3:tetap", "M2 Varian 3 osaka sama pada keempat tingkat n", "ya",
            "ya" if all(R("osaka", "3", "M2", n) == R("osaka", "3", "M2", 1) for n in TINGKAT) else "tidak")
    lin = {(s, v): garis({n: R(s, v, "M2", n) for n in TINGKAT}) for s in ("osaka", "sepolia") for v in ("1", "2")}
    med = {v: garis({n: R("sepolia", v, "M2", n, "median") for n in TINGKAT}) for v in ("1", "2")}
    an4 = {(r["kode_metrik"], r["varian"], r["basis"]): r for r in baris(t[f"{D}/an4_garis.csv"])
           if r["sumbu"] in ("n", "ukuran")}
    for v in ("1", "2"):
        p.wajib(f"an4:M2:{v}", "kemiringan Sepolia sama dengan an4_garis.csv (6 desimal)",
                an4[("M2", v, "rerata")]["kemiringan"], an2.csv_angka(lin[("sepolia", v)][1]))
    # Penjaga angka K40 keputusan ketiga
    rasio = lambda v, k, n: R("sepolia", v, k, n) / R("osaka", v, k, n)  # noqa: E731
    jaga = [
        ("M3 osaka per varian", "|".join(K40["M3"]), "|".join(A0(o_m3[v]) for v in VARIAN)),
        ("M2 Varian 3 osaka", K40["M2V3"], A0(R("osaka", "3", "M2", 1))),
        ("kemiringan M2 Varian 1 osaka", K40["miring_osaka_V1"], A0(lin[("osaka", "1")][1])),
        ("kemiringan M2 Varian 1 Sepolia", K40["miring_sepolia_V1"], A0(lin[("sepolia", "1")][1])),
        ("rasio M2 Varian 1 Sepolia/osaka n = 1, 10, 50, 100", "|".join(K40["rasio_V1"]),
         "|".join(an2.angka_id(rasio("1", "M2", n), 2) for n in TINGKAT)),
        ("rasio M2 Varian 3 Sepolia/osaka", K40["rasio_V3"], an2.angka_id(rasio("3", "M2", 1), 2)),
        ("kenaikan M3 Sepolia terhadap osaka (persen), ketiga varian", "|".join([K40["M3_persen"]] * 3),
         "|".join(an3.bertanda((rasio(v, "M3", 1) - 1) * 100, 1) for v in VARIAN)),
        ("rasio biaya per berkas tambahan Varian 1", K40["per_berkas"],
         an2.angka_id(lin[("sepolia", "1")][1] / lin[("osaka", "1")][1], 1)),
    ]
    for uraian, harap, hasil in jaga:
        p.wajib(f"K40:{uraian}", f"sama dengan K40 keputusan ketiga: {uraian}", harap, hasil)
    selisih_m3 = o_m3["2"] - o_m3["1"]
    p.wajib("K40:selisih M3", "selisih M3 osaka Varian 2-3 terhadap Varian 1 (gas)", "22|22",
            f"{A0(selisih_m3)}|{A0(o_m3['3'] - o_m3['1'])}")
    return {"o_m3": o_m3, "lin": lin, "med": med, "an4": an4, "rasio": rasio, "R": R}


def batas(t, rr, p):
    rows = baris(t[BATAS])
    out = {}
    for v in ("1", "2"):
        xs = [r for r in rows if r["varian"] == v]
        ok = [int(r["jumlah_berkas"]) for r in xs if r["hasil"] == "berhasil"]
        ng = [int(r["jumlah_berkas"]) for r in xs if r["hasil"] == "gagal"]
        tb, kg = max(ok), min(ng)
        gas_b = {int(r["gas_perkiraan"]) for r in xs if r["hasil"] == "berhasil" and int(r["jumlah_berkas"]) == tb}
        p.wajib(f"batas:{v}:selang", "terbesar berhasil + 1 = terkecil gagal; tiap kali perkiraan diulang sama",
                "ya", "ya" if kg == tb + 1 and len(gas_b) == 1 and all(
                    r["hasil"] == ("berhasil" if int(r["jumlah_berkas"]) <= tb else "gagal") for r in xs) else "tidak")
        a, b, _ = rr["med"][v]
        a2, b2, _ = rr["lin"][("sepolia", v)]
        out[v] = {"batas": tb, "gagal": kg, "gas_perkiraan": gas_b.pop(), "upaya": len(xs),
                  "model_median": a + b * tb, "model_rerata": a2 + b2 * tb,
                  "pesan": sorted({r["pesan_galat"].split(":")[0] for r in xs if r["hasil"] == "gagal"})}
    p.wajib("K40:batas", "batas K40 keputusan kedua (Varian 1|Varian 2)", "|".join(map(str, K40["batas"])),
            f"{out['1']['batas']}|{out['2']['batas']}")
    p.wajib("K40:gas_batas", "gas pada batas, turunan garis median n = 1 dan 100 (juta)", "|".join(K40["gas_batas"]),
            "|".join(an2.angka_id(out[v]["model_median"] / 10 ** 6, 1) for v in ("1", "2")))
    return out


# ---------------------------------------------------------------- 4. M6, 6. pemanasan D1
def m6(rr, p):
    x = {b: rr["an4"][("M6", "3", b)] for b in ("rerata", "median")}
    p.wajib("M6:sumbu", "garis M6 ditarik terhadap ukuran berkas 10 KB dan 10 MB", "10KB|10MB|10KB|10MB",
            "|".join(f"{x[b]['titik_awal']}|{x[b]['titik_akhir']}" for b in ("rerata", "median")))
    p.wajib("M6:arah", "M6 tidak meningkat dari 10 KB ke 10 MB (rerata dan median)", "ya",
            "ya" if all(F(x[b]["perubahan_ujung_persen"]) <= 0 for b in x) else "tidak")
    return x


def pemanasan(m, t, p):
    rows = []
    for v in VARIAN:
        sel = sorted({b.sel for b in m["data"][("sepolia", v)] if b.kode == "D1"},
                     key=lambda s: (int(s.split(":r")[1]), an1.UKURAN[s.split(":")[1]]))
        for s in sel:
            bs = [b for b in m["data"][("sepolia", v)] if b.kode == "D1" and b.sel == s and b.kedudukan == "resmi"]
            pem = [b for b in bs if b.pemanasan]
            ul = [b for b in bs if not b.pemanasan]
            x = statistik(ul)
            nilai = F(pem[0].kolom["nilai"])
            nol = sum(1 for b in ul if int(b.cat.get("nol", "0")) > 0) if v != "3" else None
            rows.append({"varian": v, "sel": s, "pemanasan": nilai, "sebelum": int(pem[0].kolom["jumlah_berkas_pasien"]),
                         "n": x["n"], "min": x["min"], "maks": x["maks"], "rerata": x["rerata"], "median": x["median"],
                         "nol": nol, "selisih": nilai - x["median"], "dalam": x["min"] <= nilai <= x["maks"],
                         "jml_pem": len(pem)})
    kode = t[UKUR6]
    jaga = {
        "24 sel D1, masing-masing 1 pemanasan dan 30 ulangan": len(rows) == 24 and all(
            r["jml_pem"] == 1 and r["n"] == 30 for r in rows),
        "pemanasan di dalam rentang ulangan pada 24 sel": all(r["dalam"] for r in rows),
        "selisih pemanasan terhadap median kurang dari 100 gas pada 24 sel": all(abs(r["selisih"]) < 100 for r in rows),
        "pasien sudah memiliki berkas saat pemanasan (jumlah_berkas_pasien >= 1)": all(r["sebelum"] >= 1 for r in rows),
        "ukur6.js: jumlahBerkas dibaca sebelum transaksi daftarBerkas D1": re.search(
            r'if \(u\.jenis === "d1"\) \{\n\s+const pasien = u\.pasien;\n\s+const jumlahBerkas = \(ks\.berkas\[pasien\]'
            r' \?\? \[\]\)\.length;\n\s+const h = await transaksi\(\{[^\n]*fungsi: "daftarBerkas"', kode) is not None
        and "jumlahBerkasPasien: jumlahBerkas" in kode,
        "rencana6.js: dua slot tambahan untuk berkas pertama kontrak dan berkas pertama pasien":
            "dua slot tambahan untuk berkas pertama kontrak (jumlahBerkas) dan berkas pertama pasien" in t[RENCANA6],
    }
    for uraian, ok in jaga.items():
        p.wajib(f"pemanasan:{uraian}", uraian, "ya", "ya" if ok else "tidak")
    return rows


def persiapan(t, p):
    """Berkas pertama terhadap berkas berikutnya pada data persiapan (K42 keputusan ketiga).

    Per pasien (PASIEN_P): berkas pertama (jumlah_berkas_pasien 0) terhadap median berkas berikutnya pasien yang
    sama, 10 KB, r = 0, tanpa ulangan nol. Berkas pertama kontrak: transaksi D1 paling awal pada kontrak varian
    itu, terhadap median berkas 10 KB berikutnya dengan r yang sama, dari pasien yang sama bila ada, bila tidak
    dari ketiga pasien PASIEN_P. Pengamatan satu transaksi per pasien, bukan ulangan.
    """
    rows = []
    for data, rel in PERSIAPAN.items():
        R = baris(t[rel])
        cat = [dict(x.split("=", 1) for x in r["catatan"].split(";") if "=" in x) for r in R]
        p.wajib(f"persiapan:{data}:baris", "semua baris D1 dengan catatan persiapan=ya", "ya",
                "ya" if all(r["kode_metrik"] == "D1" and c.get("persiapan") == "ya" for r, c in zip(R, cat))
                else "tidak")
        for v in VARIAN:
            Rv = sorted(((r, c) for r, c in zip(R, cat) if r["varian"] == v), key=lambda rc: rc[0]["waktu"])

            def pilih(pasien, r_, pertama):
                return [F(r["nilai"]) for r, c in Rv if c["pasien"] == pasien and r["ukuran_berkas"] == "10240"
                        and r["jumlah_penerima"] == r_ and (r["jumlah_berkas_pasien"] == "0") == pertama
                        and (pertama or c.get("nol") != "1")]
            pertama_pasien, berikut_gabung = [], []
            for pasien in PASIEN_P:
                a, b = pilih(pasien, "0", True), pilih(pasien, "0", False)
                p.wajib(f"persiapan:{data}:{v}:{pasien}", "satu berkas pertama dan berkas berikutnya yang semuanya "
                        "lebih murah", "ya", "ya" if len(a) == 1 and b and a[0] > max(b) else "tidak")
                pertama_pasien.append(a[0])
                berikut_gabung += b
                med = F(statistics.median(b))
                rows.append({"data": data, "varian": v, "kelompok": "pasien", "pasien": pasien, "r": "0",
                             "pertama": a[0], "n": len(b), "min": min(b), "maks": max(b), "median": med,
                             "selisih": a[0] - med, "persen": (a[0] - med) / med * 100,
                             "thd_pertama": None, "pembanding": "berkas berikutnya pasien yang sama"})
            r0, c0 = Rv[0]
            p.wajib(f"persiapan:{data}:{v}:kontrak", "transaksi paling awal adalah berkas pertama pasiennya, 10 KB",
                    "ya", "ya" if r0["jumlah_berkas_pasien"] == "0" and r0["ukuran_berkas"] == "10240" else "tidak")
            sama = pilih(c0["pasien"], r0["jumlah_penerima"], False)
            if sama:
                pemb, dasar = sama, "berkas 10 KB berikutnya pasien yang sama"
            elif r0["jumlah_penerima"] == "0":
                pemb, dasar = berikut_gabung, "berkas berikutnya ketiga pasien"
            else:
                raise an1.Berhenti(f"persiapan {data} V{v}: tidak ada pembanding untuk berkas pertama kontrak")
            nilai, med = F(r0["nilai"]), F(statistics.median(pemb))
            rows.append({"data": data, "varian": v, "kelompok": "kontrak", "pasien": c0["pasien"],
                         "r": r0["jumlah_penerima"], "pertama": nilai, "n": len(pemb), "min": min(pemb),
                         "maks": max(pemb), "median": med, "selisih": nilai - med, "persen": (nilai - med) / med * 100,
                         "thd_pertama": (nilai - F(statistics.median(pertama_pasien)))
                         if r0["jumlah_penerima"] == "0" else None, "pembanding": dasar})
    p.wajib("persiapan:rencana6", "rencana6.js memuat SLOT_BARU = 97_920n (cadangan gas per slot baru)", "ya",
            "ya" if "const SLOT_BARU = 97_920n;" in t[RENCANA6] else "tidak")
    return rows


# ---------------------------------------------------------------- keluaran
def kuantitatif(g, rr, bt, x6):
    R, lin, rasio = rr["R"], rr["lin"], rr["rasio"]
    c = an2.csv_angka
    K = [["romel", nama, "", "", nilai, "gas", "Romel Tabel 3, hal. 10"] for nama, nilai in ROMEL.items()]
    for s in ("osaka", "sepolia"):
        for v in VARIAN:
            for k in ("M2", "M3"):
                for n in TINGKAT:
                    x = g[(s, v, k, n)]
                    K.append([f"gas_{s}", f"{k} rerata", v, n, c(x["rerata"]), "gas",
                              f"SD {c(x['sd'])}; median {c(x['median'])}; {x['n']} ulangan"
                              + ("" if x["nol"] is None else f"; ulangan nol > 0: {x['nol']}")])
    for s in ("osaka", "sepolia"):
        for v in ("1", "2"):
            a, b, sm = lin[(s, v)]
            K.append([f"garis_{s}", "M2 kemiringan (gas per berkas tambahan)", v, "1;100", c(b), "gas",
                      "garis turunan dari rerata n = 1 dan n = 100"])
            K.append([f"garis_{s}", "M2 titik potong", v, "", c(a), "gas", "garis turunan"])
            K.append([f"garis_{s}", "M2 simpangan titik tengah", v, "10;50", f"{c(sm[10])};{c(sm[50])}", "persen",
                      "(terukur - garis) / garis x 100"])
    for v in VARIAN:
        for k in ("M2", "M3"):
            for n in TINGKAT:
                K.append(["sepolia_osaka", f"{k} rasio Sepolia/osaka", v, n, c(rasio(v, k, n)), "kali",
                          "rasio rerata"])
    for v in ("1", "2"):
        K.append(["sepolia_osaka", "M2 rasio kemiringan Sepolia/osaka", v, "1;100",
                  c(lin[("sepolia", v)][1] / lin[("osaka", v)][1]), "kali", "garis turunan"])
    for s in ("osaka", "sepolia"):
        for n in TINGKAT:
            K.append(["antarvarian", "M2 rasio Varian 1/Varian 3", f"{s}", n,
                      c(R(s, "1", "M2", n) / R(s, "3", "M2", n)), "kali", "pola saja untuk osaka (K40)"])
    for b, x in x6.items():
        K.append(["m6", f"M6 10 KB ke 10 MB ({b})", "3", "", f"{c(F(x['y_awal']))};{c(F(x['y_akhir']))}", "ms",
                  f"{b}; perubahan {c(F(x['perubahan_ujung_persen']))} persen; kemiringan "
                  f"{c(F(x['kemiringan']))} ms/MB; sesi {x['sesi']}"])
    for v, x in bt.items():
        K.append(["batas", "terbesar berhasil menurut eth_estimateGas", v, x["batas"], x["gas_perkiraan"], "gas",
                  f"terkecil gagal {x['gagal']}; {x['upaya']} kali perkiraan; perkiraan_batas.csv"])
        K.append(["batas", "gas pada batas, turunan garis median", v, x["batas"], c(x["model_median"]), "gas",
                  "K40 keputusan kedua; median n = 1 dan n = 100"])
        K.append(["batas", "gas pada batas, turunan garis rerata", v, x["batas"], c(x["model_rerata"]), "gas",
                  "pelengkap; garis rerata AN4"])
    return K


def sel_md(t):
    return str(t).replace("|", "\\|").replace("\n", " ")


def tabel_md(rows_k, q, ini, g, rr, bt, x6, pem, per):
    R, lin, rasio, o_m3 = rr["R"], rr["lin"], rr["rasio"], rr["o_m3"]
    B = lambda v, d=1: an3.bertanda(v, d)  # noqa: E731
    sd = lambda x: A0(x["sd"])  # noqa: E731
    L = ["# AN9 — perbandingan dengan penelitian terdahulu", "",
         "Dihasilkan `analisis/an9.py` (Tahap 7, K41 AN9). Perbandingan diarahkan pada tiga aspek proposal hal. 80: "
         "“mekanisme pencabutan akses, cakupan evaluasi keamanan, serta ketersediaan data pengukuran yang "
         "dilaporkan”. Lingkupnya penelitian yang dibandingkan di Tabel 2.2 proposal (hal. 50), beserta klaim "
         "proposal tentang penelitian itu dan tentang literatur (bagian 1.1, 2.1, 2.5.1, 2.7, 2.10, 3.2.1, dan "
         "daftar pustaka).", "",
         "[FAKTA] Sumber yang dibaca (nomor halaman yang ditulis adalah nomor cetak):", "",
         "| Kode | Penelitian | Berkas atau halaman web | Bita | SHA-256 | Halaman |", "|---|---|---|---|---|---|"]
    for s in A.SUMBER:
        L.append(f"| {s[0]} | {s[1]} | {sel_md(s[2])} | {A0(s[3]) if s[3] else '—'} | "
                 f"{('`' + s[4] + '`') if s[4] else '—'} | {s[5]} |")
    L.append(f"| proposal | — | {sel_md(A.PROPOSAL[0])} | {A0(A.PROPOSAL[1])} | `{A.PROPOSAL[2]}` | {A.PROPOSAL[3]} |")
    L += ["", "Kutipan bukti diketik dari lapisan teks halaman yang disebut dan dicocokkan dengan gambar halamannya di "
          "lembar periksa AN9 (dokumentasi); kutipan Ettaloui (`ettp`) pada lembar periksa revisi K42, 2 Desember "
          "2026. Kutipan dari halaman web tidak bergambar. Status, catatan, dan isi sel "
          "kualitatif adalah [KESIMPULAN] Sistem D; [USULAN] belum disahkan.", "",
          "## 1. Verifikasi klaim proposal tentang penelitian terdahulu", "",
          "Status: **sesuai** = sumber menyatakannya; **sebagian** = sebagian unsur klaim ada, unsur lain tidak ada "
          "atau berbeda; **tidak ditemukan** = sumber tidak memuat klaim itu; **berbeda** = data rujukan atau isi "
          "berbeda dari sumber; **di luar sumber** = klaim tentang perkembangan literatur yang tidak dapat dibuktikan "
          "dari makalah itu sendiri; **belum terverifikasi** = teks lengkap sumber belum dapat dibaca. Kutipan bukti "
          "lengkap di `an9_bukti.csv`.", "",
          "| Kode | Penelitian | Proposal | Klaim (ringkasan) | Status | Bukti | Catatan |",
          "|---|---|---|---|---|---|---|"]
    for r in rows_k:
        L.append(f"| {r[0]} | {r[1]} | hal. {r[2]} ({r[3]}) | {sel_md(r[4])} | **{r[5]}** | {sel_md(r[6]) or '—'} | "
                 f"{sel_md(r[7]) or '—'} |")
    hit = Counter(r[5] for r in rows_k)
    L += ["", "[HASIL] Rekap status: " + "; ".join(f"{s} {hit[s]}" for s in A.STATUS if hit[s]) + ".", "",
          "## 2. Perbandingan kualitatif menurut tiga aspek (proposal hal. 80)", "",
          "Isi sel penelitian terdahulu dirangkum dari makalahnya; kode Q merujuk bukti di `an9_bukti.csv` dan "
          "lembar periksa. Baris penelitian ini dibaca dari AN6 dan data pengukuran.", "",
          "| Penelitian | " + " | ".join(n for _, n in ASPEK) + " |", "|---|---|---|---|"]
    sel = {(x[1], x[2]): f"{sel_md(x[3])} ({x[0]})" for x in q + ini}
    for s in STUDI + (INI,):
        L.append(f"| {s} | " + " | ".join(sel[(s, a)] for a, _ in ASPEK) + " |")
    L += ["",
          "- [KESIMPULAN] Mekanisme: di antara keempat penelitian di Tabel 2.2, hanya Rodrigues yang memakai PRE, "
          "tanpa blockchain dan dengan satu *proxy*; cara pencabutan ditegakkan di *proxy* tidak diuraikan. Romel "
          "memakai penanda untuk pencabutan dan menyediakan versi baru dengan kunci baru sebagai alur terpisah "
          "(*Workflow* 5), preseden Varian 2. Dubovitskaya hanya menyebut izin berjangka waktu yang dapat diperbarui "
          "pasien, dan Xia tidak membahas pencabutan. Penelitian ini menyandingkan penanda, kunci baru per versi, dan "
          "PRE di atas satu kontrak induk, lalu mengujinya dengan skenario serangan.",
          "- [KESIMPULAN] Evaluasi keamanan: tidak satu pun dari keempatnya menguji pencabutan dengan skenario "
          "serangan atau mengaudit kontraknya dengan perangkat analisis. Evaluasinya argumentatif (Xia, "
          "Dubovitskaya, Rodrigues) atau berupa sketsa bukti dan tabel cakupan ancaman (Romel).",
          "- [KESIMPULAN] Data pengukuran: di antara keempatnya, hanya Romel yang melaporkan pengukuran pada "
          "blockchain (gas dan latensi di Sepolia, 2024). Rodrigues melaporkan latensi tanpa blockchain, sedangkan "
          "Xia dan Dubovitskaya tidak melaporkan data terukur.", ""]
    # 3. Romel
    L += ["## 3. Romel et al. (2025) menurut K40 keputusan ketiga", "",
          "[FAKTA] Tabel 3 Romel (hal. 10) memuat `grantPermissionBySig` 78.331 gas dan `revokePermission` 31.204 gas "
          "di bawah judul bagian *Ethereum Mainnet (L1)*, sedangkan §7.1 (hal. 10) menyebut Sepolia, September–"
          "Oktober 2024, sehingga angkanya berada di bawah aturan Cancun (K10, L01). Pembandingnya data `osaka` "
          "(Hardhat lokal "
          "2.29.1, aturan `osaka`), yang untuk M2 dan M3 sama dengan angka di bawah Cancun (K40 keputusan ketiga). "
          "Label: data pendukung, Hardhat lokal 2.29.1 dengan aturan `osaka`. Yang dibandingkan pola dan orde "
          "besaran (K32), bukan angka absolut.", "",
          "### 3.1 Pencabutan", "",
          "| | Romel `revokePermission` | Varian 1 | Varian 2 | Varian 3 |", "|---|---|---|---|---|",
          f"| Gas | {A0(ROMEL['revokePermission'])} | "
          + " | ".join(f"{A0(o_m3[v])} ± {sd(g[('osaka', v, 'M3', 1)])}" for v in VARIAN) + " |", "",
          f"M3 `osaka`: rata-rata ± SD 30 ulangan, sama pada *n* = 1, 10, 50, dan 100. [KESIMPULAN, K40] Urutan "
          f"besarannya sama, dan keempatnya hanya mengubah penanda di kontrak. Selisih Varian 2–3 terhadap Varian 1 "
          f"hanya {A0(o_m3['2'] - o_m3['1'])} gas, sehingga penguatan tidak menambah biaya transaksi pencabutan; "
          f"biayanya berpindah ke pemberian izin dan penulisan versi.", "",
          "### 3.2 Pemberian izin, sebagai pola", "",
          "| | Satuan izin | Bentuk terhadap jumlah berkas | Biaya per berkas atau rekaman |", "|---|---|---|---|",
          f"| Romel `grantPermissionBySig` | per rekaman per penerima | *n* rekaman = *n* transaksi; lurus | "
          f"{A0(ROMEL['grantPermissionBySig'])} gas per transaksi |"]
    for v in ("1", "2"):
        a, b, sm = lin[("osaka", v)]
        L.append(f"| Varian {v} (`osaka`) | per pasien (K17) | satu transaksi; lurus: {A0(a)} + {A0(b)} · *n* "
                 f"(simpangan *n* = 10: {B(sm[10])}%; *n* = 50: {B(sm[50])}%) | {A0(b)} gas per berkas tambahan |")
    L += [f"| Varian 3 (`osaka`) | per pasien (K17) | satu transaksi; tetap | 0 ({A0(R('osaka', '3', 'M2', 1))} gas "
          f"pada *n* = 1–100) |", "",
          "Garis turunan dari rerata *n* = 1 dan *n* = 100, bukan ukuran langsung. [FAKTA, K40 keputusan ketiga] Angka "
          "pemberian izin Romel tidak sejalan dengan kodenya sendiri: bungkusan kunci menempati sedikitnya enam *slot*, "
          "sehingga penyimpanannya saja ≥ 120.000 gas di bawah Cancun (alasan kelima keterbatasan K15).",
          f"[HASIL] K40 menulis {K40['miring_osaka_V1']} gas per berkas untuk “Varian 1–2”. Dari rerata, nilainya "
          f"{A0(lin[('osaka', '1')][1])} pada Varian 1 dan {A0(lin[('osaka', '2')][1])} pada Varian 2. "
          "[FAKTA, K42 keputusan keempat] Di naskah ditulis per varian, dan K40 keputusan ketiga diberi catatan "
          "koreksi.", "",
          "### 3.3 Sepolia terhadap `osaka` (temuan, K32)", "",
          "| Sel | Sepolia: rerata (ulangan `nol` > 0) | `osaka`: rerata (ulangan `nol` > 0) | Sepolia / `osaka` |",
          "|---|---|---|---|"]
    for v in VARIAN:
        for k in ("M2", "M3"):
            ns = TINGKAT if (k == "M2" and v != "3") else (1,)
            for n in ns:
                xs, xo = g[("sepolia", v, k, n)], g[("osaka", v, k, n)]
                lab = f"{k} Varian {v}, *n* = {n}" if len(ns) > 1 else f"{k} Varian {v}, *n* = 1–100 (sama)"
                nol = lambda x: "" if x["nol"] is None else f" ({x['nol']})"  # noqa: E731
                L.append(f"| {lab} | {A0(xs['rerata'])}{nol(xs)} | {A0(xo['rerata'])}{nol(xo)} | "
                         f"{an2.angka_id(rasio(v, k, n), 2)} |")
    for v in ("1", "2"):
        L.append(f"| M2 Varian {v}, per berkas tambahan (garis turunan) | {A0(lin[('sepolia', v)][1])} | "
                 f"{A0(lin[('osaka', v)][1])} | {an2.angka_id(lin[('sepolia', v)][1] / lin[('osaka', v)][1], 2)} |")
    L += ["", f"[HASIL] M3 naik {B((rasio('1', 'M3', 1) - 1) * 100)}% pada ketiga varian (+"
          f"{A0(R('sepolia', '1', 'M3', 1) - o_m3['1'])} gas). [KESIMPULAN, K40] Kenaikan terbesar ada pada biaya per "
          "berkas tambahan: aturan pembuatan *state* Glamsterdam paling memberatkan penyimpanan bahan kunci per berkas "
          "di rantai (K9), sehingga keunggulan M2 Varian 3 melebar (K7). Label `osaka`: data pendukung.", "",
          "### 3.4 Rasio antarvarian, sebagai pola", "",
          "| *n* | Sepolia: M2 Varian 1 / Varian 3 | `osaka`: M2 Varian 1 / Varian 3 |", "|---|---|---|"]
    for n in TINGKAT:
        L.append(f"| {n} | {an2.angka_id(R('sepolia', '1', 'M2', n) / R('sepolia', '3', 'M2', n), 2)} | "
                 f"{an2.angka_id(R('osaka', '1', 'M2', n) / R('osaka', '3', 'M2', n), 2)} |")
    L += ["", "Rasio antarvarian bukan pembanding Romel. Hasil utamanya dari data resmi Sepolia; `osaka` hanya "
          "menunjukkan bahwa polanya sama, yaitu rasio naik seiring *n* pada kedua aturan (K40 keputusan ketiga).", ""]
    # 4. Rodrigues
    xr, xm = x6["rerata"], x6["median"]
    L += ["## 4. Rodrigues et al. (2023): pola M6 terhadap ukuran berkas (K41 T10)", "",
          "[FAKTA] Rodrigues mengukur dampak re-enkripsi sebagai selisih waktu pengambilan berkas tanpa dan dengan "
          "PRE pada dua ukuran berkas (hal. 13), lalu menyimpulkan bahwa ukuran berkas tidak berpengaruh berarti "
          "terhadap re-enkripsi *capsule* (hal. 14; K16, Q12). Angkanya tidak dipakai (K41 T10).",
          f"[HASIL] M6 Varian 3 (AN4, sesi {xr['sesi']}), 10 KB ke 10 MB: rerata "
          f"{an2.angka_id(F(xr['y_awal']), 1)} ke {an2.angka_id(F(xr['y_akhir']), 1)} ms "
          f"({B(F(xr['perubahan_ujung_persen']))}%), median {an2.angka_id(F(xm['y_awal']), 1)} ke "
          f"{an2.angka_id(F(xm['y_akhir']), 1)} ms ({B(F(xm['perubahan_ujung_persen']))}%); kemiringan "
          f"{B(F(xr['kemiringan']))} ms/MB.",
          "[KESIMPULAN] Arahnya sejalan: biaya transformasi tidak meningkat seiring ukuran berkas, karena yang "
          "ditransformasi hanya *capsule*. Definisi ukurnya berbeda: M6 adalah durasi transformasi di *proxy* pada lima "
          "ukuran berkas, sedangkan Rodrigues mengukur selisih waktu pengambilan lewat API pada dua ukuran. Karena "
          "itu, yang dibandingkan hanya pola.", ""]
    # 5. Batas
    L += ["## 5. Batas berkas per transaksi, menurut perkiraan (K40 keputusan kedua)", "",
          f"[HASIL] Menurut `eth_estimateGas` di Sepolia, di bawah aturan Glamsterdam, `berikanIzin` kepada penerima "
          f"baru memuat paling banyak {bt['1']['batas']} berkas pada Varian 1 dan {bt['2']['batas']} pada Varian 2; "
          f"{bt['1']['gagal']} dan {bt['2']['gagal']} gagal (“{bt['1']['pesan'][0]}”). Ditulis “menurut perkiraan”, "
          f"karena tidak ada transaksi pada batas yang dikirim. Perkiraan gas pada batas "
          f"{an2.angka_id(F(bt['1']['gas_perkiraan']) / 10 ** 6, 1)} juta (Varian 1) dan "
          f"{an2.angka_id(F(bt['2']['gas_perkiraan']) / 10 ** 6, 1)} juta (Varian 2).",
          f"[HASIL, turunan model] Garis median *n* = 1 dan *n* = 100 memberi ± "
          f"{an2.angka_id(bt['1']['model_median'] / 10 ** 6, 1)} juta (Varian 1) dan ± "
          f"{an2.angka_id(bt['2']['model_median'] / 10 ** 6, 1)} juta (Varian 2), seperti K40; garis rerata AN4 "
          f"memberi {an2.angka_id(bt['1']['model_rerata'] / 10 ** 6, 1)} dan "
          f"{an2.angka_id(bt['2']['model_rerata'] / 10 ** 6, 1)} juta. Bukan ukuran langsung.",
          "[FAKTA, K40 keputusan kedua] Pembandingnya 120 berkas pada aturan `osaka` (Tahap 2; K32). Angka simulasi "
          "lama tidak dipakai.", ""]
    # 6. Pola berkas pertama-berikutnya (K42 keputusan ketiga)
    romel_beda = ROMEL["addRecord (first)"] - ROMEL["addRecord (subsequent)"]
    ps = lambda d, k: [r for r in per if r["data"] == d and r["kelompok"] == k]  # noqa: E731
    rentang = lambda xs: f"{B(min(xs), 0)} sampai {B(max(xs), 0)}"  # noqa: E731
    L += ["## 6. Pola berkas pertama–berikutnya dan `addRecord` Romel (K42 keputusan ketiga; K24 alasan 4)", "",
          f"[FAKTA] Tabel 3 Romel (hal. 10): `addRecord` pertama {A0(ROMEL['addRecord (first)'])} gas dan berikutnya "
          f"{A0(ROMEL['addRecord (subsequent)'])} gas ({B(romel_beda, 0)} gas; "
          f"{B(F(romel_beda) / ROMEL['addRecord (subsequent)'] * 100)}%) (L01); §5.3 menyebut rekaman pertama "
          "memakai *cold storage* (hal. 6; L03). Kontrak Romel satu per pasien (hal. 3; L02), sehingga “pertama” "
          "berarti rekaman pertama pada kontrak pasien itu.",
          "[FAKTA] Kolom `jumlah_berkas_pasien` pada D1 adalah jumlah berkas pasien sebelum transaksi (`ukur6.js`, "
          "commit 9415395). Berkas pertama setiap pasien dan berkas pertama kontrak didaftarkan pada persiapan "
          "(`rencana6.js`, commit 0920c75: “dua slot tambahan untuk berkas pertama kontrak (jumlahBerkas) dan berkas "
          "pertama pasien”) dan tercatat di `persiapan.csv` (`osaka`: commit e9d5a69; Sepolia: commit be91204).", "",
          "### 6.1 Data persiapan `osaka` (pembanding Romel)", "",
          "[FAKTA, K42 keputusan ketiga] Pengamatan satu transaksi per pasien dari data persiapan, bukan ulangan; data "
          "pendukung `osaka` (K32). Yang dibandingkan pola dan orde besaran.",
          "[HASIL] Per pasien: berkas pertama terhadap median berkas berikutnya pasien yang sama (10 KB, *r* = 0, tanpa "
          "ulangan `nol`). Berkas pertama kontrak: transaksi D1 paling awal pada kontrak, yaitu satu-satunya berkas "
          "`pasien-m2-n1`, terhadap berkas pertama ketiga pasien dan terhadap berkas berikutnya ketiga pasien.", ""]

    def tabel_pasien(d):
        out = ["| Varian | Pasien | Berkas pertama | Berkas berikutnya: n, rentang | Median | Selisih | Selisih (%) |",
               "|---|---|---|---|---|---|---|"]
        for r in ps(d, "pasien"):
            out.append(f"| {r['varian']} | `{r['pasien']}` | {A0(r['pertama'])} | {r['n']}, {A0(r['min'])}–"
                       f"{A0(r['maks'])} | {A0(r['median'])} | {B(r['selisih'], 0)} | {B(r['persen'])} |")
        return out

    def tabel_kontrak(d):
        out = ["| Varian | Berkas pertama kontrak | *r* | Nilai | Terhadap median berkas pertama ketiga pasien | "
               "Terhadap median pembanding | Pembanding (n) |", "|---|---|---|---|---|---|---|"]
        for r in ps(d, "kontrak"):
            out.append(f"| {r['varian']} | `{r['pasien']}` | {r['r']} | {A0(r['pertama'])} | "
                       f"{'—' if r['thd_pertama'] is None else B(r['thd_pertama'], 0)} | {B(r['selisih'], 0)} "
                       f"({B(r['persen'])}%) | {r['pembanding']} ({r['n']}) |")
        return out
    po, ko = ps("osaka", "pasien"), ps("osaka", "kontrak")
    pse, kse = ps("sepolia", "pasien"), ps("sepolia", "kontrak")
    L += tabel_pasien("osaka") + [""] + tabel_kontrak("osaka")
    L += ["", f"[KESIMPULAN] Polanya sama dengan Romel: berkas pertama setiap pasien lebih mahal "
          f"{rentang([r['selisih'] for r in po])} gas daripada berkas berikutnya, setara orde besaran dengan Romel "
          f"({B(romel_beda, 0)} gas), dan berkas pertama kontrak menambah {rentang([r['thd_pertama'] for r in ko])} "
          "gas lagi. Persentasenya berbeda karena biaya dasar transaksinya berbeda. Selisih itu sejalan dengan beda "
          "biaya menulis *slot* penyimpanan yang semula kosong dan *slot* yang sudah berisi; penyebab pada Romel tidak "
          "dapat diperiksa karena kodenya tidak lengkap (K42 keputusan ketiga).", "",
          "### 6.2 Data persiapan Sepolia (temuan)", "",
          "[FAKTA, K42 keputusan ketiga] Disajikan sebagai temuan, seperti perbandingan Sepolia–`osaka` pada K40 "
          "keputusan ketiga, bukan sebagai pembanding Romel.",
          "[HASIL] Cara hitung sama dengan 6.1. Berkas pertama kontrak di Sepolia adalah berkas pertama "
          "`pasien-d1-r1` pada *r* = 1, sehingga pembandingnya berkas 10 KB berikutnya pasien yang sama.", ""]
    L += tabel_pasien("sepolia") + [""] + tabel_kontrak("sepolia")
    L += ["", "[FAKTA] `rencana6.js` (commit 0920c75) memakai `SLOT_BARU = 97_920n` sebagai cadangan gas per *slot* "
          "baru, dari simulasi aturan Amsterdam, hanya untuk batas gas transaksi dan bukan data.",
          f"[KESIMPULAN] Di Sepolia, berkas pertama pasien lebih mahal {rentang([r['selisih'] for r in pse])} gas dan "
          f"berkas pertama kontrak {rentang([r['selisih'] for r in kse])} gas, setara satu dan dua *slot* baru menurut "
          "cadangan itu. Polanya sama dengan `osaka`, tetapi besarnya mengikuti aturan gas Sepolia (K32).", "",
          "### 6.3 Lampiran: pemanasan D1 (protokol K24)", "",
          "[FAKTA, K42 keputusan ketiga] Tabel ini bukti bahwa ulangan pertama setiap sel tidak membawa biaya awal "
          "(protokol K24), bukan pembanding Romel. K24 alasan 4 tidak dipenuhi oleh pemanasan, karena pada pemanasan "
          f"pasien sudah memiliki {min(r['sebelum'] for r in pem)}–{max(r['sebelum'] for r in pem)} berkas; alasan itu "
          "dipenuhi lewat data persiapan (6.1). Protokol K24 tidak berubah.", "",
          "| Varian | Sel | Pemanasan | Berkas pasien sebelumnya | Rentang 30 ulangan (ulangan `nol` > 0) | Median | "
          "Pemanasan − median |", "|---|---|---|---|---|---|---|"]
    for r in pem:
        nol = "" if r["nol"] is None else f" ({r['nol']})"
        L.append(f"| {r['varian']} | `{r['sel']}` | {A0(r['pemanasan'])} | {r['sebelum']} | {A0(r['min'])}–"
                 f"{A0(r['maks'])}{nol} | {A0(r['median'])} | {B(r['selisih'], 0)} |")
    L += ["", "[KESIMPULAN] Nilai pemanasan berada di dalam rentang ulangan pada 24 sel; selisih terhadap median hanya "
          "puluhan gas, setara keragaman antarulangan. Jadi ulangan pertama setiap sel tidak membawa biaya awal, sesuai "
          "protokol K24.", ""]
    # 7. Temuan dan keterbatasan
    beda = [r[0] for r in rows_k if r[5] != "sesuai"]
    L += ["## 7. Temuan", "",
          f"- [HASIL] {len(beda)} dari {len(rows_k)} klaim tidak berstatus sesuai: {', '.join(beda)}.",
          "- [KESIMPULAN] Rujukan yang tidak memuat klaimnya: K01 (fragmentasi antarfasilitas; sepadan Romel hal. 1), "
          "K02 (rumusan untuk Xia sepadan Dubovitskaya hal. 651), dan K20 (tidak ada pada Rodrigues; sepadan Romel).",
          "- [KESIMPULAN] Sel Tabel 2.2 yang perlu disesuaikan: K03 (mekanisme Xia), K13 (evaluasi keamanan Romel), "
          "dan K25 (baris penelitian ini; R17).",
          "- [KESIMPULAN] Generalisasi yang tidak didukung sumbernya: K05 (“acuan utama”), K14 (“umumnya”), dan K22 "
          "(pola hibrida “dominan” atau “mapan”); K06 hanya sesuai untuk Dubovitskaya. K19 butir ketiga bukan "
          "pengakuan penulis, dan K21 entri pustakanya berbeda dari Springer.",
          "- [KESIMPULAN] Dibandingkan keempat penelitian di Tabel 2.2, yang membedakan penelitian ini adalah "
          "evaluasi keamanan lewat skenario serangan dan audit perangkat, serta pengukuran di blockchain untuk ketiga "
          "mekanisme sekaligus (bagian 2).",
          "- [KESIMPULAN] Terhadap Romel, biaya pencabutan berada pada urutan besaran yang sama, sedangkan pemberian "
          "izin berbeda bentuknya: lurus per berkas pada Varian 1–2 dan tetap pada Varian 3 (bagian 3).",
          f"- [HASIL] Pada data persiapan `osaka`, berkas pertama setiap pasien lebih mahal "
          f"{rentang([r['selisih'] for r in po])} gas daripada berkas berikutnya, dan berkas pertama kontrak menambah "
          f"{rentang([r['thd_pertama'] for r in ko])} gas lagi; Romel {B(romel_beda, 0)} gas (bagian 6.1). "
          "[KESIMPULAN] Pola pertama–berikutnya sama dan orde besarannya setara; pemanasan D1 tidak dipakai untuk "
          "perbandingan ini (bagian 6.3).", "",
          "## 8. Keterbatasan", "",
          "1. Perbandingan dengan Romel hanya pola dan orde besaran, memakai data `osaka` (K32; K40 keputusan ketiga).",
          "2. Perbandingan dengan Rodrigues hanya pola M6, tanpa angka, dan definisi ukurnya berbeda (K41 T10).",
          "3. Kutipan halaman web (Eren dan Springer) tidak bergambar.",
          "4. Lingkup verifikasi hanya penelitian yang dibandingkan di proposal; rujukan teknis lain tidak diperiksa.",
          "5. Pembanding pertama–berikutnya memakai pengamatan satu transaksi per pasien dari data persiapan, bukan "
          "ulangan (bagian 6.1; K42 keputusan ketiga)."]
    return "\n".join(L) + "\n"


def tulis_csv(rel, kepala, isi):
    p = an1.jalur(rel)
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)  # akhir baris CRLF
        w.writerow(kepala)
        w.writerows(isi)
    return rel


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    print("AN9 Tahap 7 (K41): perbandingan dengan penelitian terdahulu")
    print(f"Python {platform.python_version()} ({sys.platform})")
    p = an1.Pemeriksaan()
    try:
        t = {rel: baca_teks(rel, p) for rel in SIDIK}
        for rel, harap in SIDIK_DATA.items():
            p.wajib(f"sidik:{rel}", "isi sama dengan berkas ter-commit", harap, an1.sha256_lf(rel))
        m = an1.muat()
        rows_k, bukti, q = klaim(p)
        ini, _ = sel_ini(t, m, p)
        g = gas(m, t, p)
        rr = romel(g, t, p)
        bt = batas(t, rr, p)
        x6 = m6(rr, p)
        pem = pemanasan(m, t, p)
        per = persiapan(t, p)
        md = tabel_md(rows_k, q, ini, g, rr, bt, x6, pem, per)
        kode_md = set(re.findall(r"\b([KQL]\d\d)\b", md))
        p.wajib("md:kode", "setiap kode K01-K25, Q01-Q15, dan L01-L03 muncul di tabel", "-",
                ",".join(sorted(({r[0] for r in rows_k} | {x[0] for x in q + ini} | {x[0] for x in A.LAIN})
                                - kode_md)) or "-")
        p.wajib("md:pelindungan", "tidak ada kata “perlindungan” (instruksi Project)", "0",
                str(len(re.findall("perlindungan", md, re.I))))
        p.wajib("md:alamat", "tidak ada alamat atau hash berawalan 0x", "0", str(len(re.findall(r"0x[0-9a-fA-F]", md))))
        p.wajib("md:rodrigues", "tidak ada angka hasil Rodrigues (K41 T10)", "-",
                ",".join(re.findall(RODRIGUES_ANGKA, md)) or "-")
        p.wajib("md:mainnet", "frasa “diukur di mainnet” hanya muncul sebagai kutipan larangan (K40 keputusan ketiga)",
                "0", str(len(re.findall(r"(?<![\"“])diukur di \*?mainnet", md, re.I))))
        p.wajib("md:simulasi", "angka simulasi 196/195 tidak dipakai (K40 keputusan kedua)", "0",
                str(len(re.findall(r"(?<![\d.,])19[56](?![\d.,])", md))))
    except an1.Berhenti as ex:
        for b in p.gagal():
            print(f"TIDAK SESUAI  {b[0]}  harapan={b[2]}  hasil={b[3]}")
        print(f"BERHENTI: {ex}. Keluaran tidak ditulis (kode keluar 1).")
        return 1
    keluaran = [
        tulis_csv(f"{D}/an9_klaim.csv", ["kode", "penelitian", "halaman_proposal", "bagian", "klaim", "status",
                                         "bukti", "catatan"], rows_k),
        tulis_csv(f"{D}/an9_bukti.csv", ["kode", "nomor", "sumber", "halaman_cetak", "halaman_pdf", "kutipan"], bukti),
        tulis_csv(f"{D}/an9_kualitatif.csv", ["kode", "penelitian", "aspek", "isi", "bukti"], q + ini),
        tulis_csv(f"{D}/an9_kuantitatif.csv", ["bagian", "butir", "varian", "n", "nilai", "satuan", "keterangan"],
                  kuantitatif(g, rr, bt, x6)),
        tulis_csv(f"{D}/an9_pemanasan.csv", ["varian", "sel", "pemanasan", "berkas_pasien_sebelumnya", "n_ulangan",
                                             "ulangan_nol", "min", "maks", "rerata", "median",
                                             "selisih_pemanasan_median", "di_dalam_rentang"],
                  [[r["varian"], r["sel"], an2.csv_angka(r["pemanasan"]), r["sebelum"], r["n"],
                    "tidak berlaku" if r["nol"] is None else r["nol"], an2.csv_angka(r["min"]),
                    an2.csv_angka(r["maks"]), an2.csv_angka(r["rerata"]), an2.csv_angka(r["median"]),
                    an2.csv_angka(r["selisih"]), "ya" if r["dalam"] else "tidak"] for r in pem]),
        tulis_csv(f"{D}/an9_persiapan.csv", ["data", "varian", "kelompok", "pasien", "jumlah_penerima",
                                             "berkas_pertama", "pembanding", "n_pembanding", "min", "maks",
                                             "median", "selisih", "persen",
                                             "selisih_terhadap_berkas_pertama_pasien"],
                  [[r["data"], r["varian"], r["kelompok"], r["pasien"], r["r"], an2.csv_angka(r["pertama"]),
                    r["pembanding"], r["n"], an2.csv_angka(r["min"]), an2.csv_angka(r["maks"]),
                    an2.csv_angka(r["median"]), an2.csv_angka(r["selisih"]), an2.csv_angka(r["persen"]),
                    an2.csv_angka(r["thd_pertama"])] for r in per]),
        tulis_csv(f"{D}/an9_pemeriksaan.csv", ["butir", "uraian", "harapan", "hasil", "status"],
                  [list(b) + ["sesuai" if b[2] == b[3] else "TIDAK SESUAI"] for b in p.butir]),
    ]
    with open(an1.jalur(f"{D}/an9_tabel.md"), "w", encoding="utf-8", newline="\r\n") as fh:
        fh.write(md)
    keluaran.append(f"{D}/an9_tabel.md")
    hit = Counter(r[5] for r in rows_k)
    print(f"Pemeriksaan AN9: {len(p.butir)} butir, semuanya sesuai; masukan {len(SIDIK) + len(SIDIK_DATA)} berkas "
          f"terperiksa.")
    print(f"  Klaim: {len(rows_k)} ({'; '.join(f'{s} {hit[s]}' for s in A.STATUS if hit[s])}); bukti {len(bukti)}")
    print(f"  M3 osaka: {', '.join(A0(rr['o_m3'][v]) for v in VARIAN)} gas; Romel revokePermission "
          f"{A0(ROMEL['revokePermission'])}")
    print(f"  M2 osaka per berkas: V1 {A0(rr['lin'][('osaka', '1')][1])}, V2 {A0(rr['lin'][('osaka', '2')][1])}; "
          f"Romel grantPermissionBySig {A0(ROMEL['grantPermissionBySig'])} per rekaman")
    print(f"  Batas menurut perkiraan: V1 {bt['1']['batas']}, V2 {bt['2']['batas']}; pemanasan D1 di dalam rentang "
          f"ulangan: {sum(r['dalam'] for r in pem)} dari {len(pem)} sel")
    print("Keluaran (SHA-256 berkas):")
    for rel in keluaran:
        print(f"  {rel:<36} {hashlib.sha256(an1.jalur(rel).read_bytes()).hexdigest()}")
    print("SELESAI: kode keluar 0.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
