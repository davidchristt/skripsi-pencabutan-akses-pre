# -*- coding: utf-8 -*-
r"""AN7 Tahap 7 (K41): timbal balik keamanan dan biaya menurut tiga tataran klaim K7.

Baca saja tabel terperiksa di results/analisis/: an2_latensi.csv, an3_selisih.csv, an3_m9.csv,
an4_garis.csv (commit 4270d9e), an6_skenario.csv, an6_m7.csv (commit 3a06888). Sidik isi (CRLF
dinormalkan ke LF) dicocokkan lebih dahulu. Tidak ada statistik baru: angka diambil dari tabel itu
lalu disusun menurut tataran K7 dan tiga keunggulan arsitektural. Jalankan dari folder sistem:

    py -3.12 analisis\an7.py

Pustaka bawaan Python saja; Python 3.10 sampai 3.13; keluaran tanpa waktu jalan.

Isi (Rancangan AN7; K41; K7; K40 tambahan versi 59; K41 tambahan versi 62; proposal hal. 80):
1. Keamanan per pasangan varian dari AN6: skenario yang berubah dan yang tetap, serta M7.
2. Biaya per pasangan varian dari AN3: M2 dan M3 (dasar M9), D1-D7, M4 di ujung sumbu; latensi
   juga dari median (versi 62); pelengkap V2 - V1 tanpa `nol` (versi 61); M5 dan M6 sebagai
   komponen tambahan Varian 3.
3. Keunggulan arsitektural (tataran kedua): kemiringan AN4 terhadap r (D1, D4, D6) dan n (M2, D5,
   D7), serta urutan D7 per n di dalam sesi 8.
4. Temuan berlabel per tataran, tanpa bobot atau skor; keterbatasan yang wajib dinyatakan.
Keluaran: an7_keamanan.csv, an7_biaya.csv, an7_keunggulan.csv, an7_pemeriksaan.csv, an7_tabel.md.
"""
import csv
import hashlib
import io
import platform
import sys
from fractions import Fraction
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import an1  # noqa: E402
import an2  # noqa: E402
import an3  # noqa: E402

D = an1.DIR_KELUAR
SIDIK = {  # SHA-256 isi LF; sama dengan commit 4270d9e (AN2-AN4) dan 3a06888 (AN6)
    "an2_latensi.csv": "9b36341d58e9ebc79150d1a5d94a7d96e37aa8cf13c1892db6b39be5f644c760",
    "an3_selisih.csv": "f6c1829cb5c75841bfeeaf9aa6c75618e96405da84f40453a4f9ff8c6ca372aa",
    "an3_m9.csv": "9350cf540818ba4330c773fdfc93961c25ee567f14620d2ca0360fccb61b8796",
    "an4_garis.csv": "7e6c821c8272761b43a56edcd3f7d0831572046b82e533533df4715c16007038",
    "an6_skenario.csv": "3e0922ad8cf4076dd60b56e58d5396725f7d29631637ff59456a5bef24b1dc76",
    "an6_m7.csv": "c08f5a5ea46a2e73c584dd068d3cf9ef809a6d418e1b94b1a610f67b02825b0c",
}
PASANGAN = (("V2-V1", "2", "1", "pertama"), ("V3-V1", "3", "1", "pertama"), ("V3-V2", "3", "2", "kedua"))
LABEL_P = {"V2-V1": "V2 − V1", "V3-V1": "V3 − V1", "V3-V2": "V3 − V2"}
LATENSI = ("D6", "D7", "M4")
BIAYA = (  # (kode, arti, satuan, [(sel, titik)], desimal); ujung sumbu, rincian lengkap di AN3
    ("M2", "pemberian izin; dasar M9", "gas",
     (("m2:n1", "n = 1"), ("m2:n10", "n = 10"), ("m2:n50", "n = 50"), ("m2:n100", "n = 100")), 0),
    ("M3", "pencabutan; dasar M9", "gas",
     (("m3:n1", "n = 1"), ("m3:n10", "n = 10"), ("m3:n50", "n = 50"), ("m3:n100", "n = 100")), 0),
    ("D1", "pendaftaran berkas", "gas", (("d1:r0", "r = 0"), ("d1:10KB:r10", "r = 10")), 0),
    ("D2", "versi baru", "gas", (("d2:r0", "r = 0"), ("d2:r10", "r = 10")), 0),
    ("D3", "bahan kunci di rantai", "bita", (("d1:10KB:r0", "r = 0"), ("d1:10KB:r10", "r = 10")), 0),
    ("D4", "kriptografi saat pendaftaran", "operasi",
     (("d1:10KB:r0", "r = 0"), ("d1:10KB:r10", "r = 10")), 0),
    ("D5", "kriptografi saat pemberian izin", "operasi", (("m2:n1", "n = 1"), ("m2:n100", "n = 100")), 0),
    ("D6", "pendaftaran", "ms",
     (("d1:10KB:r0", "r = 0, 10 KB"), ("d1:10KB:r10", "r = 10, 10 KB"), ("d1:10MB:r0", "r = 0, 10 MB")), 1),
    ("D7", "pemberian izin, sesi 8", "ms", (("d7:n1", "n = 1"), ("d7:n100", "n = 100")), 1),
    ("M4", "menyeluruh", "ms", (("m4:10KB", "10 KB"), ("m4:10MB", "10 MB")), 1),
)
KEUNGGULAN = (  # (keunggulan K7, sumbu, kode, satuan kemiringan, desimal)
    ("pertama", "r", "D1", "gas per penerima", 0), ("pertama", "r", "D4", "operasi per penerima", 0),
    ("pertama", "r", "D6", "ms per penerima", 1),
    ("ketiga", "n", "M2", "gas per berkas", 0), ("ketiga", "n", "D5", "operasi per berkas", 0),
    ("ketiga", "n", "D7", "ms per berkas", 2),
)
NAMA_KEUNGGULAN = {"pertama": "Penulis tidak perlu tahu daftar penerima",
                   "kedua": "Penegakan terpusat",
                   "ketiga": "Izin dapat diberikan setelah berkas ditulis"}
