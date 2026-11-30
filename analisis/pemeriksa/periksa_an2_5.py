# -*- coding: utf-8 -*-
r"""Pemeriksa AN2-AN5 (langkah 7.2-f, Tahap 7, K41; K41 tambahan versi 61 dan 62).

Ditulis terpisah dari analisis/an1.py ... an5.py dan tidak mengimpornya. Menghitung ulang dari
CSV mentah dan log sesi memakai modul statistics (bilangan float), lalu mencocokkan:
1. seluruh baris CSV keluaran AN2-AN5 (toleransi 1e-5, karena keluaran 6 desimal dari hitungan eksak);
2. tabel md: setiap baris tabel utuh di bagiannya, jumlah baris per bagian, dan angka tampilan
   (pembulatan setengah ke atas; nilai yang jatuh tepat di batas pembulatan diterima ke kedua arah);
3. angka acuan dokumen: Serah Terima Sistem D 5.3 dan 5.7, K41 keputusan kedua, K40 tambahan
   versi 59, dan Laporan tambahan D7 bagian 5;
4. sidik CSV pengukuran sama dengan an1_masukan.csv (keluaran AN1 yang sudah diperiksa di 7.1).
Hanya membaca; tidak menulis berkas apa pun. Pustaka bawaan; Python 3.10 sampai 3.13.

    python3 analisis/pemeriksa/periksa_an2_5.py       (VM atau sandbox)
    py -3.12 analisis\pemeriksa\periksa_an2_5.py      (laptop)
"""
import csv
import hashlib
import io
import re
import statistics as st
import sys
from collections import defaultdict
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from itertools import product
from pathlib import Path

SISTEM = Path(__file__).resolve().parents[2]
UKUR = SISTEM / "results" / "pengukuran"
HASIL = SISTEM / "results" / "analisis"
POLA = re.compile(r"([^;=]+)=([^;]*)")
D1R0 = ("d1:10KB:r0", "d1:100KB:r0", "d1:1MB:r0", "d1:5MB:r0", "d1:10MB:r0")
GAS, HIT, LAT, P3, MED = ("M2", "M3", "D1", "D2"), ("D3", "D4", "D5"), ("M4", "M5", "M6", "D6", "D7"), \
    ("M4", "D6", "D7"), ("M4", "D6", "D7")
temuan = []


def cocok(nama, ok, ket=""):
    temuan.append((nama, bool(ok), ket))


def dekat(a, b, tol=1e-5):
    return abs(float(a) - float(b)) <= tol + 1e-12 * abs(float(b))


def baca(p):
    t = list(csv.reader(io.StringIO(p.read_text(encoding="utf-8"), newline="")))
    return t[0], t[1:]


def tabel(nama):
    k, isi = baca(HASIL / nama)
    return [dict(zip(k, r)) for r in isi]


# ------------------------------------------------------------------ data mentah dan pengecualian
def muat():
    data = []
    for sumber in ("sepolia", "sepolia-d7"):
        for v in "123":
            k, isi = baca(UKUR / sumber / f"varian{v}.csv")
            ix = {n: i for i, n in enumerate(k)}
            for r in isi:
                c = dict(POLA.findall(r[ix["catatan"]]))
                data.append({"sumber": sumber, "v": v, "kode": r[ix["kode_metrik"]], "nomor": int(r[ix["nomor_pengulangan"]]),
                             "nilai": r[ix["nilai"]], "jbp": r[ix["jumlah_berkas_pasien"]],
                             "ukuran": r[ix["ukuran_berkas"]], "c": c, "sel": c["sel"], "sesi": c["sesi"],
                             "pem": c.get("kondisi") == "pertama", "ked": "resmi"})
    _, aturan = baca(UKUR / "pengecualian_data.csv")
    for a in aturan:
        sumber, v = a[1].split("/")[-2], a[1][-5]
        for b in data:
            if (b["sumber"], b["v"], b["sesi"]) == (sumber, v, a[3]) and b["kode"] in a[2].split("|") \
                    and b["jbp"] in a[4].split("|"):
                b["ked"] = a[0]
    return data


def ringkas(x):
    x = sorted(x)
    q = st.quantiles(x, n=4, method="inclusive")
    iqr = q[2] - q[0]
    lo, hi = q[0] - 1.5 * iqr, q[2] + 1.5 * iqr
    return {"n": len(x), "rerata": st.mean(x), "sd": st.stdev(x), "median": st.median(x), "q1": q[0], "q3": q[2],
            "min": x[0], "maks": x[-1], "iqr": iqr, "batas_bawah": lo, "batas_atas": hi,
            "whisker_bawah": min(a for a in x if a >= lo), "whisker_atas": max(a for a in x if a <= hi),
            "n_pencilan": sum(1 for a in x if a < lo or a > hi)}


# ------------------------------------------------------------------ AN2
def sesi_dari(baris):
    return "|".join(str(a) for a in sorted({int(b["sesi"]) for b in baris}))


def hitung_an2(resmi):
    sel = defaultdict(list)
    t2 = {}
    for v in "123":
        bersih = [int(b["nilai"]) for b in resmi if b["v"] == v and b["kode"] == "D1" and b["sel"] in D1R0
                  and b["c"].get("nol", "0") == "0"]
        t2[v] = len({a % 12 for a in bersih}) == 1
    for b in resmi:
        s = "d1:r0" if (b["kode"] == "D1" and b["sel"] in D1R0 and t2[b["v"]]) else b["sel"]
        sel[(b["v"], b["kode"], s)].append(b)
    gas = {}
    for (v, k, s), d in sel.items():
        if k in GAS + HIT:
            x = [int(b["nilai"]) for b in d]
            r = {"n": len(x), "rerata": st.mean(x), "sd": st.stdev(x), "min": min(x), "maks": max(x), "tetap": min(x) == max(x),
                 "nol": None, "rerata_tanpa_nol": None, "n_tanpa_nol": None, "sesi": sesi_dari(d)}
            if k in GAS:
                ada = ["nol" in b["c"] for b in d]
                r["nol"] = "tidak berlaku" if not any(ada) else sum(1 for b in d if int(b["c"]["nol"]) > 0)
                if r["nol"] not in ("tidak berlaku", 0):
                    y = [int(b["nilai"]) for b in d if b["c"]["nol"] == "0"]
                    r["rerata_tanpa_nol"], r["n_tanpa_nol"] = st.mean(y), len(y)
            gas[(v, k, s)] = r
    lat = {}
    for (v, k, s), d in sel.items():
        if k in LAT:
            kena = [b for b in d if int(b["c"].get("rpc_429", "0")) > 0]
            versi = [("total", d)] + ([("total_tanpa_429", [b for b in d if b not in kena])] if kena else [])
            for nama, dd in versi:
                lat[(v, k, s, nama)] = dict(ringkas([float(b["nilai"]) for b in dd]), baris_429=len(kena), d=dd, sesi=sesi_dari(dd))
                if k in P3:
                    lat[(v, k, s, nama.replace("total", "tanpa_rpc"))] = dict(
                        ringkas([float(b["nilai"]) - float(b["c"]["rpc_ms"]) for b in dd]), baris_429=len(kena), sesi=sesi_dari(dd))
    return gas, lat, t2


