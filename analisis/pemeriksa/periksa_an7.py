# -*- coding: utf-8 -*-
r"""Pemeriksa AN7 (langkah 7.4, Tahap 7; K41).

Ditulis terpisah dari analisis/an7.py dan tidak mengimpornya (juga tidak mengimpor an1, an2, an3).
Membaca ulang tabel terperiksa (AN2-AN4 commit 4270d9e; AN6 commit 3a06888) lalu mencocokkan:
1. sidik keenam tabel masukan;
2. tabel keamanan: dihitung ulang dari an6_skenario.csv dan an6_m7.csv;
3. tabel biaya, pelengkap tanpa nol, M5/M6: setiap sel md dihitung ulang dari an3_selisih.csv dan
   an2_latensi.csv dengan format sendiri (Decimal, ROUND_HALF_UP);
4. kemiringan dan urutan D7: dari an4_garis.csv dan an2_latensi.csv;
5. temuan: setiap angka bertanda, berpersen, atau berdesimal di bagian 4 harus berasal dari tabel
   sumber; setiap pernyataan kualitatif diuji ulang terhadap tabel sumber;
6. CSV an7 sama dengan sumbernya; keterbatasan wajib ada; format CRLF dan UTF-8.

    python3 analisis/pemeriksa/periksa_an7.py       (VM atau sandbox)
    py -3.12 analisis\pemeriksa\periksa_an7.py      (laptop)
"""
import csv
import hashlib
import io
import re
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

HASIL = Path(__file__).resolve().parents[2] / "results" / "analisis"
ACUAN_SIDIK = {  # SHA-256 isi LF tabel terperiksa
    "an2_latensi.csv": "9b36341d58e9ebc79150d1a5d94a7d96e37aa8cf13c1892db6b39be5f644c760",
    "an3_selisih.csv": "f6c1829cb5c75841bfeeaf9aa6c75618e96405da84f40453a4f9ff8c6ca372aa",
    "an3_m9.csv": "9350cf540818ba4330c773fdfc93961c25ee567f14620d2ca0360fccb61b8796",
    "an4_garis.csv": "7e6c821c8272761b43a56edcd3f7d0831572046b82e533533df4715c16007038",
    "an6_skenario.csv": "3e0922ad8cf4076dd60b56e58d5396725f7d29631637ff59456a5bef24b1dc76",
    "an6_m7.csv": "c08f5a5ea46a2e73c584dd068d3cf9ef809a6d418e1b94b1a610f67b02825b0c",
}
PAS = ("V2-V1", "V3-V1", "V3-V2")
MINUS = "−"
TITIK = {  # kode -> (desimal, [(sel, label)]); ditulis ulang dari rincian 7.4 yang disetujui
    "M2": (0, [("m2:n1", "n = 1"), ("m2:n10", "n = 10"), ("m2:n50", "n = 50"), ("m2:n100", "n = 100")]),
    "M3": (0, [("m3:n1", "n = 1"), ("m3:n10", "n = 10"), ("m3:n50", "n = 50"), ("m3:n100", "n = 100")]),
    "D1": (0, [("d1:r0", "r = 0"), ("d1:10KB:r10", "r = 10")]),
    "D2": (0, [("d2:r0", "r = 0"), ("d2:r10", "r = 10")]),
    "D3": (0, [("d1:10KB:r0", "r = 0"), ("d1:10KB:r10", "r = 10")]),
    "D4": (0, [("d1:10KB:r0", "r = 0"), ("d1:10KB:r10", "r = 10")]),
    "D5": (0, [("m2:n1", "n = 1"), ("m2:n100", "n = 100")]),
    "D6": (1, [("d1:10KB:r0", "r = 0, 10 KB"), ("d1:10KB:r10", "r = 10, 10 KB"), ("d1:10MB:r0", "r = 0, 10 MB")]),
    "D7": (1, [("d7:n1", "n = 1"), ("d7:n100", "n = 100")]),
    "M4": (1, [("m4:10KB", "10 KB"), ("m4:10MB", "10 MB")]),
}
LAT = ("D6", "D7", "M4")
temuan = []