KETERBATASAN = (
    "K15: kunci AES dikodekan base64 sebelum dibungkus (bungkusan 129 bita), pilihan yang lebih kecil sehingga "
    "biaya Varian 1 dan 2 tidak digelembungkan; Varian 1 dan 2 juga menyimpan bungkusan untuk pasien.",
    "K17 keputusan kelima: izin berlaku per pasien. Keunggulan ketiga hanya terukur bersih karena itu; pembagian "
    "per berkas yang kriptografis pada Varian 3 menuntut kfrag per berkas, sehingga keunggulan ini hilang (K7).",
    "K7, batas tataran kedua (analisis rancangan, tanpa skenario uji): pada Varian 2, transaksi `tambahVersi` yang "
    "masuk sesudah pencabutan tetap menyimpan bungkusan bagi pihak yang baru dicabut; pada Varian 3 jeda itu tidak ada.",
    "K6: keunggulan kedua bersifat struktural. Yang berpindah ke *proxy* hanya peran penegak izin; *proxy* dipercaya "
    "sebagian, dan penulis tetap dipercaya membuat *capsule* untuk pasien serta tidak membocorkan kunci AES dan "
    "*plaintext*.",
    "K40 tambahan versi 59: angka mutlak latensi bergantung lingkungan dan dapat berbeda ± dua kali antarsesi. "
    "Klaim D7 hanya dari perbandingan di dalam sesi 8; D7 tidak dijumlahkan atau dibandingkan dengan M4, D6, M5, "
    "dan M6 (sesi 4 dan 7).",
    "K32: gas diukur di Sepolia di bawah aturan Glamsterdam (EIP-8037). Selisih antarvarian sahih karena aturannya "
    "sama, tetapi aturan itu menaikkan biaya penyimpanan, termasuk bungkusan per penerima pada Varian 1 dan 2.",
)


# ---------------------------------------------------------------- pembacaan
def baca(nama, p):
    rel = f"{D}/{nama}"
    b = an1.jalur(rel).read_bytes()
    p.wajib(f"sidik:{nama}", "isi sama dengan tabel terperiksa (commit 4270d9e / 3a06888)", SIDIK[nama],
            hashlib.sha256(b.replace(b"\r\n", b"\n")).hexdigest())
    return list(csv.DictReader(io.StringIO(b.decode("utf-8"), newline="")))


def F(teks):
    return Fraction(teks)


def sel_teks(selisih, persen, d):
    return f"{an3.bertanda(selisih, d)} ({an3.bertanda(persen, 1)}%)"


# ---------------------------------------------------------------- 1. keamanan
def keamanan(sk, m7):
    hasil = {}
    for r in sk:
        hasil.setdefault(r["varian"], {})[r["skenario"]] = r["hasil"]
    total = {v: sum(int(r["terkonfirmasi"]) for r in m7 if r["varian"] == v and r["perangkat"] == "jumlah")
             for v in ("1", "2", "3")}
    baris = []
    for nama, b, a, tataran in PASANGAN:
        bersama = [s for s in hasil[a] if s in hasil[b]]
        berubah = [f"{s}: {hasil[a][s]} → {hasil[b][s]}" for s in bersama if hasil[a][s] != hasil[b][s]]
        tetap = {}
        for s in bersama:
            if hasil[a][s] == hasil[b][s]:
                tetap.setdefault(hasil[a][s], []).append(s)
        khusus = [f"{s} {hasil[b][s]}" for s in hasil[b] if s not in hasil[a]]
        baris.append({"pasangan": nama, "tataran": tataran, "berubah": "; ".join(berubah) or "tidak ada",
                      "tetap": "; ".join(f"{h}: {', '.join(d)}" for h, d in sorted(tetap.items())),
                      "khusus": "; ".join(khusus), "m7": f"{total[a]} → {total[b]}"})
    return baris, hasil


# ---------------------------------------------------------------- 2. biaya
def biaya(sel3, m9, p):
    out = []
    for kode, arti, satuan, titik, d in BIAYA:
        for sel, label in titik:
            for nama, *_ in PASANGAN:
                basis = ["seluruh ulangan"] + (["median"] if kode in LATENSI else [])
                if nama == "V2-V1" and (kode, sel, nama, "tanpa nol") in sel3:
                    basis.append("tanpa nol")
                for bs in basis:
                    r = sel3.get((kode, sel, nama, bs))
                    if r is None:
                        raise an1.Berhenti(f"baris AN3 tidak ada: {kode} {sel} {nama} {bs}")
                    out.append({"kode": kode, "arti": arti, "satuan": satuan, "sel": sel, "titik": label,
                                "pasangan": nama, "basis": bs, "rerata_a": F(r["rerata_a"]),
                                "rerata_b": F(r["rerata_b"]), "selisih": F(r["selisih"]), "persen": F(r["persen"]),
                                "desimal": d})
    # M2 dan M3 V2-V1 dan V3-V1 harus sama dengan tabel M9 (AN3)
    for x in out:
        if x["kode"] in ("M2", "M3") and x["pasangan"] != "V3-V2":
            r = m9.get((x["kode"], x["sel"], x["pasangan"], x["basis"]))
            p.wajib(f"m9:{x['kode']}:{x['sel']}:{x['pasangan']}:{x['basis']}", "sama dengan an3_m9.csv", "ya",
                    "ya" if r is not None and F(r["selisih"]) == x["selisih"] and F(r["persen"]) == x["persen"]
                    else "tidak")
    return out