def periksa_an2(gas, lat, t2):
    for nama in ("an2_gas.csv", "an2_hitungan.csv"):
        rows = tabel(nama)
        salah = []
        for r in rows:
            g = gas.get((r["varian"], r["kode_metrik"], r["sel"]))
            if g is None:
                salah.append(f"tak dikenal {r['varian']} {r['kode_metrik']} {r['sel']}")
                continue
            ok = (int(r["n"]) == g["n"] and r["sesi"] == g["sesi"] and dekat(r["rerata"], g["rerata"]) and dekat(r["sd"], g["sd"])
                  and int(r["min"]) == g["min"] and int(r["maks"]) == g["maks"]
                  and r["nilai_tetap"] == ("ya" if g["tetap"] else "tidak")
                  and r["ulangan_nol"] == ("" if g["nol"] is None else str(g["nol"]))
                  and (r["rerata_tanpa_nol"] == "" if g["rerata_tanpa_nol"] is None else dekat(r["rerata_tanpa_nol"], g["rerata_tanpa_nol"]))
                  and r["n_tanpa_nol"] == ("" if g["n_tanpa_nol"] is None else str(g["n_tanpa_nol"])))
            if not ok:
                salah.append(f"{r['varian']} {r['kode_metrik']} {r['sel']}")
        harap = sum(1 for k in gas if k[1] in (GAS if nama == "an2_gas.csv" else HIT))
        cocok(f"AN2 {nama}", not salah and len(rows) == harap, f"{len(rows)} baris; {salah[:3]}")
    rows = tabel("an2_t2_d1r0.csv")
    cocok("AN2 an2_t2_d1r0.csv: keputusan gabung", all(r["digabung"] == ("ya" if t2[r["varian"]] else "tidak") for r in rows)
          and len(rows) == 15, f"{len(rows)} baris")
    rows = tabel("an2_latensi.csv")
    salah = []
    kolom = ("rerata", "sd", "median", "q1", "q3", "min", "maks", "iqr", "batas_bawah", "batas_atas", "whisker_bawah", "whisker_atas")
    for r in rows:
        g = lat.get((r["varian"], r["kode_metrik"], r["sel"], r["versi"]))
        if g is None or int(r["n"]) != g["n"] or r["sesi"] != g["sesi"] or int(r["baris_429"]) != g["baris_429"] \
                or int(r["n_pencilan"]) != g["n_pencilan"] \
                or not all(dekat(r[c], g[c]) for c in kolom):
            salah.append(f"{r['varian']} {r['kode_metrik']} {r['sel']} {r['versi']}")
    cocok("AN2 an2_latensi.csv", not salah and len(rows) == len(lat), f"{len(rows)} baris, harap {len(lat)}; {salah[:3]}")
    rows = tabel("an2_pencilan.csv")
    harap = set()
    for (v, k, s, nama), g in lat.items():
        if nama == "total":
            for b in g["d"]:
                a = float(b["nilai"])
                if a < g["batas_bawah"] or a > g["batas_atas"]:
                    harap.add((v, k, s, b["nomor"], "bawah" if a < g["batas_bawah"] else "atas", round(a, 6)))
    dapat = {(r["varian"], r["kode_metrik"], r["sel"], int(r["nomor_pengulangan"]), r["posisi"], round(float(r["nilai"]), 6))
             for r in rows}
    cocok("AN2 an2_pencilan.csv", dapat == harap and len(rows) == len(harap), f"{len(rows)} titik, harap {len(harap)}")


# ------------------------------------------------------------------ AN3
def hitung_an3(gas, lat):
    rerata, median, tanpa429_r, tanpa429_m = {}, {}, {}, {}
    for (v, k, s), g in gas.items():
        rerata[(k, s, v)] = g
    for (v, k, s, nama), g in lat.items():
        if nama == "total":
            rerata[(k, s, v)] = g
            median[(k, s, v)] = g["median"]
        if nama == "total_tanpa_429":
            tanpa429_r[(k, s, v)], tanpa429_m[(k, s, v)] = g, g["median"]
    harap = {}
    for (k, s, v) in rerata:
        if v != "1" or k in ("M5", "M6"):
            continue
        for vb, va in (("2", "1"), ("3", "1"), ("3", "2")):
            a, b = rerata[(k, s, va)], rerata[(k, s, vb)]
            harap[(k, s, f"V{vb}-V{va}", "seluruh ulangan")] = (a["rerata"], b["rerata"], a["n"], b["n"])
            if (vb, va) == ("2", "1") and k in GAS and (a.get("rerata_tanpa_nol") is not None or b.get("rerata_tanpa_nol") is not None):
                ra = a["rerata_tanpa_nol"] if a.get("rerata_tanpa_nol") is not None else a["rerata"]
                rb = b["rerata_tanpa_nol"] if b.get("rerata_tanpa_nol") is not None else b["rerata"]
                na = a["n_tanpa_nol"] if a.get("n_tanpa_nol") is not None else a["n"]
                nb = b["n_tanpa_nol"] if b.get("n_tanpa_nol") is not None else b["n"]
                harap[(k, s, f"V{vb}-V{va}", "tanpa nol")] = (ra, rb, na, nb)
            ada = (k, s, va) in tanpa429_r or (k, s, vb) in tanpa429_r
            if ada:
                ta, tb = tanpa429_r.get((k, s, va), a), tanpa429_r.get((k, s, vb), b)
                harap[(k, s, f"V{vb}-V{va}", "tanpa baris 429")] = (ta["rerata"], tb["rerata"], ta["n"], tb["n"])
            if k in MED:
                harap[(k, s, f"V{vb}-V{va}", "median")] = (median[(k, s, va)], median[(k, s, vb)], a["n"], b["n"])
                if ada:
                    harap[(k, s, f"V{vb}-V{va}", "median tanpa baris 429")] = (
                        tanpa429_m.get((k, s, va), median[(k, s, va)]), tanpa429_m.get((k, s, vb), median[(k, s, vb)]),
                        tanpa429_r.get((k, s, va), a)["n"], tanpa429_r.get((k, s, vb), b)["n"])
    return harap


def periksa_an3(harap):
    rows = tabel("an3_selisih.csv")
    salah = []
    for r in rows:
        h = harap.get((r["kode_metrik"], r["sel"], r["pasangan"], r["basis"]))
        if h is None or not (dekat(r["rerata_a"], h[0]) and dekat(r["rerata_b"], h[1]) and dekat(r["selisih"], h[1] - h[0])
                             and dekat(r["persen"], (h[1] - h[0]) / h[0] * 100) and int(r["n_a"]) == h[2] and int(r["n_b"]) == h[3]):
            salah.append(f"{r['kode_metrik']} {r['sel']} {r['pasangan']} {r['basis']}")
    cocok("AN3 an3_selisih.csv", not salah and len(rows) == len(harap), f"{len(rows)} baris, harap {len(harap)}; {salah[:3]}")
    m9 = tabel("an3_m9.csv")
    kunci = {(r["kode_metrik"], r["sel"], r["pasangan"], r["basis"]): r for r in rows}
    harap_m9 = {k for k in harap if k[0] in ("M2", "M3") and k[2] in ("V2-V1", "V3-V1") and k[3] in ("seluruh ulangan", "tanpa nol")}
    cocok("AN3 an3_m9.csv = bagian an3_selisih.csv", len(m9) == len(harap_m9) == 19
          and all(kunci.get((r["kode_metrik"], r["sel"], r["pasangan"], r["basis"])) == r for r in m9), f"{len(m9)} baris")