def cocok(nama, ok, ket=""):
    temuan.append((nama, bool(ok), ket))


def baca(nama):
    return list(csv.DictReader(io.StringIO((HASIL / nama).read_text(encoding="utf-8"), newline="")))


def fmt(x, d):
    q = Decimal(str(x)).quantize(Decimal(1).scaleb(-d), rounding=ROUND_HALF_UP)
    s = f"{abs(q):,.{d}f}".replace(",", "_").replace(".", ",").replace("_", ".")
    return s if q == 0 else ("+" if q > 0 else MINUS) + s


def sel(selisih, persen, d):
    return f"{fmt(selisih, d)} ({fmt(persen, 1)}%)"


def angka_md(teks):
    return set(re.findall(r"[+−]?\d{1,3}(?:\.\d{3})*(?:,\d+)?%?", teks))


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    print("Pemeriksa AN7 (7.4): cocokkan tabel AN7 dengan tabel terperiksa AN2-AN6")
    sidik = {n: hashlib.sha256((HASIL / n).read_bytes().replace(b"\r\n", b"\n")).hexdigest() for n in ACUAN_SIDIK}
    cocok("sidik: enam tabel masukan sama dengan commit 4270d9e dan 3a06888", sidik == ACUAN_SIDIK,
          str([n for n in sidik if sidik[n] != ACUAN_SIDIK[n]]))
    s3 = {(r["kode_metrik"], r["sel"], r["pasangan"], r["basis"]): r for r in baca("an3_selisih.csv")}
    lat = {(r["varian"], r["kode_metrik"], r["sel"], r["versi"]): r for r in baca("an2_latensi.csv")}
    gar = {(r["sumbu"], r["kode_metrik"], r["varian"], r["basis"]): r for r in baca("an4_garis.csv")}
    sk = baca("an6_skenario.csv")
    m7 = baca("an6_m7.csv")
    md = (HASIL / "an7_tabel.md").read_text(encoding="utf-8")
    baris = md.split("\n")

    # 2. keamanan
    h = {}
    for r in sk:
        h.setdefault(r["varian"], {})[r["skenario"]] = r["hasil"]
    total = {v: sum(int(r["terkonfirmasi"]) for r in m7 if r["varian"] == v and r["perangkat"] == "jumlah")
             for v in "123"}
    harap = []
    for ps, tat in (("V2-V1", "pertama"), ("V3-V1", "pertama"), ("V3-V2", "kedua")):
        b, a = ps[1], ps[4]
        ubah = [f"{s}: {h[a][s]} → {h[b][s]}" for s in h[a] if s in h[b] and h[a][s] != h[b][s]]
        tetap = {}
        for s in h[a]:
            if s in h[b] and h[a][s] == h[b][s]:
                tetap.setdefault(h[a][s], []).append(s)
        khusus = [f"{s} {h[b][s]}" for s in h[b] if s not in h[a]]
        harap.append(f"| V{b} {MINUS} V{a} | {tat} | {'; '.join(ubah) or 'tidak ada'} | "
                     f"{'; '.join(k + ': ' + ', '.join(v) for k, v in sorted(tetap.items()))} | "
                     f"{'; '.join(khusus) or chr(0x2014)} | {total[a]} → {total[b]} |")
    kurang = [x for x in harap if x not in baris]
    cocok("keamanan: tiga baris pasangan = hitungan ulang dari an6_skenario dan an6_m7", not kurang, str(kurang[:1]))
    cocok("keamanan: hanya S2 berubah pada tataran pertama; tidak ada yang berubah pada tataran kedua",
          harap[0].split(" | ")[2] == "S2: berhasil → gagal" == harap[1].split(" | ")[2]
          and harap[2].split(" | ")[2] == "tidak ada")

    # 3. biaya
    harap, nilai_sah = [], set()
    for (k, sl, ps, bs), r in s3.items():
        d = TITIK.get(k, (1 if k in LAT else 0, []))[0]
        for dd in {d, 0, 1}:
            nilai_sah.add(fmt(r["selisih"], dd))
        nilai_sah.add(fmt(r["persen"], 1) + "%")
    for k, (d, titik) in TITIK.items():
        if k == "M3":
            per_pas = {p: {sel(s3[(k, s, p, "seluruh ulangan")]["selisih"], s3[(k, s, p, "seluruh ulangan")]["persen"], d)
                           for s, _ in titik} for p in PAS}
            if all(len(v) == 1 for v in per_pas.values()):
                harap.append("| M3 | pencabutan; dasar M9 | gas | n = 1\u2013100, sama pada setiap n | " +
                             " | ".join(next(iter(per_pas[p])) for p in PAS) + " |")
                continue
        for s, label in titik:
            for bs in ("seluruh ulangan",) + (("median",) if k in LAT else ()):
                isi = " | ".join(sel(s3[(k, s, p, bs)]["selisih"], s3[(k, s, p, bs)]["persen"], d) for p in PAS)
                harap.append((f"| {k} | ", f" | {label}{' (median)' if bs == 'median' else ''} | {isi} |"))
    kurang = []
    for x in harap:
        if isinstance(x, str):
            if x not in baris:
                kurang.append(x)
        elif not any(b.startswith(x[0]) and b.endswith(x[1]) for b in baris):
            kurang.append(x)
    n_biaya = sum(1 for b in baris if re.match(r"\| (M2|M3|D[1-7]|M4) \| [a-z][^|]* \| (gas|bita|operasi|ms) \|", b))
    cocok(f"biaya: {len(harap)} baris tabel bagian 2 = hitungan ulang dari an3_selisih", not kurang and n_biaya == len(harap),
          f"{kurang[:1]} {n_biaya}")
    nol = [(k, s, lab) for k, (d, titik) in TITIK.items() for s, lab in titik if (k, s, "V2-V1", "tanpa nol") in s3]
    harap = [f"| {k} | {lab} | {sel(s3[(k, s, 'V2-V1', 'seluruh ulangan')]['selisih'], s3[(k, s, 'V2-V1', 'seluruh ulangan')]['persen'], TITIK[k][0])} | "
             f"{sel(s3[(k, s, 'V2-V1', 'tanpa nol')]['selisih'], s3[(k, s, 'V2-V1', 'tanpa nol')]['persen'], TITIK[k][0])} |"
             for k, s, lab in nol]
    cocok(f"biaya: {len(harap)} baris pelengkap tanpa nol (V2 {MINUS} V1)", all(x in baris for x in harap) and harap)
    harap = []
    for k, s, lab in (("M5", "m2:n1", "n = 1"), ("M5", "m2:n50", "n = 50"), ("M5", "m2:n100", "n = 100"),
                      ("M6", "m4:10KB", "10 KB"), ("M6", "m4:10MB", "10 MB")):
        r = lat[("3", k, s, "total")]
        harap.append(f"| {k} | {lab} | {r['sesi']} | {fmt(r['rerata'], 1).lstrip('+')} ({fmt(r['median'], 1).lstrip('+')}) |")
    cocok("biaya: komponen M5 dan M6 Varian 3 = an2_latensi", all(x in baris for x in harap), str([x for x in harap if x not in baris]))

    # 4. kemiringan dan urutan D7
    harap = []
    for kg, sb, k, sat, d in (("pertama", "r", "D1", "gas per penerima", 0), ("pertama", "r", "D4", "operasi per penerima", 0),
                              ("pertama", "r", "D6", "ms per penerima", 1), ("ketiga", "n", "M2", "gas per berkas", 0),
                              ("ketiga", "n", "D5", "operasi per berkas", 0), ("ketiga", "n", "D7", "ms per berkas", 2)):
        for bs in ("rerata",) + (("median",) if k in LAT else ()):
            g = [gar[(sb, k, v, bs)] for v in "123"]
            harap.append(f"| {kg} | {k}{' (median)' if bs == 'median' else ''} | {sb} | {sat} | " +
                         " | ".join(fmt(x["kemiringan"], d) for x in g) + f" | {g[2]['sesi'].replace('|', ' dan ')} |")
            for x in g:
                nilai_sah.add(fmt(x["kemiringan"], d))
    cocok("keunggulan: delapan baris kemiringan = an4_garis", all(x in baris for x in harap), str([x for x in harap if x not in baris][:1]))
    urut_ok, harap = True, []
    for n in ("1", "10", "50", "100"):
        for bs in ("rerata", "median"):
            v = {x: Decimal(lat[(x, "D7", f"d7:n{n}", "total")][bs]) for x in "123"}
            urut = sorted(v, key=lambda x: v[x])
            harap.append(f"| {n} | {bs} | " + " | ".join(fmt(v[x], 1).lstrip("+") for x in "123") +
                         " | " + " < ".join(f"V{x}" for x in urut) + " |")
            urut_ok = urut_ok and (urut[-1] == "3" if n == "1" else urut[0] == "3")
    cocok("D7 sesi 8: tabel urutan = an2_latensi; V3 paling lambat pada n = 1, paling cepat mulai n = 10 (versi 59)",
          urut_ok and all(x in baris for x in harap), str([x for x in harap if x not in baris][:1]))
    # biaya tetap jalur PRE dan baris 429 (K40 tambahan versi 59, butir "Untuk naskah" 1 dan 2)
    t429, d10 = lat[("2", "D7", "d7:n10", "total_tanpa_429")], lat[("2", "D7", "d7:n10", "total")]
    urut429 = all(Decimal(lat[("3", "D7", "d7:n10", "total")][st]) < Decimal(lat[("1", "D7", "d7:n10", "total")][st])
                  < Decimal(t429[st]) for st in ("rerata", "median"))
    kal = (f"[HASIL] Varian 2 *n* = 10 memuat {d10['baris_429']} baris ber-429. Tanpa baris itu rata-rata "
           f"{fmt(t429['rerata'], 1).lstrip('+')} dan median {fmt(t429['median'], 1).lstrip('+')} ms (*n* = {t429['n']}), "
           "dan urutannya tetap V3 < V1 < V2 (K40 keputusan kelima; AN2).")
    cocok("D7 Varian 2 n = 10: satu baris 429, nilai tanpa baris itu = an2_latensi, urutan tetap",
          kal in baris and d10["baris_429"] == "1" and urut429)
    v3 = {(n, vs): lat[("3", "D7", f"d7:n{n}", vs)] for n in ("1", "10", "50", "100") for vs in ("total", "tanpa_rpc")}
    A = lambda x: fmt(x, 1).lstrip("+")  # noqa: E731
    harap = [f"| {n} | {A(v3[(n, 'total')]['rerata'])} ({A(v3[(n, 'total')]['median'])}) | "
             f"{A(v3[(n, 'tanpa_rpc')]['rerata'])} ({A(v3[(n, 'tanpa_rpc')]['median'])}) |" for n in ("1", "10", "50", "100")]
    med = {vs: [Decimal(v3[(n, vs)]["median"]) for n in ("1", "10", "50", "100")] for vs in ("total", "tanpa_rpc")}
    kal = (f"- [HASIL] Median total {A(min(med['total']))}–{A(max(med['total']))} ms dan median P-3 "
           f"{A(min(med['tanpa_rpc']))}–{A(max(med['tanpa_rpc']))} ms pada keempat tingkat *n*. Rata-rata *n* = 50 jauh "
           f"di atas mediannya karena nilai terbesar sel itu, {A(v3[('50', 'total')]['maks'])} ms (P-3: "
           f"{A(v3[('50', 'tanpa_rpc')]['maks'])} ms); tidak ada nilai yang dibuang (K40 keputusan kelima).")
    cocok("biaya tetap jalur PRE: tabel D7 Varian 3 total dan P-3 serta kalimat rentangnya = an2_latensi",
          all(x in baris for x in harap) and kal in baris, str([x for x in harap + [kal] if x not in baris][:1]))

    # 5. temuan
    i0, i1 = md.index("## 4. Temuan per tataran"), md.index("## 5. Keterbatasan")
    bag4 = md[i0:i1]
    tak_sah = sorted(t for t in angka_md(bag4) if (t[0] in "+−" or "%" in t or "," in t or "." in t)
                     and t not in nilai_sah)
    cocok("temuan: setiap angka bertanda, berpersen, atau berdesimal di bagian 4 berasal dari tabel sumber",
          not tak_sah, str(tak_sah[:5]))
    S = lambda k, s, p, bs="seluruh ulangan": Decimal(s3[(k, s, p, bs)]["selisih"])  # noqa: E731
    klaim = {
        "M4 V3 lebih tinggi daripada V1 dan V2 pada setiap ukuran": all(S("M4", f"m4:{u}", p, bs) > 0 for u in ("10KB", "100KB", "1MB", "5MB", "10MB") for p in ("V3-V1", "V3-V2") for bs in ("seluruh ulangan", "median")),
        "M2 V3 lebih rendah daripada V2 sejak n = 1": all(S("M2", f"m2:n{n}", "V3-V2") < 0 for n in (1, 10, 50, 100)),
        "D1 dan D2 V3 lebih tinggi pada r = 0, lebih rendah mulai r = 1; D6 lebih rendah mulai r = 1":
            S("D1", "d1:r0", "V3-V2") > 0 and S("D2", "d2:r0", "V3-V2") > 0 and all(
                S("D1", f"d1:10KB:r{r}", "V3-V2") < 0 and S("D2", f"d2:r{r}", "V3-V2") < 0 and
                S("D6", f"d1:10KB:r{r}", "V3-V2") < 0 and S("D6", f"d1:10KB:r{r}", "V3-V2", "median") < 0
                for r in (1, 5, 10)),
        "D2 V2 membesar menurut r; D2 V3 hampir sama di setiap r":
            S("D2", "d2:r0", "V2-V1") < S("D2", "d2:r1", "V2-V1") < S("D2", "d2:r5", "V2-V1") < S("D2", "d2:r10", "V2-V1")
            and abs(S("D2", "d2:r10", "V3-V1") / S("D2", "d2:r0", "V3-V1") - 1) < Decimal("0.01"),
        "D7 V2 lebih tinggi daripada V1 pada n = 1 dan n = 100 (rata-rata dan median)":
            all(S("D7", f"d7:n{n}", "V2-V1", bs) > 0 for n in (1, 100) for bs in ("seluruh ulangan", "median")),
        "M9: selisih M3 (V2, V3) dan M2 V2 terhadap V1 sangat kecil (|persen| < 1); M2 V3 terhadap V1 negatif":
            all(abs(Decimal(s3[(k, f"{k.lower()}:n{n}", p, "seluruh ulangan")]["persen"])) < 1
                for k, p in (("M3", "V2-V1"), ("M3", "V3-V1"), ("M2", "V2-V1")) for n in (1, 10, 50, 100))
            and all(S("M2", f"m2:n{n}", "V3-V1") < 0 for n in (1, 10, 50, 100)),
        "kemiringan D7 V3 kurang dari 0,1 ms per berkas (rata-rata dan median)":
            all(abs(Decimal(gar[("n", "D7", "3", bs)]["kemiringan"])) < Decimal("0.1") for bs in ("rerata", "median")),
        "median D7 V3 total dan P-3 hampir tetap pada keempat n (rentang < 10% dari terkecil)":
            all((max(m) - min(m)) * 10 < min(m) for m in med.values()),
        "D7 V3 lebih tinggi daripada V1 pada n = 1 (rata-rata dan median)":
            all(S("D7", "d7:n1", "V3-V1", bs) > 0 for bs in ("seluruh ulangan", "median")),
        "D7 V3 n = 1 lebih lambat karena bagian P-3: P-3 V3 > V1 dan V2 (rata-rata dan median)":
            all(Decimal(lat[("3", "D7", "d7:n1", "tanpa_rpc")][st]) > Decimal(lat[(v, "D7", "d7:n1", "tanpa_rpc")][st])
                for v in "12" for st in ("rerata", "median")),
        "rata-rata D7 V3 n = 50 terangkat nilai terbesar (tanpa nilai itu dalam 5% dari median; total dan P-3)":
            all(abs((Decimal(v3[("50", vs)]["rerata"]) * int(v3[("50", vs)]["n"]) - Decimal(v3[("50", vs)]["maks"]))
                    / (int(v3[("50", vs)]["n"]) - 1) - Decimal(v3[("50", vs)]["median"])) * 20
                < Decimal(v3[("50", vs)]["median"]) for vs in ("total", "tanpa_rpc")),
        "S2-sub V3 gagal verifikasi cfrag dan S2-proxy V3 ditolak proxy (an6_skenario)":
            any(r["varian"] == "3" and r["skenario"] == "S2-sub" and r["hasil"] == "gagal" and
                r["rincian"].startswith("gagal verifikasi *cfrag*") for r in sk) and
            any(r["varian"] == "3" and r["skenario"] == "S2-proxy" and r["hasil"] == "gagal" and
                r["rincian"].startswith("ditolak *proxy*") for r in sk),
        "M2 dan M4 V2 hampir tidak berubah terhadap V1 (|persen| < 5)": all(abs(Decimal(r["persen"])) < 5 for (k, s, p, bs), r in s3.items() if k in ("M2", "M4") and p == "V2-V1" and bs in ("seluruh ulangan", "median")),
        "kemiringan V3 kurang dari 5% kemiringan V2 (D1, D4, D6, M2, D5, D7)": all(abs(Decimal(gar[(sb, k, "3", "rerata")]["kemiringan"])) * 20 < abs(Decimal(gar[(sb, k, "2", "rerata")]["kemiringan"])) for sb, k in (("r", "D1"), ("r", "D4"), ("r", "D6"), ("n", "M2"), ("n", "D5"), ("n", "D7"))),
    }
    for nama, ok in klaim.items():
        cocok(f"klaim: {nama}", ok)
    frasa = ["hampir tidak tercermin di M9", "muncul di D2 dan tumbuh dengan jumlah penerima aktif",
             "hampir tidak mengubah M2 dan M4", "Varian 3 paling lambat pada *n* = 1 dan paling cepat pada *n* = 10, 50, dan 100",
             "Mulai *r* = 1 (D1, D2, D6) dan *n* = 10 (D7) Varian 3 lebih rendah", "sudah lebih rendah sejak *n* = 1",
             "latensi menyeluruh M4 lebih tinggi pada setiap ukuran berkas", "S1a dan S1b berhasil pada ketiga varian",
             "masing-masing karena gagal verifikasi *cfrag* dan ditolak *proxy*",
             "dan latensi pemberian izin pada *n* = 1 (biaya tetap jalur PRE, bagian 3)",
             "Selisih M3 kedua varian dan selisih M2 Varian 2 sangat kecil (bagian 2), sedangkan selisih M2 Varian 3 "
             "justru negatif", "- [FAKTA] Catatan penafsiran pada Catatan Keputusan bagian 2: bila Varian 2 dan "
             "Varian 3 sama-sama gagal pada S2, kebijakan kunci baru per versi sudah memadai untuk menutup S2"]
    cocok("temuan: pernyataan yang diuji klaim di atas ada di bagian 4", all(f in bag4 for f in frasa),
          str([f for f in frasa if f not in bag4]))
    frasa = ["Kemiringan D7 ditulis dua desimal karena nilai Varian 3 kurang dari 0,1 ms per berkas.",
             "Permintaan transformasi termasuk jalur M4 Varian 3 (K33), sehingga M6 tidak ditambahkan ke M4.",
             "- [FAKTA] K40 tambahan versi 59 menyebut ini biaya tetap jalur PRE (layanan pembantu dan *proxy*) "
             "± 180–200 ms, yang disajikan apa adanya sebagai bagian timbal balik K7."]
    cocok("catatan bagian 2 dan 3: M6 tidak ditambahkan ke M4 (K33); D7 dua desimal; biaya tetap jalur PRE (K40 v59)",
          all(f in md[:i0] for f in frasa), str([f for f in frasa if f not in md[:i0]]))
    cocok("temuan: D7 n = 1 Varian 3 dikaitkan ke biaya tetap jalur PRE (bagian 3)",
          "juga lebih tinggi daripada Varian 2; yang terakhir ini karena biaya tetap jalur PRE (bagian 3)." in bag4)
    wajib = ["K15:", "K17 keputusan kelima:", "K7, batas tataran kedua", "K6:", "K40 tambahan versi 59:", "K32:"]
    cocok("keterbatasan: enam butir wajib ada", all(w in md[i1:] for w in wajib), str([w for w in wajib if w not in md[i1:]]))

    # 6. CSV dan format
    salah = []
    for r in baca("an7_biaya.csv"):
        x = s3[(r["kode_metrik"], r["sel"], r["pasangan"], r["basis"])]
        if any(Decimal(r[k]) != Decimal(x[k]) for k in ("rerata_a", "rerata_b", "selisih", "persen")):
            salah.append((r["kode_metrik"], r["sel"], r["pasangan"], r["basis"]))
    cocok("an7_biaya.csv: setiap baris sama dengan an3_selisih", not salah and len(baca("an7_biaya.csv")) == 101, str(salah[:2]))
    salah = [r for r in baca("an7_keunggulan.csv") if not r["satuan_kemiringan"].startswith("urutan") and any(
        Decimal(r[f"kemiringan_v{v}"]) != Decimal(gar[(r["sumbu"], r["kode_metrik"], v, r["basis"])]["kemiringan"]) for v in "123")]
    cocok("an7_keunggulan.csv: kemiringan sama dengan an4_garis", not salah)
    salah = []
    for n in ("an7_keamanan.csv", "an7_biaya.csv", "an7_keunggulan.csv", "an7_pemeriksaan.csv", "an7_tabel.md"):
        b = (HASIL / n).read_bytes()
        t = b.decode("utf-8")
        if b.count(b"\n") != b.count(b"\r\n") or not b.endswith(b"\r\n") or any(x != x.rstrip() for x in t.split("\r\n")):
            salah.append(n)
    cocok("format: lima keluaran UTF-8, CRLF, tanpa spasi di akhir baris", not salah, str(salah))
    p = baca("an7_pemeriksaan.csv")
    cocok(f"an7_pemeriksaan.csv: {len(p)} butir, semuanya sesuai", p and all(r["status"] == "sesuai" for r in p))

    salah = [t for t in temuan if not t[1]]
    for nama, ok, ket in temuan:
        print(f"  {'COCOK' if ok else 'TIDAK COCOK':<11} {nama}  {ket if not ok else ''}".rstrip())
    print(f"Ringkasan: {len(temuan)} pemeriksaan, {len(temuan) - len(salah)} cocok, {len(salah)} tidak cocok")
    print("PEMERIKSA AN7: COCOK" if not salah else "PEMERIKSA AN7: TIDAK COCOK")
    return 0 if not salah else 1


if __name__ == "__main__":
    sys.exit(main())