def rentang(sel3, kode, pasangan, basis="seluruh ulangan"):
    """Persen terkecil dan terbesar seluruh sel AN3 untuk satu kode dan pasangan."""
    nilai = [F(r["persen"]) for (k, _, ps, bs), r in sel3.items() if k == kode and ps == pasangan and bs == basis]
    if not nilai:
        raise an1.Berhenti(f"rentang kosong: {kode} {pasangan} {basis}")
    return min(nilai), max(nilai)


def rentang_selisih(sel3, kode, pasangan, basis="seluruh ulangan"):
    nilai = [F(r["selisih"]) for (k, _, ps, bs), r in sel3.items() if k == kode and ps == pasangan and bs == basis]
    return min(nilai), max(nilai)


# ---------------------------------------------------------------- 3. keunggulan
def keunggulan(garis, p):
    out = []
    for kg, sumbu, kode, satuan, d in KEUNGGULAN:
        for basis in ("rerata",) + (("median",) if kode in LATENSI else ()):
            k = {v: garis.get((sumbu, kode, v, basis)) for v in ("1", "2", "3")}
            if any(x is None for x in k.values()):
                raise an1.Berhenti(f"garis AN4 tidak ada: {sumbu} {kode} {basis}")
            out.append({"keunggulan": kg, "sumbu": sumbu, "kode": kode, "satuan": satuan, "basis": basis,
                        "sesi": k["3"]["sesi"], "desimal": d,
                        **{f"v{v}": F(k[v]["kemiringan"]) for v in ("1", "2", "3")}})
    return out


def tetap_pre(semua, p):
    """D7 Varian 3 sesi 8: total dan P-3 (tanpa porsi pembacaan klien) per n, serta catatan baris 429 Varian 2
    n = 10 (K40 tambahan versi 59, butir "Untuk naskah" 1 dan 2; K40 keputusan kelima)."""
    baris = []
    for n in ("1", "10", "50", "100"):
        x = {vs: semua[("3", "D7", f"d7:n{n}", vs)] for vs in ("total", "tanpa_rpc")}
        baris.append({"n": n, **{f"{vs}:{st}": F(x[vs][st]) for vs in x for st in ("median", "rerata", "maks", "n")}})
    med = {vs: [b[f"{vs}:median"] for b in baris] for vs in ("total", "tanpa_rpc")}
    p3 = {v: semua[(v, "D7", "d7:n1", "tanpa_rpc")] for v in "123"}
    t429 = semua[("2", "D7", "d7:n10", "total_tanpa_429")]
    satu = {v: semua[(v, "D7", "d7:n10", "total")] for v in "13"}
    n50 = baris[2]
    tanpa_maks = {vs: (n50[f"{vs}:rerata"] * n50[f"{vs}:n"] - n50[f"{vs}:maks"]) / (n50[f"{vs}:n"] - 1)
                  for vs in ("total", "tanpa_rpc")}
    jaga = {
        "median D7 Varian 3 total dan P-3 hampir tetap pada keempat n (selisih terbesar-terkecil < 10%)":
            all((max(m) - min(m)) * 10 < min(m) for m in med.values()),
        "P-3 Varian 3 n = 1 lebih besar daripada Varian 1 dan 2 (rata-rata dan median)":
            all(F(p3["3"][st]) > F(p3[v][st]) for v in "12" for st in ("rerata", "median")),
        "Varian 2 n = 10 memuat tepat 1 baris 429; urutan tanpa baris itu tetap V3 < V1 < V2":
            semua[("2", "D7", "d7:n10", "total")]["baris_429"] == "1" and all(
                F(satu["3"][st]) < F(satu["1"][st]) < F(t429[st]) for st in ("rerata", "median")),
        "rata-rata Varian 3 n = 50 terangkat nilai terbesarnya (tanpa nilai itu, dalam 5% dari median; total dan P-3)":
            all(n50[f"{vs}:rerata"] > n50[f"{vs}:median"] and
                abs(tanpa_maks[vs] - n50[f"{vs}:median"]) * 20 < n50[f"{vs}:median"] for vs in ("total", "tanpa_rpc")),
    }
    for uraian, ok in jaga.items():
        p.wajib(f"jaga:{uraian}", uraian, "ya", "ya" if ok else "tidak")
    return {"baris": baris, "med": med, "t429": t429}


def urutan_d7(lat):
    """Rata-rata dan median D7 per n (sesi 8) serta urutan varian dari tercepat."""
    out = []
    for n in ("1", "10", "50", "100"):
        x = {v: lat[(v, "D7", f"d7:n{n}")] for v in ("1", "2", "3")}
        for basis in ("rerata", "median"):
            nilai = {v: F(x[v][basis]) for v in x}
            urut = sorted(nilai, key=lambda v: nilai[v])
            out.append({"n": n, "basis": basis, **{f"v{v}": nilai[v] for v in nilai},
                        "urutan": " < ".join(f"V{v}" for v in urut)})
    return out


# ---------------------------------------------------------------- md
def ambil(b, kode, sel, pasangan, basis="seluruh ulangan"):
    return an1_satu([x for x in b if (x["kode"], x["sel"], x["pasangan"], x["basis"]) == (kode, sel, pasangan, basis)])


def an1_satu(daftar):
    if len(daftar) != 1:
        raise an1.Berhenti(f"diharapkan satu baris, ditemukan {len(daftar)}")
    return daftar[0]


def teks_b(x):
    return sel_teks(x["selisih"], x["persen"], x["desimal"])