# ------------------------------------------------------------------ AN4
def hitung_an4(gas, lat, resmi):
    nilai = {}
    for (v, k, s), g in gas.items():
        nilai[("rerata", v, k, s)] = g["rerata"]
    for (v, k, s, nama), g in lat.items():
        if nama == "total":
            nilai[("rerata", v, k, s)], nilai[("median", v, k, s)] = g["rerata"], g["median"]
    mb = {}
    for b in resmi:
        if b["sel"].startswith(("d1:", "m4:")):
            mb[b["sel"]] = int(b["ukuran"]) / 2 ** 20
    uk = ("10KB", "100KB", "1MB", "5MB", "10MB")
    spek = [("ukuran", "D6", [(u, mb[f"d1:{u}:r0"], f"d1:{u}:r0") for u in uk]),
            ("ukuran", "M4", [(u, mb[f"m4:{u}"], f"m4:{u}") for u in uk]),
            ("ukuran", "M6", [(u, mb[f"m4:{u}"], f"m4:{u}") for u in uk])]
    spek += [("n", k, [(f"n{n}", n, f"{p}:n{n}") for n in (1, 10, 50, 100)])
             for k, p in (("M2", "m2"), ("M3", "m3"), ("D5", "m2"), ("D7", "d7"))]
    spek += [("n", "M5", [(f"n{n}", n, f"m2:n{n}") for n in (1, 10, 50)])]
    spek += [("r", "D1", [("r0", 0, "d1:r0")] + [(f"r{r}", r, f"d1:10KB:r{r}") for r in (1, 5, 10)])]
    spek += [("r", k, [(f"r{r}", r, f"d1:10KB:r{r}") for r in (0, 1, 5, 10)]) for k in ("D3", "D4", "D6")]
    sesi_sel = defaultdict(set)
    for b in resmi:
        s = "d1:r0" if (b["kode"] == "D1" and b["sel"] in D1R0) else b["sel"]
        sesi_sel[(b["v"], b["kode"], s)].add(int(b["sesi"]))

    def sesi_teks(*kunci):
        return "|".join(str(a) for a in sorted(set().union(*(sesi_sel[k] for k in kunci))))

    harap, titik_harap = {}, {}
    for basis in ("rerata", "median"):
        for sumbu, k, titik in spek:
            if basis == "median" and k not in LAT:
                continue
            for v in "123":
                if (basis, v, k, titik[0][2]) not in nilai:
                    continue
                (_, x0, s0), (_, x1, s1) = titik[0], titik[-1]
                y0, y1 = nilai[(basis, v, k, s0)], nilai[(basis, v, k, s1)]
                m = (y1 - y0) / (x1 - x0)
                tengah = {t: (nilai[(basis, v, k, s)] - (y0 + m * (x - x0))) / (y0 + m * (x - x0)) * 100 for t, x, s in titik[1:-1]}
                harap[(sumbu, k, v, basis)] = (y0, y1, m, (y1 - y0) / y0 * 100, tengah,
                                               sesi_teks(*[(v, k, s) for _, _, s in titik]))
                for i, (t, x, s) in enumerate(titik):
                    ujung = i in (0, len(titik) - 1)
                    titik_harap[(sumbu, k, v, basis, t)] = (x, nilai[(basis, v, k, s)], y0 + m * (x - x0),
                                                            None if ujung else tengah[t], "ujung" if ujung else "tengah",
                                                            sesi_teks((v, k, s)))
    for basis in ("rerata", "median"):  # K41 T4: M5 n = 100 (sesi 7) disajikan terpisah, bukan bagian garis
        titik_harap[("n", "M5", "3", basis, "n100")] = (100, nilai[(basis, "3", "M5", "m2:n100")], None, None,
                                                        "terpisah (sesi 7)", sesi_teks(("3", "M5", "m2:n100")))
    return harap, titik_harap


def periksa_an4(harap, titik_harap):
    rows = tabel("an4_garis.csv")
    salah = []
    for r in rows:
        h = harap.get((r["sumbu"], r["kode_metrik"], r["varian"], r["basis"]))
        tengah = dict((a.split(":")[0], float(a.split(":")[1])) for a in r["simpangan_tengah_persen"].split("|") if a)
        if h is None or not (dekat(r["y_awal"], h[0]) and dekat(r["y_akhir"], h[1]) and dekat(r["kemiringan"], h[2])
                             and dekat(r["perubahan_ujung_persen"], h[3]) and set(tengah) == set(h[4])
                             and all(dekat(tengah[t], h[4][t]) for t in tengah) and r["sesi"] == h[5]):
            salah.append(f"{r['sumbu']} {r['kode_metrik']} {r['varian']} {r['basis']}")
    cocok("AN4 an4_garis.csv", not salah and len(rows) == len(harap) == 46, f"{len(rows)} garis, harap {len(harap)}; {salah[:3]}")
    titik = tabel("an4_titik.csv")
    salah = []
    for r in titik:
        h = titik_harap.get((r["sumbu"], r["kode_metrik"], r["varian"], r["basis"], r["titik"]))

        def sama(isi, nilai):
            return isi == "" if nilai is None else (isi != "" and dekat(isi, nilai))
        if h is None or not (dekat(r["x"], h[0]) and dekat(r["y_terukur"], h[1]) and sama(r["y_garis"], h[2])
                             and sama(r["simpangan_persen"], h[3]) and r["peran"] == h[4] and r["sesi"] == h[5]):
            salah.append(f"{r['sumbu']} {r['kode_metrik']} {r['varian']} {r['basis']} {r['titik']}")
    cocok("AN4 an4_titik.csv: x, nilai terukur, nilai garis, simpangan, peran, sesi setiap titik",
          not salah and len(titik) == len(titik_harap) == 198, f"{len(titik)} titik, harap {len(titik_harap)}; {salah[:3]}")


# ------------------------------------------------------------------ AN5
def log_sesi(n):
    """(waktu mulai UTC, [RTT median, min, maks] atau None) dari log sesi n."""
    p = UKUR / ("sepolia-d7" if n == 8 else "sepolia") / f"sesi{n:02d}_log.txt"
    teks = p.read_text(encoding="utf-8")
    mulai = re.search(r"sesi \d+ \S (\S+Z) ===", teks.splitlines()[0]).group(1)
    rtt = re.search(r"median 10 eth_blockNumber\): ([0-9,]+) ms \(rentang ([0-9,]+)\S([0-9,]+)", teks)
    return mulai, ([float(rtt.group(i).replace(",", ".")) for i in (1, 2, 3)] if rtt else None)


def periksa_an5(data):
    sesi = {r["sesi"]: r for r in tabel("an5_sesi.csv")}
    _, kor = baca(UKUR / "koreksi_koneksi.csv")
    kor = {a[0]: a for a in kor}
    salah = []
    for n in range(1, 9):
        mulai, rtt = log_sesi(n)
        r = sesi.get(str(n), {})
        di_sesi = [b for b in data if b["sesi"] == str(n)]
        lain = defaultdict(int)
        for b in di_sesi:
            if b["ked"] != "resmi":
                lain[b["ked"]] += 1
        ok = r.get("mulai_utc") == mulai and int(r.get("baris_resmi", -1)) == sum(1 for b in di_sesi if b["ked"] == "resmi") \
            and int(r.get("baris_lain", -1)) == sum(lain.values()) \
            and r.get("kedudukan_lain") == "|".join(f"{k}:{c}" for k, c in sorted(lain.items())) \
            and r.get("koneksi_terkoreksi") == (kor[str(n)][3] if str(n) in kor else r.get("koneksi_tercatat"))
        if rtt:
            ok = ok and all(dekat(r[c], x) for c, x in zip(("rtt_median_ms", "rtt_min_ms", "rtt_maks_ms"), rtt))
        else:
            ok = ok and r.get("rtt_median_ms") == ""
        if not ok:
            salah.append(n)
    cocok("AN5 an5_sesi.csv (waktu mulai dan RTT dari log; baris resmi dan lain; koneksi terkoreksi)",
          not salah and len(sesi) == 8, str(salah))
    m5 = tabel("an5_m5_sesi.csv")
    salah = []
    for r in m5:
        d = [float(b["nilai"]) for b in data if b["v"] == "3" and b["kode"] == "M5" and b["sesi"] == r["sesi"]
             and b["ked"] == r["kedudukan"] and not b["pem"]]
        g = ringkas(d)
        if int(r["n"]) != g["n"] or not all(dekat(r[c], g[c]) for c in ("rerata", "sd", "median", "q1", "q3", "min", "maks")):
            salah.append(r["sesi"])
    cocok("AN5 an5_m5_sesi.csv", not salah and [r["sesi"] for r in m5] == ["4", "7", "8"], str(salah))
    lam = tabel("an5_lampiran_d7.csv")
    salah, gabung = [], defaultdict(list)
    for r in lam:
        if r["varian"] == "gabungan":
            continue
        ked, sumber = ("D7-lama-n100-sesi7", "sepolia") if r["sesi"] == "7" else ("resmi", "sepolia-d7")
        d = [b for b in data if b["sumber"] == sumber and b["v"] == r["varian"] and b["kode"] == "D7" and b["ked"] == ked
             and not b["pem"] and b["jbp"] == "100"]
        x = [float(b["nilai"]) for b in d]
        baca_ = [float(b["c"]["rpc_ms"]) / float(b["c"]["rpc"]) for b in d]
        sisa = [float(b["nilai"]) - float(b["c"]["rpc_ms"]) - float(b["c"]["kirim_ms"]) for b in d]
        gabung[r["sesi"]] += baca_
        if not (int(r["n"]) == len(d) == 30 and dekat(r["rerata"], st.mean(x)) and dekat(r["sd"], st.stdev(x))
                and dekat(r["median"], st.median(x)) and dekat(r["median_per_baca"], st.median(baca_))
                and dekat(r["median_sisa"], st.median(sisa)) and int(r["baris_429"]) == sum(1 for b in d if "rpc_429" in b["c"])):
            salah.append(f"{r['sesi']} V{r['varian']}")
    for r in lam:
        if r["varian"] == "gabungan" and not dekat(r["median_per_baca"], st.median(gabung[r["sesi"]])):
            salah.append(f"{r['sesi']} gabungan")
    cocok("AN5 an5_lampiran_d7.csv", not salah and len(lam) == 8, str(salah))


# ------------------------------------------------------------------ angka acuan dokumen
def bulat(x, d):
    return Decimal(str(float(x))).quantize(Decimal(1).scaleb(-d), rounding=ROUND_HALF_UP)