def tabel_md(a):
    b, kg, d7 = a["biaya"], a["keunggulan"], a["d7"]
    L = ["# AN7 — timbal balik keamanan dan biaya menurut tiga tataran K7", "",
         "Dihasilkan `analisis/an7.py` (Tahap 7, K41 AN7). Angka diambil dari tabel terperiksa AN2–AN4 (*commit* "
         "`4270d9e`) dan AN6 (*commit* `3a06888`); tidak ada statistik baru. Selisih Vb − Va = rata-rata Vb dikurangi "
         "rata-rata Va pada sel yang sama; persen terhadap Va. Label: [HASIL] diambil dari tabel; [FAKTA] "
         "tertulis di proposal atau Catatan Keputusan; [KESIMPULAN] tarikan Sistem D. Penilaian “sebanding” "
         "(proposal hal. 80) ditulis deskriptif, tanpa bobot atau skor.", ""]
    # 1
    L += ["## 1. Keamanan per pasangan varian (dari AN6)", "",
          "| Pasangan | Tataran K7 | Hasil yang berubah | Hasil yang sama | Skenario khusus Varian 3 | M7 terkonfirmasi |",
          "|---|---|---|---|---|---|"]
    for r in a["keamanan"]:
        L.append(f"| {LABEL_P[r['pasangan']]} | {r['tataran']} | {r['berubah']} | {r['tetap']} | "
                 f"{r['khusus'] or chr(0x2014)} | {r['m7']} |")
    # 2
    L += ["", "## 2. Biaya per pasangan varian (dari AN3)", "",
          "[HASIL] Isi sel: selisih (persen). Gas, bita, dan operasi bilangan bulat; ms satu desimal. Untuk latensi, "
          "baris “median” dihitung dari median (K41 tambahan versi 62). M2 dan M3 pada seluruh *n* (dasar M9); kode lain pada "
          "ujung sumbu; seluruh sel di AN3.", "",
          "| Kode | Biaya | Satuan | Titik | V2 − V1 | V3 − V1 | V3 − V2 |", "|---|---|---|---|---|---|---|"]
    for kode, arti, satuan, titik, _d in BIAYA:
        sel_m3 = [s for s, _ in titik]
        if kode == "M3" and all(teks_b(ambil(b, kode, s, ps)) == teks_b(ambil(b, kode, sel_m3[0], ps))
                                for s in sel_m3 for ps, *_ in PASANGAN):
            L.append(f"| {kode} | {arti} | {satuan} | n = 1–100, sama pada setiap n | " +
                     " | ".join(teks_b(ambil(b, kode, sel_m3[0], ps)) for ps, *_ in PASANGAN) + " |")
            continue
        for sel, label in titik:
            for bs in ("seluruh ulangan",) + (("median",) if kode in LATENSI else ()):
                L.append(f"| {kode} | {arti} | {satuan} | {label}{' (median)' if bs == 'median' else ''} | " +
                         " | ".join(teks_b(ambil(b, kode, sel, ps, bs)) for ps, *_ in PASANGAN) + " |")
    L += ["", "[HASIL] Pelengkap V2 − V1 tanpa ulangan ber-`nol` (K41 keputusan kedua; versi 61):", "",
          "| Kode | Titik | Seluruh ulangan | Tanpa `nol` |", "|---|---|---|---|"]
    for x in b:
        if x["basis"] == "tanpa nol":
            L.append(f"| {x['kode']} | {x['titik']} | {teks_b(ambil(b, x['kode'], x['sel'], 'V2-V1'))} | {teks_b(x)} |")
    L += ["", "[HASIL] Komponen tambahan Varian 3 (tanpa pembanding; rata-rata, median dalam kurung):", "",
          "| Kode | Titik | Sesi | ms |", "|---|---|---|---|"]
    for kode, sel, label in (("M5", "m2:n1", "n = 1"), ("M5", "m2:n50", "n = 50"), ("M5", "m2:n100", "n = 100"),
                             ("M6", "m4:10KB", "10 KB"), ("M6", "m4:10MB", "10 MB")):
        x = a["lat"][("3", kode, sel)]
        L.append(f"| {kode} | {label} | {x['sesi']} | {an2.angka_id(F(x['rerata']), 1)} "
                 f"({an2.angka_id(F(x['median']), 1)}) |")
    L += ["", "M5 = durasi pembuatan kunci re-enkripsi saat pemberian izin; M6 = durasi transformasi oleh *proxy*. "
          "Permintaan transformasi termasuk jalur M4 Varian 3 (K33), sehingga M6 tidak ditambahkan ke M4. M5 *n* = 100 "
          "dari sesi 7, terpisah dari *n* = 1–50 (sesi 4), sesuai K41 T4.", ""]
    # 3 keunggulan
    L += ["## 3. Keunggulan arsitektural Varian 3 terhadap Varian 2 (K7 tataran kedua; dari AN4)", "",
          "[HASIL] Kemiringan garis turunan dari kedua ujung sumbu (AN4). Latensi juga dari median. Kemiringan D7 "
          "ditulis dua desimal karena nilai Varian 3 kurang dari 0,1 ms per berkas.", "",
          "| Keunggulan | Kode | Sumbu | Satuan | Varian 1 | Varian 2 | Varian 3 | Sesi |", "|---|---|---|---|---|---|---|---|"]
    for x in kg:
        L.append(f"| {x['keunggulan']} | {x['kode']}{' (median)' if x['basis'] == 'median' else ''} | {x['sumbu']} | "
                 f"{x['satuan']} | " + " | ".join(an3.bertanda(x[f'v{v}'], x['desimal']) for v in "123") +
                 f" | {x['sesi'].replace('|', ' dan ')} |")
    L += ["", "Keunggulan kedua (penegakan terpusat) bersifat struktural dan tidak diukur dengan angka (K7; K6).", "",
          "[HASIL] D7 per *n* di dalam sesi 8 (ms) dan urutan varian dari yang tercepat:", "",
          "| *n* | Dasar | Varian 1 | Varian 2 | Varian 3 | Urutan |", "|---|---|---|---|---|---|"]
    for x in d7:
        L.append(f"| {x['n']} | {x['basis']} | " + " | ".join(an2.angka_id(x[f'v{v}'], 1) for v in "123") +
                 f" | {x['urutan']} |")
    pre, A = a["pre"], lambda x: an2.angka_id(x, 1)  # noqa: E731
    L += ["", f"[HASIL] Varian 2 *n* = 10 memuat 1 baris ber-429. Tanpa baris itu rata-rata {A(F(pre['t429']['rerata']))} "
          f"dan median {A(F(pre['t429']['median']))} ms (*n* = {pre['t429']['n']}), dan urutannya tetap V3 < V1 < V2 "
          "(K40 keputusan kelima; AN2).", "",
          "[HASIL] D7 Varian 3 di sesi 8, total dan tanpa porsi pembacaan klien (P-3; K40 keputusan kelima); "
          "rata-rata, median dalam kurung (ms):", "",
          "| *n* | Total | Tanpa pembacaan klien (P-3) |", "|---|---|---|"]
    for b in pre["baris"]:
        L.append(f"| {b['n']} | {A(b['total:rerata'])} ({A(b['total:median'])}) | "
                 f"{A(b['tanpa_rpc:rerata'])} ({A(b['tanpa_rpc:median'])}) |")
    L += ["", f"- [HASIL] Median total {A(min(pre['med']['total']))}–{A(max(pre['med']['total']))} ms dan median P-3 "
          f"{A(min(pre['med']['tanpa_rpc']))}–{A(max(pre['med']['tanpa_rpc']))} ms pada keempat tingkat *n*. Rata-rata "
          f"*n* = 50 jauh di atas mediannya karena nilai terbesar sel itu, {A(pre['baris'][2]['total:maks'])} ms (P-3: "
          f"{A(pre['baris'][2]['tanpa_rpc:maks'])} ms); tidak ada nilai yang dibuang (K40 keputusan kelima).",
          "- [FAKTA] K40 tambahan versi 59 menyebut ini biaya tetap jalur PRE (layanan pembantu dan *proxy*) "
          "± 180–200 ms, yang disajikan apa adanya sebagai bagian timbal balik K7."]
    # 4 temuan
    L += ["", "## 4. Temuan per tataran", ""] + a["temuan"]
    # 5 keterbatasan
    L += ["", "## 5. Keterbatasan yang wajib dinyatakan [FAKTA]", ""] + [f"- {k}" for k in KETERBATASAN] + [""]
    return "\n".join(L)