def periksa_acuan(gas, lat, harap3, harap4, data):
    def g(v, k, s):
        return gas[(v, k, s)]

    def lt(v, k, s, versi="total"):
        return lat[(v, k, s, versi)]

    acuan = [  # (nama, nilai terhitung, harapan dokumen, desimal)
        ("5.7 M2 V1 n1 rerata", g("1", "M2", "m2:n1")["rerata"], "798521", 0), ("5.7 M2 V1 n1 sd", g("1", "M2", "m2:n1")["sd"], "7", 0),
        ("5.7 M2 V1 n100 rerata", g("1", "M2", "m2:n100")["rerata"], "66735676", 0),
        ("5.7 M2 V1 n100 sd", g("1", "M2", "m2:n100")["sd"], "73510", 0), ("5.7 M2 V1 n100 nol", g("1", "M2", "m2:n100")["nol"], "13", 0),
        ("5.7 M3 V1", g("1", "M3", "m3:n1")["rerata"], "29971", 0), ("5.7 M3 V2", g("2", "M3", "m3:n1")["rerata"], "29993", 0),
        ("5.7 M3 V3", g("3", "M3", "m3:n1")["rerata"], "29993", 0), ("5.7 M3 V1 sd", g("1", "M3", "m3:n1")["sd"], "4", 0),
        ("5.7 garis M2 V1 per berkas", harap4[("n", "M2", "1", "rerata")][2], "666032", 0),
        ("5.7 D7 V1 n100 rerata", lt("1", "D7", "d7:n100")["rerata"], "4100.0", 1),
        ("5.7 D7 V1 n100 sd", lt("1", "D7", "d7:n100")["sd"], "1221.2", 1),
        ("5.7 D7 V1 n100 median", lt("1", "D7", "d7:n100")["median"], "3654.0", 1),
        ("5.7 D7 V3 n100 rerata", lt("3", "D7", "d7:n100")["rerata"], "211.6", 1),
        ("5.7 D7 V3 n100 sd", lt("3", "D7", "d7:n100")["sd"], "51.2", 1),
        ("5.7 D7 V2 n10 rerata", lt("2", "D7", "d7:n10")["rerata"], "834.2", 1),
        ("5.7 D7 V2 n10 sd", lt("2", "D7", "d7:n10")["sd"], "360.3", 1),
        ("5.7 D7 V2 n10 tanpa 429", lt("2", "D7", "d7:n10", "total_tanpa_429")["rerata"], "804.9", 1),
        ("5.7 D7 V2 n10 tanpa 429 sd", lt("2", "D7", "d7:n10", "total_tanpa_429")["sd"], "328.3", 1),
        ("5.7 D7 V2 n10 tanpa 429 n", lt("2", "D7", "d7:n10", "total_tanpa_429")["n"], "29", 0),
        ("v59 D7 n1 V3", lt("3", "D7", "d7:n1")["rerata"], "206.4", 1), ("v59 D7 n1 V1", lt("1", "D7", "d7:n1")["rerata"], "123.6", 1),
        ("v59 D7 n1 V2", lt("2", "D7", "d7:n1")["rerata"], "149.1", 1),
        ("v59 D7 n100 V2", lt("2", "D7", "d7:n100")["rerata"], "6516.9", 1),
        ("K41 M9 M2 n50 V2-V1", harap3[("M2", "m2:n50", "V2-V1", "seluruh ulangan")][1] - harap3[("M2", "m2:n50", "V2-V1", "seluruh ulangan")][0], "-1214", 0),
        ("K41 M9 M2 n100 V2-V1", harap3[("M2", "m2:n100", "V2-V1", "seluruh ulangan")][1] - harap3[("M2", "m2:n100", "V2-V1", "seluruh ulangan")][0], "47379", 0),
    ]
    for nama, x, h, d in acuan:
        cocok(f"acuan {nama}", bulat(x, d) == Decimal(h), f"{bulat(x, d)} (dok {h})")
    for nama, (a, b), h in (("K41 struktural n50 kira-kira +13.100", harap3[("M2", "m2:n50", "V2-V1", "tanpa nol")][:2], 13100),
                            ("K41 struktural n100 kira-kira +25.800", harap3[("M2", "m2:n100", "V2-V1", "tanpa nol")][:2], 25800)):
        cocok(f"acuan {nama}", abs((b - a) - h) <= 100, f"{b - a:.0f}")
    resmi = [b for b in data if b["ked"] == "resmi" and not b["pem"]]
    med = {v: st.median([int(b["nilai"]) for b in resmi if b["v"] == v and b["kode"] == "M2" and b["sel"] == "m2:n100"]) for v in "12"}
    cocok("acuan 5.7 median M2 n100 (koreksi) 66.793.095 dan 66.819.012",
          (bulat(med["1"], 0), bulat(med["2"], 0)) == (Decimal(66793095), Decimal(66819012)), f"{med['1']}; {med['2']}")
    nol = {(v, k, s): g["nol"] for (v, k, s), g in gas.items() if isinstance(g["nol"], int) and g["nol"] > 0}
    harap_nol = {("1", "D1", "d1:10KB:r10"): 3, ("2", "D1", "d1:r0"): 1, ("2", "D1", "d1:10KB:r10"): 1, ("2", "D2", "d2:r1"): 2,
                 ("2", "D2", "d2:r5"): 1, ("1", "M2", "m2:n10"): 1, ("1", "M2", "m2:n50"): 2, ("1", "M2", "m2:n100"): 13,
                 ("2", "M2", "m2:n10"): 1, ("2", "M2", "m2:n50"): 4, ("2", "M2", "m2:n100"): 7}
    cocok("acuan 5.3 ulangan nol > 0 pada data resmi", nol == harap_nol, str(sorted(set(nol.items()) ^ set(harap_nol.items()))))
    n429 = [(b["v"], b["kode"], b["sel"], b["nomor"]) for b in resmi if b["kode"] in LAT and "rpc_429" in b["c"]]
    cocok("acuan 5.3 satu baris rpc_429 pada data resmi (D7 V2 n10 ulangan 1)", n429 == [("2", "D7", "d7:n10", 1)], str(n429))
    lama = [b["v"] for b in data if b["ked"] == "D7-lama-n100-sesi7" and "rpc_429" in b["c"]]
    cocok("acuan 5.3 baris rpc_429 D7 n100 sesi 7 (3, 6, 2)", [lama.count(v) for v in "123"] == [3, 6, 2], str([lama.count(v) for v in "123"]))
    jeda = [b["v"] for b in resmi if b["kode"] == "D7" and "jeda_ms" in b["c"]]
    cocok("acuan 5.3 jeda_ms D7 sesi 8 (V1 7, V2 10)", [jeda.count(v) for v in "123"] == [7, 10, 0], str([jeda.count(v) for v in "123"]))
    lam = {(r["sesi"], r["varian"]): r for r in tabel("an5_lampiran_d7.csv")}
    lap = [("7", "1", "rerata", "5563.8"), ("8", "1", "rerata", "4100.0"), ("7", "2", "rerata", "9543.9"), ("8", "2", "rerata", "6516.9"),
           ("7", "3", "rerata", "795.6"), ("8", "3", "rerata", "211.6"), ("7", "1", "median", "5470.5"), ("8", "1", "median", "3654.0"),
           ("7", "2", "median", "8144.2"), ("8", "2", "median", "6152.9"), ("7", "3", "median", "230.3"), ("8", "3", "median", "206.0"),
           ("7", "1", "median_per_baca", "24.7"), ("8", "1", "median_per_baca", "23.0"), ("7", "2", "median_per_baca", "23.8"),
           ("8", "2", "median_per_baca", "22.9"), ("7", "3", "median_per_baca", "23.3"), ("8", "3", "median_per_baca", "22.3"),
           ("7", "1", "median_sisa", "2865.9"), ("8", "1", "median_sisa", "1253.4"), ("7", "2", "median_sisa", "3034.0"),
           ("8", "2", "median_sisa", "1450.3"), ("7", "3", "median_sisa", "171.9"), ("8", "3", "median_sisa", "157.4"),
           ("7", "gabungan", "median_per_baca", "23.9"), ("8", "gabungan", "median_per_baca", "22.9")]
    beda = [f"{s} {v} {k}" for s, v, k, h in lap if bulat(lam[(s, v)][k], 1) != Decimal(h)]
    cocok("acuan Laporan tambahan D7 bagian 5 (26 angka) dan v59", not beda, str(beda))
    m5 = {r["sesi"]: r for r in tabel("an5_m5_sesi.csv")}
    lap5 = [("4", "median", "7.47"), ("7", "median", "7.07"), ("7", "q1", "6.33"), ("7", "q3", "7.85"), ("7", "min", "5.40"),
            ("7", "maks", "9.53"), ("8", "median", "4.09"), ("8", "min", "2.02"), ("8", "maks", "12.12")]
    beda = [f"{s} {k}" for s, k, h in lap5 if bulat(m5[s][k], 2) != Decimal(h)]
    cocok("acuan Laporan tambahan D7 bagian 5: M5 per sesi", not beda, str(beda))
    rtt = {r["sesi"]: r["rtt_median_ms"] for r in tabel("an5_sesi.csv")}
    cocok("acuan v59 RTT sesi 7 23,7 dan sesi 8 23,3", (bulat(rtt["7"], 1), bulat(rtt["8"], 1)) == (Decimal("23.7"), Decimal("23.3")))


# ------------------------------------------------------------------ tabel md
def angka_id(x, d):
    s = format(bulat(x, d), f",.{d}f").replace(",", "\x00").replace(".", ",").replace("\x00", ".")
    return s.replace("-", "−")


def bertanda(x, d):
    """Tanda + atau minus; angka yang terbulatkan menjadi nol ditulis tanpa tanda."""
    if bulat(x, d) == 0:
        return angka_id(0, d)
    return ("+" if float(x) > 0 else "") + angka_id(x, d)


def calon(x, d, f=angka_id):
    """Tampilan untuk x dan dua tetangga sejauh 1e-9 relatif: hitungan float di sini bisa jatuh tepat
    di batas pembulatan yang pada hitungan eksak AN2-AN5 terbulatkan ke arah lain (mis. 178,25)."""
    e = 1e-9 * max(1.0, abs(float(x)))
    return sorted({f(float(x) + k * e, d) for k in (-1, 0, 1)})


def ada(teks, *bagian):
    pilihan = [(b,) if isinstance(b, str) else b for b in bagian]
    return any("".join(p) in teks for p in product(*pilihan))


SATUAN = {"M2": ("gas", 0), "M3": ("gas", 0), "D1": ("gas", 0), "D2": ("gas", 0), "D3": ("bita", 0), "D4": ("operasi", 1),
          "D5": ("operasi", 1), "M4": ("ms", 1), "M5": ("ms", 1), "M6": ("ms", 1), "D6": ("ms", 1), "D7": ("ms", 1)}
PER = {"ukuran": "MB", "n": "berkas", "r": "penerima"}


def label_titik(sumbu, t):
    if sumbu == "ukuran":
        return t.replace("KB", " KB").replace("MB", " MB")
    return f"*{t[0]}* = {t[1:]}"


def tanda(x):
    return 0 if abs(float(x)) < 1e-9 else (1 if float(x) > 0 else -1)


def ukuran(u):
    return u.replace("KB", " KB").replace("MB", " MB")


def label_sel(s):
    a = s.split(":")
    if a[0] in ("m2", "m3", "d7"):
        return f"*n* = {a[1][1:]}"
    if s == "d1:r0":
        return "*r* = 0 (5 ukuran)"
    if a[0] == "d1":
        return f"{ukuran(a[1])}, *r* = {a[2][1:]}"
    if a[0] == "d2":
        return f"*r* = {a[1][1:]}"
    return ukuran(a[1])


def pasangan(p):
    return p.replace("-", " − ")


class Md:
    """Mencocokkan baris tabel utuh di dalam bagian (judul ## dan ###) tertentu, dan jumlah baris per bagian.
    Baris kepala tabel tidak dihitung; pencocokan utuh mencegah angka kembar di baris lain ikut meluluskan."""

    def __init__(self, nama):
        self.nama, self.hilang, self.jumlah = nama, [], []
        self.teks = (HASIL / nama).read_text(encoding="utf-8")
        self.bag, h2, h3 = defaultdict(list), "", ""
        for t in self.teks.splitlines():
            if t.startswith("## "):
                h2, h3 = t, ""
            elif t.startswith("### "):
                h3 = t
            elif t.startswith("|---"):
                self.bag[(h2, h3)].pop()
            elif t.startswith("| "):
                self.bag[(h2, h3)].append(t)

    def isi(self, h2, h3=""):
        return [t for (a, b), rows in self.bag.items() if a.startswith(h2) and b.startswith(h3) for t in rows]

    def baris(self, ket, h2, h3, *pola):
        isi = set(self.isi(h2, h3))
        if not any("".join(p) in isi for p in product(*[(x,) if isinstance(x, str) else x for x in pola])):
            self.hilang.append(ket)

    def awal_berisi(self, ket, h2, h3, awal, *pola):
        rows = [t for t in self.isi(h2, h3) if t.startswith(awal)]
        if len(rows) != 1 or not ada(rows[0], *pola):
            self.hilang.append(ket)

    def hitung(self, h2, h3, harap):
        n = len(self.isi(h2, h3))
        if n != harap:
            self.jumlah.append(f"{(h2 + ' ' + h3).strip()[:50]}: {n} baris, harap {harap}")

    def lapor(self, ket):
        cocok(f"md {self.nama}: {ket}", not self.hilang and not self.jumlah, str((self.hilang + self.jumlah)[:4]))


def md_an2(gas, lat, resmi):
    m = Md("an2_tabel.md")
    sel_gh = sorted({(k, s) for (_, k, s) in gas})
    for k, s in sel_gh:
        g = [gas[(v, k, s)] for v in "123"]
        pola = [f"| {k} | {label_sel(s)} | {g[0]['n']} | "]
        for i, x in enumerate(g):
            pola += [calon(x["rerata"], 0), " (tetap)"] if (k in HIT and x["tetap"]) else \
                [calon(x["rerata"], 0), " ± ", calon(x["sd"], 0)]
            pola.append(" | " if i < 2 else " |")
        m.baris(f"{k} {s}", "## Gas per sel" if k in GAS else "## Bita dan operasi", "", *pola)
        for v, x in zip("123", g):
            if isinstance(x["nol"], int) and x["nol"] > 0:
                m.baris(f"nol {k} {s} V{v}", "## Ulangan `nol`", "", f"| {k} | {label_sel(s)} | {v} | {x['nol']} | ",
                        calon(x["rerata_tanpa_nol"], 0), f" ({x['n_tanpa_nol']}) |")
    m.hitung("## Gas per sel", "", sum(1 for k, _ in sel_gh if k in GAS))
    m.hitung("## Bita dan operasi", "", sum(1 for k, _ in sel_gh if k in HIT))
    m.hitung("## Ulangan `nol`", "", sum(1 for x in gas.values() if isinstance(x["nol"], int) and x["nol"] > 0))
    sel_lat = sorted({(k, s) for (_, k, s, versi) in lat if versi == "total"})
    for judul, versi, kode in (("## Latensi per sel", "total", LAT), ("## Pelengkap P-3", "tanpa_rpc", P3)):
        for k, s in sel_lat:
            if k not in kode:
                continue
            g = [lat[(v, k, s, versi)] for v in "123" if (v, k, s, versi) in lat]
            p1 = [f"| {label_sel(s)} | {', '.join(g[0]['sesi'].split('|'))} | {g[0]['n']} | "]
            p2 = [f"| {label_sel(s)} | "]
            for i, x in enumerate(g):
                akhir = " | " if i < len(g) - 1 else " |"
                p1 += [calon(x["rerata"], 1), " ± ", calon(x["sd"], 1), akhir]
                p2 += [calon(x["median"], 1), " [", calon(x["q1"], 1), "; ", calon(x["q3"], 1), "]", akhir]
            m.baris(f"{versi} {k} {s}", judul, f"### {k} ", *p1)
            m.baris(f"{versi} {k} {s} median", judul, f"### {k} ", *p2)
        for k in kode:
            m.hitung(judul, f"### {k} ", 2 * sum(1 for kk, _ in sel_lat if kk == k))
    nama_versi = {"total": "total", "tanpa_rpc": "P-3", "total_tanpa_429": "total, tanpa baris 429",
                  "tanpa_rpc_tanpa_429": "P-3, tanpa baris 429"}
    n429 = n_pc = 0
    for (v, k, s, versi), x in lat.items():
        if x["baris_429"] > 0:
            n429 += 1
            m.baris(f"429 {k} {s} V{v} {versi}", "## Sel yang memuat baris `rpc_429`", "",
                    f"| {k} | {label_sel(s)} | {v} | {nama_versi[versi]} | {x['baris_429']} | {x['n']} | ",
                    calon(x["rerata"], 1), " ± ", calon(x["sd"], 1), " | ", calon(x["median"], 1), " [",
                    calon(x["q1"], 1), "; ", calon(x["q3"], 1), "] |")
        if versi != "total":
            continue
        m.baris(f"min-maks {k} {s} V{v}", "## Nilai terkecil dan terbesar", "",
                f"| {k} | {label_sel(s)} | {v} | {angka_id(x['min'], 1)} | {angka_id(x['maks'], 1)} |")
        if x["n_pencilan"] > 0:
            n_pc += 1
            luar = sorted((b["nomor"], float(b["nilai"])) for b in x["d"]
                          if not x["batas_bawah"] <= float(b["nilai"]) <= x["batas_atas"])
            m.baris(f"pencilan {k} {s} V{v}", "## Pencilan", "", f"| {k} | {label_sel(s)} | {v} | {len(luar)} | "
                    + "; ".join(f"{no}: {angka_id(a, 1)}" for no, a in luar) + " |")
    m.hitung("## Sel yang memuat baris `rpc_429`", "", n429)
    m.hitung("## Pencilan", "", n_pc)
    m.hitung("## Nilai terkecil dan terbesar", "", sum(1 for x in lat if x[3] == "total"))
    for v in "123":
        rerata_bersih, residu, n_total = [], set(), 0
        for u in ("10KB", "100KB", "1MB", "5MB", "10MB"):
            d = [b for b in resmi if b["v"] == v and b["kode"] == "D1" and b["sel"] == f"d1:{u}:r0"]
            x = [int(b["nilai"]) for b in d]
            if any("nol" in b["c"] for b in d):
                nol, y = sum(1 for b in d if int(b["c"]["nol"]) > 0), [int(b["nilai"]) for b in d if b["c"]["nol"] == "0"]
            else:
                nol, y = "tidak berlaku", x
            rerata_bersih.append(st.mean(y))
            residu |= {a % 12 for a in y}
            n_total += len(x)
            m.baris(f"T2 V{v} {u}", "## Pemeriksaan T2", "", f"| {v} | {ukuran(u)} | {len(x)} | {nol} | ",
                    calon(st.mean(x), 1), " | ", calon(st.mean(y), 1), f" ({len(y)}) |")
        satu = len(residu) == 1
        m.baris(f"T2 V{v} ringkas", "## Pemeriksaan T2", "", f"| {v} | {', '.join(str(a) for a in sorted(residu))} | ",
                calon(max(rerata_bersih) - min(rerata_bersih), 1),
                f" | {'terpenuhi' if satu else 'tidak terpenuhi'} | {'digabung (' + str(n_total) + ' ulangan)' if satu else 'tidak digabung'} |")
    m.hitung("## Pemeriksaan T2", "", 18)
    m.lapor("seluruh tabel, baris utuh per bagian dan jumlah baris")