def temuan(a, p):
    b, sel3, kg, hasil = a["biaya"], a["sel3"], a["keunggulan"], a["hasil"]
    T = lambda kode, sel, ps, bs="seluruh ulangan": teks_b(ambil(b, kode, sel, ps, bs))  # noqa: E731
    P = lambda v: an3.bertanda(v, 1) + "%"  # noqa: E731
    S = lambda kode, sel, ps, bs="seluruh ulangan": F(sel3[(kode, sel, ps, bs)]["selisih"])  # noqa: E731
    m2a, m2b = rentang(sel3, "M2", "V2-V1")
    m4a, m4b = rentang(sel3, "M4", "V2-V1")
    m4ma, m4mb = rentang(sel3, "M4", "V2-V1", "median")
    s4a, s4b = rentang_selisih(sel3, "M4", "V3-V1")
    s4ma, s4mb = rentang_selisih(sel3, "M4", "V3-V1", "median")
    t4a, t4b = rentang_selisih(sel3, "M4", "V3-V2")
    t4ma, t4mb = rentang_selisih(sel3, "M4", "V3-V2", "median")
    g = {(x["kode"], x["basis"]): x for x in kg}
    rinci = a["rincian"]
    d2 = {r: (S("D2", f"d2:r{r}", "V2-V1", "tanpa nol") if ("D2", f"d2:r{r}", "V2-V1", "tanpa nol") in sel3
              else S("D2", f"d2:r{r}", "V2-V1")) for r in (0, 1, 5, 10)}
    # penjaga: setiap pernyataan kualitatif di bawah harus tetap benar terhadap tabel sumber
    jaga = {
        "M4 V3-V1 dan V3-V2 positif pada setiap ukuran (rata-rata dan median)":
            s4a > 0 and s4ma > 0 and t4a > 0 and rentang_selisih(sel3, "M4", "V3-V2", "median")[0] > 0,
        "D7 V2-V1 positif pada n = 1 dan n = 100 (rata-rata dan median)":
            all(S("D7", f"d7:n{n}", "V2-V1", bs) > 0 for n in (1, 100) for bs in ("seluruh ulangan", "median")),
        "D7 V3-V1 positif pada n = 1 (rata-rata dan median)":
            all(S("D7", "d7:n1", "V3-V1", bs) > 0 for bs in ("seluruh ulangan", "median")),
        "M2 V3-V2 negatif pada setiap n": all(S("M2", f"m2:n{n}", "V3-V2") < 0 for n in (1, 10, 50, 100)),
        "D1 dan D2 V3-V2 positif pada r = 0": S("D1", "d1:r0", "V3-V2") > 0 and S("D2", "d2:r0", "V3-V2") > 0,
        "D1, D2, D6 V3-V2 negatif pada r = 1, 5, 10 (D6 juga median)":
            all(S("D1", f"d1:10KB:r{r}", "V3-V2") < 0 and S("D2", f"d2:r{r}", "V3-V2") < 0 and
                S("D6", f"d1:10KB:r{r}", "V3-V2") < 0 and S("D6", f"d1:10KB:r{r}", "V3-V2", "median") < 0
                for r in (1, 5, 10)),
        "D2 V3-V1 hampir sama pada r = 0 dan r = 10 (beda < 1%)":
            abs(S("D2", "d2:r10", "V3-V1") - S("D2", "d2:r0", "V3-V1")) * 100 < S("D2", "d2:r0", "V3-V1"),
        "D2 V2-V1 naik menurut r (seluruh ulangan dan tanpa nol)":
            all(S("D2", f"d2:r{r0}", "V2-V1") < S("D2", f"d2:r{r1}", "V2-V1") and d2[r0] < d2[r1]
                for r0, r1 in ((0, 1), (1, 5), (5, 10))),
        "kemiringan Varian 3 kurang dari 5% kemiringan Varian 2 (D1, D4, D6, M2, D5, D7)":
            all(abs(x["v3"]) * 20 < abs(x["v2"]) for x in kg),
        "selisih M3 V2-V1 dan V3-V1 serta M2 V2-V1 di bawah 1% pada setiap n; M2 V3-V1 negatif pada setiap n":
            all(abs(F(sel3[(k, f"{k.lower()}:n{n}", ps, "seluruh ulangan")]["persen"])) < 1
                for k, ps in (("M3", "V2-V1"), ("M3", "V3-V1"), ("M2", "V2-V1")) for n in (1, 10, 50, 100)) and
            all(S("M2", f"m2:n{n}", "V3-V1") < 0 for n in (1, 10, 50, 100)),
        "kemiringan D7 Varian 3 kurang dari 0,1 ms per berkas (rata-rata dan median)":
            all(abs(g[("D7", bs)]["v3"]) < F("0.1") for bs in ("rerata", "median")),
        "rincian S2-sub memuat gagal verifikasi cfrag dan S2-proxy memuat ditolak proxy":
            "gagal verifikasi *cfrag*" in rinci[("3", "S2-sub")] and "ditolak *proxy*" in rinci[("3", "S2-proxy")],
    }
    for uraian, ok in jaga.items():
        p.wajib(f"jaga:{uraian}", uraian, "ya", "ya" if ok else "tidak")
    s1 = [s for s in ("S1a", "S1b") if all(hasil[v][s] == "berhasil" for v in "123")]
    L = ["### Tataran pertama: Varian 2 dan 3 terhadap Varian 1 (sebelum–sesudah)", "",
         "- [HASIL] Keamanan: S2 berubah dari berhasil menjadi gagal pada kedua varian; skenario lain tetap; M7 "
         "terkonfirmasi tetap 0 (bagian 1).",
         f"- [HASIL] Varian 2: M2 (dasar M9) berubah {P(m2a)} sampai {P(m2b)} pada seluruh *n*, dan M3 "
         f"{T('M3', 'm3:n1', 'V2-V1')}. D2 naik {T('D2', 'd2:r0', 'V2-V1')} pada *r* = 0 dan "
         f"{T('D2', 'd2:r10', 'V2-V1')} pada *r* = 10. M4 berubah {P(m4a)} sampai {P(m4b)} dari rata-rata dan "
         f"{P(m4ma)} sampai {P(m4mb)} dari median (sesi 4). D7 (sesi 8) {T('D7', 'd7:n1', 'V2-V1')} pada *n* = 1 "
         f"dan {T('D7', 'd7:n100', 'V2-V1')} pada *n* = 100.",
         f"- [HASIL] Varian 3: M2 berubah {T('M2', 'm2:n1', 'V3-V1')} pada *n* = 1 dan "
         f"{T('M2', 'm2:n100', 'V3-V1')} pada *n* = 100; M3 {T('M3', 'm3:n1', 'V3-V1')}. D2 naik "
         f"{T('D2', 'd2:r0', 'V3-V1')} pada *r* = 0 dan {T('D2', 'd2:r10', 'V3-V1')} pada *r* = 10. M4 naik "
         f"{an3.bertanda(s4a, 1)} sampai {an3.bertanda(s4b, 1)} ms dari rata-rata dan {an3.bertanda(s4ma, 1)} sampai "
         f"{an3.bertanda(s4mb, 1)} ms dari median pada 10 KB–10 MB (sesi 4); M5 dan M6 di bagian 2. D7 "
         f"(sesi 8) {T('D7', 'd7:n1', 'V3-V1')} pada *n* = 1 dan {T('D7', 'd7:n100', 'V3-V1')} pada *n* = 100.",
         "- [KESIMPULAN] Pada kedua varian, biaya menutup S2 hampir tidak tercermin di M9 (Tabel 3.3: selisih M2 "
         "dan M3). Selisih M3 kedua varian dan selisih M2 Varian 2 sangat kecil (bagian 2), sedangkan selisih M2 "
         "Varian 3 justru negatif, karena pemberian izin Varian 3 tidak menyimpan bungkusan per berkas (K17 keputusan "
         "kelima, alasan keempat). Pada Varian 2 biaya itu muncul di D2 dan tumbuh dengan jumlah penerima aktif, "
         "karena setiap versi baru membawa kunci AES baru yang dibungkus untuk setiap penerima (K2, kebijakan kunci "
         "per versi). Pada Varian 3 biaya itu berupa kenaikan gas versi baru (D2) yang hampir sama berapa pun jumlah "
         "penerimanya, latensi tambahan pada setiap ukuran berkas yang diuji, dan kehadiran *proxy* yang dipercaya "
         "sebagian (K6).",
         "- [KESIMPULAN] Sebanding atau tidaknya bergantung pada pola pemakaian, bukan pada satu angka. Terhadap "
         "Varian 1, Varian 2 hampir tidak mengubah M2 dan M4; tambahannya ada pada gas versi baru (D2), yang membesar "
         "menurut jumlah penerima aktif, dan pada latensi pemberian izin (D7). Varian 3 menambah latensi menyeluruh "
         "(M4) pada setiap ukuran berkas dan latensi pemberian izin pada *n* = 1 (biaya tetap jalur PRE, bagian 3), "
         "tetapi gas pendaftaran, versi baru, dan pemberian izinnya hampir tidak "
         "bergantung pada jumlah penerima dan berkas (bagian 2 dan 3).", "",
         "### Tataran kedua: Varian 3 terhadap Varian 2", "",
         "- [HASIL] Keamanan S2 sama: gagal pada kedua varian; Varian 3 juga diuji S2-sub dan S2-proxy, keduanya "
         "gagal, masing-masing karena gagal verifikasi *cfrag* dan ditolak *proxy* (bagian 1; AN6).",
         "- [FAKTA] Catatan penafsiran pada Catatan Keputusan bagian 2: bila Varian 2 dan Varian 3 sama-sama gagal "
         "pada S2, kebijakan kunci baru per versi sudah memadai untuk menutup S2, dan sumbangan PRE terletak pada "
         "aspek arsitektural (K7 tataran kedua).",
         f"- [HASIL] Keunggulan pertama ({NAMA_KEUNGGULAN['pertama'].lower()}): kemiringan D1 Varian 2 "
         f"{an3.bertanda(g[('D1', 'rerata')]['v2'], 0)} lawan Varian 3 {an3.bertanda(g[('D1', 'rerata')]['v3'], 0)} gas "
         f"per penerima; D4 {an3.bertanda(g[('D4', 'rerata')]['v2'], 0)} lawan "
         f"{an3.bertanda(g[('D4', 'rerata')]['v3'], 0)} operasi; D6 {an3.bertanda(g[('D6', 'rerata')]['v2'], 1)} "
         f"lawan {an3.bertanda(g[('D6', 'rerata')]['v3'], 1)} ms per penerima (median "
         f"{an3.bertanda(g[('D6', 'median')]['v2'], 1)} lawan {an3.bertanda(g[('D6', 'median')]['v3'], 1)}). Pada "
         f"*r* = 10, V3 − V2: D1 {T('D1', 'd1:10KB:r10', 'V3-V2')}, D6 {T('D6', 'd1:10KB:r10', 'V3-V2')}. Pada "
         f"*r* = 0 Varian 3 lebih mahal: D1 {T('D1', 'd1:r0', 'V3-V2')}, D2 {T('D2', 'd2:r0', 'V3-V2')}.",
         f"- [HASIL] Keunggulan ketiga ({NAMA_KEUNGGULAN['ketiga'].lower()}): kemiringan M2 Varian 2 "
         f"{an3.bertanda(g[('M2', 'rerata')]['v2'], 0)} lawan Varian 3 {an3.bertanda(g[('M2', 'rerata')]['v3'], 0)} gas "
         f"per berkas; D5 {an3.bertanda(g[('D5', 'rerata')]['v2'], 0)} lawan "
         f"{an3.bertanda(g[('D5', 'rerata')]['v3'], 0)} operasi; D7 {an3.bertanda(g[('D7', 'rerata')]['v2'], 2)} "
         f"lawan {an3.bertanda(g[('D7', 'rerata')]['v3'], 2)} ms per berkas di sesi 8 (median "
         f"{an3.bertanda(g[('D7', 'median')]['v2'], 2)} lawan {an3.bertanda(g[('D7', 'median')]['v3'], 2)}). Di sesi 8 "
         "Varian 3 paling lambat pada *n* = 1 dan paling cepat pada *n* = 10, 50, dan 100, baik dari rata-rata "
         "maupun median (bagian 3).",
         f"- [HASIL] Biaya Varian 3 terhadap Varian 2: M4 {an3.bertanda(t4a, 1)} sampai {an3.bertanda(t4b, 1)} ms "
         f"dari rata-rata dan {an3.bertanda(t4ma, 1)} sampai {an3.bertanda(t4mb, 1)} ms dari median pada 10 KB–10 MB "
         f"(sesi 4); D7 *n* = 1 {T('D7', 'd7:n1', 'V3-V2')} (sesi 8).",
         "- [KESIMPULAN] Keunggulan pertama dan ketiga terukur jelas: biaya Varian 2 tumbuh menurut jumlah penerima "
         "dan jumlah berkas, sedangkan kemiringan Varian 3 hampir datar. Harganya biaya tetap Varian 3: latensi "
         "menyeluruh M4 lebih tinggi pada setiap ukuran berkas, dan gas D1 serta D2 pada *r* = 0 dan latensi D7 pada "
         "*n* = 1 juga lebih tinggi daripada Varian 2; yang terakhir ini karena biaya tetap jalur PRE (bagian 3). "
         "Mulai *r* = 1 (D1, D2, D6) dan "
         "*n* = 10 (D7) Varian 3 lebih rendah; untuk M2 Varian 3 sudah lebih rendah sejak *n* = 1.", "",
         "### Tataran ketiga: bahan yang diperoleh sebelum pencabutan", "",
         f"- [HASIL] {' dan '.join(s1)} berhasil pada ketiga varian (bagian 1); tidak ada biaya pembeda.",
         "- [FAKTA] Proposal hal. 80 menyebut ketidakmampuan menarik kembali data yang telah diunduh sebelum "
         "pencabutan sebagai keterbatasan yang tetap melekat; K7 menempatkannya sebagai tataran ketiga."]
    return L