def md_an3(harap3, gas):
    m = Md("an3_tabel.md")
    sel3 = list(dict.fromkeys((k, s) for (k, s, _, basis) in harap3 if basis == "seluruh ulangan"))
    urut = ("V2-V1", "V3-V1", "V3-V2")

    def tampil(a, b, d):
        return [calon(b - a, d, bertanda), " (", calon((b - a) / a * 100, 1, bertanda), "%)"]

    def tiga(k, s, basis, d):
        pola = [f"| {label_sel(s)} | "]
        for i, p in enumerate(urut):
            pola += tampil(*harap3[(k, s, p, basis)][:2], d) + [" | " if i < 2 else " |"]
        return pola

    beda = 0
    for k, s in sel3:
        m.baris(f"{k} {s}", f"## {k} (", "", *tiga(k, s, "seluruh ulangan", 1 if k in LAT else 0))
        if k in MED:
            m.baris(f"median {k} {s}", "## Pelengkap median", f"### {k} (ms), dari median", *tiga(k, s, "median", 1))
            for p in urut:
                r, md = harap3[(k, s, p, "seluruh ulangan")][:2], harap3[(k, s, p, "median")][:2]
                if tanda(r[1] - r[0]) != tanda(md[1] - md[0]):
                    beda += 1
                    m.baris(f"tanda {k} {s} {p}", "## Pelengkap median", "### Pasangan dengan tanda",
                            f"| {k} | {label_sel(s)} | {pasangan(p)} | ", *tampil(*r, 1), " | ", *tampil(*md, 1), " |")
    for k in GAS + HIT + ("M4", "D6", "D7"):
        m.hitung(f"## {k} (", "", sum(1 for kk, _ in sel3 if kk == k))
    for k in MED:
        m.hitung("## Pelengkap median", f"### {k} (ms), dari median", sum(1 for kk, _ in sel3 if kk == k))
    m.hitung("## Pelengkap median", "### Pasangan dengan tanda", beda)
    n_nol = n429 = 0
    for (k, s, p, basis), (a, b, na, nb) in harap3.items():
        semua = harap3[(k, s, p, "seluruh ulangan")][:2]
        if basis == "tanpa nol":
            n_nol += 1
            nol = "; ".join(str(gas[(v, k, s)]["nol"]) for v in "12")
            m.baris(f"tanpa nol {k} {s}", "## Pelengkap: V2 − V1 tanpa `nol`", "", f"| {k} | {label_sel(s)} | {nol} | ",
                    *tampil(*semua, 0), " | ", *tampil(a, b, 0), f" ({na}; {nb}) |")
        if basis == "tanpa baris 429":
            n429 += 1
            med, medt = harap3[(k, s, p, "median")][:2], harap3[(k, s, p, "median tanpa baris 429")][:2]
            m.baris(f"tanpa 429 {k} {s} {p}", "## Pelengkap: selisih tanpa baris 429", "",
                    f"| {k} | {label_sel(s)} | {pasangan(p)} | ", *tampil(*semua, 1), " | ", *tampil(a, b, 1),
                    f" ({na}; {nb}) | ", *tampil(*med, 1), " | ", *tampil(*medt, 1), " |")
    m.hitung("## Pelengkap: V2 − V1 tanpa `nol`", "", n_nol)
    m.hitung("## Pelengkap: selisih tanpa baris 429", "", n429)
    n_m9 = 0
    for k, s in sel3:
        if k in ("M2", "M3"):
            n_m9 += 1
            nol = "; ".join(str(gas[(v, k, s)]["nol"]) for v in "12")
            tn = harap3.get((k, s, "V2-V1", "tanpa nol"))
            m.baris(f"M9 {k} {s}", "## M9", "", f"| {k} | {label_sel(s)} | {nol} | ",
                    *tampil(*harap3[(k, s, "V2-V1", "seluruh ulangan")][:2], 0), " | ",
                    *(tampil(tn[0], tn[1], 0) if tn else ["—"]), " | ",
                    *tampil(*harap3[(k, s, "V3-V1", "seluruh ulangan")][:2], 0), " |")
    m.hitung("## M9", "", n_m9)
    m.lapor("seluruh tabel, baris utuh per bagian dan jumlah baris")