def tulis_csv(rel, kepala, isi):
    jalur = an1.jalur(rel)
    with open(jalur, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(kepala)
        w.writerows(isi)
    return rel


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    print("AN7 Tahap 7 (K41): timbal balik keamanan dan biaya menurut tiga tataran K7")
    print(f"Python {platform.python_version()} ({sys.platform})")
    p = an1.Pemeriksaan()
    try:
        t = {n: baca(n, p) for n in SIDIK}
        sel3 = {(r["kode_metrik"], r["sel"], r["pasangan"], r["basis"]): r for r in t["an3_selisih.csv"]}
        m9 = {(r["kode_metrik"], r["sel"], r["pasangan"], r["basis"]): r for r in t["an3_m9.csv"]}
        garis = {(r["sumbu"], r["kode_metrik"], r["varian"], r["basis"]): r for r in t["an4_garis.csv"]}
        lat = {(r["varian"], r["kode_metrik"], r["sel"]): r for r in t["an2_latensi.csv"] if r["versi"] == "total"}
        a = {"sel3": sel3, "lat": lat}
        a["keamanan"], a["hasil"] = keamanan(t["an6_skenario.csv"], t["an6_m7.csv"])
        a["rincian"] = {(r["varian"], r["skenario"]): r["rincian"] for r in t["an6_skenario.csv"]}
        a["biaya"] = biaya(sel3, m9, p)
        a["keunggulan"] = keunggulan(garis, p)
        a["d7"] = urutan_d7(lat)
        a["pre"] = tetap_pre({(r["varian"], r["kode_metrik"], r["sel"], r["versi"]): r for r in t["an2_latensi.csv"]}, p)
        p.wajib("an6:sesuai", "seluruh baris an6_skenario sesuai ekspektasi", "ya",
                "ya" if all(r["sesuai"] == "ya" for r in t["an6_skenario.csv"]) else "tidak")
        p.wajib("d7:n1", "Varian 3 paling lambat pada n = 1 (rata-rata dan median; versi 59)", "V3|V3",
                "|".join(x["urutan"].split(" < ")[-1] for x in a["d7"] if x["n"] == "1"))
        p.wajib("d7:n10+", "Varian 3 paling cepat mulai n = 10 (rata-rata dan median; versi 59)", "V3",
                "|".join(sorted({x["urutan"].split(" < ")[0] for x in a["d7"] if x["n"] != "1"})))
        a["temuan"] = temuan(a, p)
    except an1.Berhenti as e:
        for b in p.gagal():
            print(f"TIDAK SESUAI  {b[0]}  harapan={b[2]}  hasil={b[3]}")
        print(f"BERHENTI: {e}. Keluaran tidak ditulis (kode keluar 1).")
        return 1
    keluaran = [
        tulis_csv(f"{D}/an7_keamanan.csv", ["pasangan", "tataran", "berubah", "tetap", "khusus_varian_kedua",
                                            "m7_terkonfirmasi"],
                  [[r["pasangan"], r["tataran"], r["berubah"], r["tetap"], r["khusus"], r["m7"]] for r in a["keamanan"]]),
        tulis_csv(f"{D}/an7_biaya.csv", ["kode_metrik", "arti", "satuan", "sel", "titik", "pasangan", "basis",
                                         "rerata_a", "rerata_b", "selisih", "persen"],
                  [[x["kode"], x["arti"], x["satuan"], x["sel"], x["titik"], x["pasangan"], x["basis"]] +
                   [an2.csv_angka(x[k]) for k in ("rerata_a", "rerata_b", "selisih", "persen")] for x in a["biaya"]]),
        tulis_csv(f"{D}/an7_keunggulan.csv", ["keunggulan", "sumbu", "kode_metrik", "satuan_kemiringan", "basis",
                                              "sesi", "kemiringan_v1", "kemiringan_v2", "kemiringan_v3"],
                  [[x["keunggulan"], x["sumbu"], x["kode"], x["satuan"], x["basis"], x["sesi"]] +
                   [an2.csv_angka(x[f"v{v}"]) for v in "123"] for x in a["keunggulan"]] +
                  [["ketiga", "n", "D7", f"urutan n={x['n']}", x["basis"], "8"] +
                   [an2.csv_angka(x[f"v{v}"]) for v in "123"] for x in a["d7"]]),
        tulis_csv(f"{D}/an7_pemeriksaan.csv", ["butir", "uraian", "harapan", "hasil", "status"],
                  [list(b) + ["sesuai" if b[2] == b[3] else "TIDAK SESUAI"] for b in p.butir]),
    ]
    with open(an1.jalur(f"{D}/an7_tabel.md"), "w", encoding="utf-8", newline="\r\n") as fh:
        fh.write(tabel_md(a))
    keluaran.append(f"{D}/an7_tabel.md")
    print(f"Pemeriksaan AN7: {len(p.butir)} butir, semuanya sesuai; masukan {len(SIDIK)} tabel terperiksa.")
    print(f"  Keamanan: {'; '.join(LABEL_P[r['pasangan']] + ' ' + r['berubah'] for r in a['keamanan'])}")
    print(f"  Biaya: {len(a['biaya'])} baris dari AN3; keunggulan: {len(a['keunggulan'])} garis AN4; D7: "
          f"{a['d7'][0]['urutan']} (n = 1), {a['d7'][2]['urutan']} (n = 10)")
    print("Keluaran (SHA-256 berkas):")
    for rel in keluaran:
        print(f"  {rel:<34} {hashlib.sha256(an1.jalur(rel).read_bytes()).hexdigest()}")
    print("SELESAI: kode keluar 0.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