def md_an4(harap4, titik4):
    m = Md("an4_tabel.md")
    judul = {"ukuran": "## Sumbu ukuran", "n": "## Sumbu jumlah berkas", "r": "## Sumbu jumlah penerima"}
    basis_teks = {"rerata": "rata-rata", "median": "median"}
    jumlah, beda = defaultdict(int), 0
    for (sumbu, k, v, basis), (y0, y1, mr, ub, tengah, sesi) in harap4.items():
        satuan, d = SATUAN[k]
        ujung = [kk[4] for kk, h in titik4.items() if kk[:4] == (sumbu, k, v, basis) and h[4] == "ujung"]
        pola = [f"| {k} | {v} | {basis_teks[basis]} | {label_titik(sumbu, ujung[0])} dan {label_titik(sumbu, ujung[1])} | ",
                calon(mr, d, bertanda), f" {satuan}/{PER[sumbu]} | ", calon(ub, 1, bertanda), "% | "]
        for i, (t, simp) in enumerate(tengah.items()):
            pola += [f"{label_titik(sumbu, t)}: ", calon(simp, 1, bertanda), "%", "; " if i < len(tengah) - 1 else ""]
        pola.append(f" | {', '.join(sesi.split('|'))} |")
        m.baris(f"{sumbu} {k} V{v} {basis}", judul[sumbu], "", *pola)
        jumlah[sumbu] += 1
        if basis == "rerata" and (sumbu, k, v, "median") in harap4:
            hm = harap4[(sumbu, k, v, "median")]
            if tanda(mr) != tanda(hm[2]):
                beda += 1
                m.baris(f"tanda {sumbu} {k} V{v}", "## Garis dengan tanda", "", f"| {sumbu} | {k} | {v} | ",
                        calon(mr, d, bertanda), f" {satuan}/{PER[sumbu]} (", calon(ub, 1, bertanda), "%) | ",
                        calon(hm[2], d, bertanda), f" {satuan}/{PER[sumbu]} (", calon(hm[3], 1, bertanda), "%) |")
    for sumbu, n in jumlah.items():
        m.hitung(judul[sumbu], "", n)
    m.hitung("## Garis dengan tanda", "", beda)
    for basis in ("rerata", "median"):
        m.baris(f"terpisah M5 {basis}", "## Titik yang disajikan terpisah", "",
                f"| M5 | 3 | *n* = 100 | {basis_teks[basis]} | ", calon(titik4[("n", "M5", "3", basis, "n100")][1], 1),
                " ms | terpisah (sesi 7); tidak dipakai untuk garis |")
    m.hitung("## Titik yang disajikan terpisah", "", 2)
    m.lapor("seluruh tabel, baris utuh per bagian dan jumlah baris")


def md_an5(data):
    m = Md("an5_tabel.md")
    for n in range(1, 9):
        mulai, rtt = log_sesi(n)
        w = datetime.strptime(mulai, "%Y-%m-%dT%H:%M:%S.%fZ") + timedelta(hours=7)
        resmi = sum(1 for b in data if b["sesi"] == str(n) and b["ked"] == "resmi")
        rtt_teks = "—" if rtt is None else f"{angka_id(rtt[0], 1)} ({angka_id(rtt[1], 1)}–{angka_id(rtt[2], 1)})"
        m.awal_berisi(f"sesi {n}", "## Sesi pengukuran", "", f"| {n} | {w.day:02d}/{w.month:02d} {w.hour:02d}.{w.minute:02d} | ",
                      f" | {rtt_teks} | {angka_id(resmi, 0)} | ")
    m.hitung("## Sesi pengukuran", "", 8)
    for r in tabel("an5_m5_sesi.csv"):
        m.baris(f"M5 sesi {r['sesi']}", "## M5 per sesi", "", f"| {r['sesi']} | {r['kedudukan']} | {r['tingkat_n']} | {r['n']} | ",
                calon(r["median"], 2), " [", calon(r["q1"], 2), "; ", calon(r["q3"], 2), "] | ", calon(r["rerata"], 2), " ± ",
                calon(r["sd"], 2), " | ", calon(r["min"], 2), "–", calon(r["maks"], 2), " |")
    m.hitung("## M5 per sesi", "", 3)
    lam = {(r["sesi"], r["varian"]): r for r in tabel("an5_lampiran_d7.csv")}

    def ubah(a, b, kolom, sd=False, persen=True):
        x, y = float(lam[a][kolom]), float(lam[b][kolom])
        pola = [calon(x, 1)] + ([" ± ", calon(lam[a]["sd"], 1)] if sd else []) + [" → ", calon(y, 1)] \
            + ([" ± ", calon(lam[b]["sd"], 1)] if sd else [])
        return pola + ([" (", calon((y - x) / x * 100, 1, bertanda), "%)"] if persen else [])

    for awal, kolom, sd, persen in (("| Rata-rata ± SD | ", "rerata", True, True), ("| Median | ", "median", False, True),
                                    ("| Median waktu per pembacaan (`rpc_ms` / `rpc`) | ", "median_per_baca", False, False),
                                    ("| Median sisa di luar pembacaan klien dan pengiriman | ", "median_sisa", False, True)):
        pola = [awal]
        for i, v in enumerate("123"):
            pola += ubah(("7", v), ("8", v), kolom, sd, persen) + [" | " if i < 2 else " |"]
        m.baris(f"lampiran {kolom}", "## Lampiran pelaksanaan", "", *pola)
    m.baris("lampiran 429", "## Lampiran pelaksanaan", "",
            "| Baris ber-429 | " + " | ".join(f"{lam[('7', v)]['baris_429']} → {lam[('8', v)]['baris_429']}" for v in "123") + " |")
    m.hitung("## Lampiran pelaksanaan", "", 5)
    if not ada(m.teks, "sesi 7 ", calon(lam[("7", "gabungan")]["median_per_baca"], 1), " ms, sesi 8 ",
               calon(lam[("8", "gabungan")]["median_per_baca"], 1), " ms"):
        m.hilang.append("lampiran gabungan")
    _, aturan = baca(UKUR / "pengecualian_data.csv")
    alasan = dict((a[0], a[11]) for a in aturan)
    for kel, teks in alasan.items():
        m.baris(f"kejadian {kel}", "## Kejadian pengukuran", "", f"| `{kel}` | {teks} |")
    m.hitung("## Kejadian pengukuran", "", len(alasan))
    m.lapor("seluruh tabel, baris utuh per bagian dan jumlah baris")


def periksa_masukan():
    salah = []
    rows = tabel("an1_masukan.csv")
    for r in rows:
        if hashlib.sha256((SISTEM / r["berkas"]).read_bytes().replace(b"\r\n", b"\n")).hexdigest() != r["sha256_isi_lf"]:
            salah.append(r["berkas"])
    cocok("masukan: CSV pengukuran sama dengan sidik di an1_masukan.csv (AN1, terperiksa di 7.1)",
          not salah and len(rows) == 12, f"{len(rows)} berkas; {salah}")


def main():
    if hasattr(sys.stdout, "reconfigure"):  # konsol atau berkas Windows: karakter di luar kode halaman jadi "?"
        sys.stdout.reconfigure(errors="replace")
    print("Pemeriksa AN2-AN5 (7.2-f): hitung ulang terpisah, cocokkan keluaran dan angka acuan dokumen")
    periksa_masukan()
    data = muat()
    resmi = [b for b in data if b["ked"] == "resmi" and not b["pem"]]
    gas, lat, t2 = hitung_an2(resmi)
    periksa_an2(gas, lat, t2)
    harap3 = hitung_an3(gas, lat)
    periksa_an3(harap3)
    harap4, titik4 = hitung_an4(gas, lat, resmi)
    periksa_an4(harap4, titik4)
    periksa_an5(data)
    periksa_acuan(gas, lat, harap3, harap4, data)
    md_an2(gas, lat, resmi)
    md_an3(harap3, gas)
    md_an4(harap4, titik4)
    md_an5(data)
    salah = [t for t in temuan if not t[1]]
    for nama, ok, ket in temuan:
        print(f"  {'COCOK' if ok else 'TIDAK COCOK':<11} {nama}  {ket if not ok else ''}".rstrip())
    print(f"Ringkasan: {len(temuan)} pemeriksaan, {len(temuan) - len(salah)} cocok, {len(salah)} tidak cocok")
    print("PEMERIKSA AN2-AN5: COCOK" if not salah else "PEMERIKSA AN2-AN5: TIDAK COCOK")
    return 0 if not salah else 1


if __name__ == "__main__":
    sys.exit(main())
