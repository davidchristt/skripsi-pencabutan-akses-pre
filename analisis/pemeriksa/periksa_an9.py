# -*- coding: utf-8 -*-
r"""Pemeriksa AN9 (langkah 7.6): cocokkan keluaran AN9 dengan sumbernya, ditulis terpisah dari an9.py.

Tidak mengimpor an1, an2, an3, an9, atau an9_data. Membaca keluaran AN9 (an9_klaim.csv, an9_bukti.csv,
an9_kualitatif.csv, an9_kuantitatif.csv, an9_pemanasan.csv, an9_persiapan.csv, an9_pemeriksaan.csv,
an9_tabel.md) dan sumbernya (CSV pengukuran osaka dan sepolia, persiapan.csv osaka dan Sepolia,
pengecualian_data.csv, an4_garis.csv, perkiraan_batas.csv), lalu menghitung ulang angka dan memeriksa susunan
klaim. Angka Romel diketik ulang dari Tabel 3 (hal. 10) dan angka K40 keputusan kedua dan ketiga dari Catatan
Keputusan; bagian 6 menurut K42 keputusan ketiga (Catatan Keputusan versi 63). Jalankan dari folder sistem:

    py -3.12 analisis\pemeriksa\periksa_an9.py
"""
import csv
import hashlib
import re
import statistics
import sys
from collections import Counter, defaultdict
from decimal import ROUND_HALF_UP, Decimal, localcontext
from fractions import Fraction as Q
from pathlib import Path

sys.dont_write_bytecode = True
AKAR = Path(__file__).resolve().parents[2]
H = "results/analisis"
ACUAN_SIDIK = {
    "results/pengukuran/osaka/varian1.csv": "18f8d7b5d83c07d5f485db0fa94f72bf8b01e4a27bd8df16fbc1aa0430c04fbc",
    "results/pengukuran/osaka/varian2.csv": "147035d618aa3b7cded74a864dac43b7c9360657cf5604983f2f4ea044acd6af",
    "results/pengukuran/osaka/varian3.csv": "727321ceb8441160fe79bf492ec6d451caee8500c61c737ee3e9e68be1096ce5",
    "results/pengukuran/sepolia/varian1.csv": "b97318e17a771349d108f4262f70b5b9486c8b87920ad105e82830baffdb6df3",
    "results/pengukuran/sepolia/varian2.csv": "73176b16c976eddbc8caad533e75f97460d3f98c71266b54cf4fc5b3ee3d675c",
    "results/pengukuran/sepolia/varian3.csv": "14ffee7a880527fdaa388c4893ce2b02615b57c708c188f6f1108dad62d60cc4",
    "results/pengukuran/pengecualian_data.csv": "1030a6266494e3b3e44b1b31516c4c1e7369f28c2d7ba40b65c98ce4c5959dc4",
    "results/analisis/an4_garis.csv": "7e6c821c8272761b43a56edcd3f7d0831572046b82e533533df4715c16007038",
    "results/tahap6/pasca-pengukuran/perkiraan_batas.csv":
        "9b34a5b1dfd67aa692ef857c1de831e4648e3a8be32a0965c32fbcc5bf19501a",
    # K42 keputusan ketiga: data persiapan osaka (commit e9d5a69) dan Sepolia (commit be91204)
    "results/pengukuran/osaka/persiapan.csv": "17a326eedc8363c0e0f5d5f03918262b1ee3aff4dd600958f9b421c5c4a8d3d7",
    "results/pengukuran/sepolia/persiapan.csv": "b7cd957a6ab3ba4061f4428aaea88d3c404bae6fc6972bf5f9abea8eb930005b",
}
ROMEL = {"addRecord (first)": 183742, "addRecord (subsequent)": 166542, "grantPermissionBySig": 78331,
         "revokePermission": 31204}  # Tabel 3 Romel, hal. 10
K40_TEKS = ("28.771", "28.793", "48.730", "138.899", "666.032", "4,23", "4,79", "2,68", "+4,2%", "140,8", "140,2",
            "211", "210", "120 berkas")
STATUS = {"sesuai", "sebagian", "berbeda", "tidak ditemukan", "di luar sumber", "belum terverifikasi"}
HALAMAN = {"xia": (-1, 1, 16), "dub": (649, 650, 659), "romel": (0, 1, 14), "rod": (0, 1, 16),
           "ettp": (0, 1, 24)}  # ettp: teks lengkap Ettaloui, 24 halaman (K42 keputusan keenam)
WEB = {"eren", "ett", "ettw", "springer"}
T = range(1, 101)
gagal = []


def cek(butir, harapan, hasil):
    ok = str(harapan) == str(hasil)
    print(f"{'sesuai' if ok else 'TIDAK SESUAI':<13} {butir}" + ("" if ok else f"  harapan={harapan}  hasil={hasil}"))
    if not ok:
        gagal.append(butir)


def baca(rel):
    with open(AKAR / rel, encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def sidik(rel):
    return hashlib.sha256((AKAR / rel).read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def enam(v):
    """Pembulatan 6 desimal setengah ke atas, seperti csv_angka AN2."""
    with localcontext() as c:
        c.prec = 60
        d = (Decimal(v.numerator) / Decimal(v.denominator)).quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP)
    return str(d if d != 0 else abs(d))


def sd(x):
    m = sum(x, Q(0)) / len(x)
    var = sum(((a - m) ** 2 for a in x), Q(0)) / (len(x) - 1)
    with localcontext() as c:
        c.prec = 60
        return (Decimal(var.numerator) / Decimal(var.denominator)).sqrt()


def enam_d(d):
    with localcontext() as c:
        c.prec = 60
        return str(d.quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP))


def catatan(t):
    return dict(x.split("=", 1) for x in t.split(";") if "=" in x)


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    print("Pemeriksa AN9 (langkah 7.6)")
    for rel, h in ACUAN_SIDIK.items():
        cek(f"sidik {rel}", h, sidik(rel))
    # Pengecualian tidak menyentuh M2, M3, dan D1 pada berkas osaka dan sepolia yang dipakai
    ped = baca("results/pengukuran/pengecualian_data.csv")
    kena = [r for r in ped if re.search(r"/(osaka|sepolia)/", r["berkas"]) and set(r["kode_metrik"].split("|")) &
            {"M2", "M3", "D1"}]
    cek("pengecualian tidak menyentuh M2, M3, D1 di osaka/ dan sepolia/", 0, len(kena))

    # ------------------------------------------------ data mentah
    g = defaultdict(list)  # (sumber, varian, kode, sel) -> [(nomor, nilai, catatan, jbp)]
    for s in ("osaka", "sepolia"):
        for v in "123":
            for r in baca(f"results/pengukuran/{s}/varian{v}.csv"):
                if r["kode_metrik"] in ("M2", "M3", "D1"):
                    c = catatan(r["catatan"])
                    g[(s, v, r["kode_metrik"], c["sel"])].append((int(r["nomor_pengulangan"]), Q(r["nilai"]), c,
                                                                   int(r["jumlah_berkas_pasien"])))
    st = {}
    for k, xs in g.items():
        ul = [x for x in xs if x[2].get("kondisi") != "pertama"]
        pm = [x for x in xs if x[2].get("kondisi") == "pertama"]
        cek(f"jumlah {k}", "30|1|0", f"{len(ul)}|{len(pm)}|{pm[0][0] if pm else '-'}")
        nilai = [x[1] for x in ul]
        st[k] = {"rerata": sum(nilai, Q(0)) / len(nilai), "sd": sd(nilai), "median": Q(statistics.median(nilai)),
                 "min": min(nilai), "maks": max(nilai), "nol": sum(1 for x in ul if int(x[2].get("nol", "0")) > 0),
                 "pem": pm[0][1], "jbp": pm[0][3], "punya_nol": all("nol" in x[2] for x in ul)}

    # ------------------------------------------------ an9_kuantitatif.csv
    kq = baca(f"{H}/an9_kuantitatif.csv")
    idx = {(r["bagian"], r["butir"], r["varian"], r["n"]): r for r in kq}
    for nama, nilai in ROMEL.items():
        cek(f"Romel {nama}", nilai, idx[("romel", nama, "", "")]["nilai"])
    for s in ("osaka", "sepolia"):
        for v in "123":
            for k in ("M2", "M3"):
                for n in (1, 10, 50, 100):
                    x, r = st[(s, v, k, f"{k.lower()}:n{n}")], idx[(f"gas_{s}", f"{k} rerata", v, str(n))]
                    cek(f"{s} {k} V{v} n{n} rerata", enam(x["rerata"]), r["nilai"])
                    harap = f"SD {enam_d(x['sd'])}; median {enam(x['median'])}; 30 ulangan" + (
                        f"; ulangan nol > 0: {x['nol']}" if k == "M2" and v != "3" else "")
                    cek(f"{s} {k} V{v} n{n} keterangan", harap, r["keterangan"])
    garis = {}
    for s in ("osaka", "sepolia"):
        for v in "12":
            y = {n: st[(s, v, "M2", f"m2:n{n}")]["rerata"] for n in (1, 10, 50, 100)}
            b = (y[100] - y[1]) / 99
            a = y[1] - b
            garis[(s, v)] = (a, b)
            cek(f"garis {s} V{v} kemiringan", enam(b), idx[(f"garis_{s}", "M2 kemiringan (gas per berkas tambahan)",
                                                            v, "1;100")]["nilai"])
            cek(f"garis {s} V{v} titik potong", enam(a), idx[(f"garis_{s}", "M2 titik potong", v, "")]["nilai"])
            sm = [(y[n] - (a + b * n)) / (a + b * n) * 100 for n in (10, 50)]
            cek(f"garis {s} V{v} simpangan", f"{enam(sm[0])};{enam(sm[1])}",
                idx[(f"garis_{s}", "M2 simpangan titik tengah", v, "10;50")]["nilai"])
    for v in "123":
        for k in ("M2", "M3"):
            for n in (1, 10, 50, 100):
                ras = st[("sepolia", v, k, f"{k.lower()}:n{n}")]["rerata"] / st[("osaka", v, k, f"{k.lower()}:n{n}")][
                    "rerata"]
                cek(f"rasio {k} V{v} n{n}", enam(ras),
                    idx[("sepolia_osaka", f"{k} rasio Sepolia/osaka", v, str(n))]["nilai"])
    for s in ("osaka", "sepolia"):
        for n in (1, 10, 50, 100):
            ras = st[(s, "1", "M2", f"m2:n{n}")]["rerata"] / st[(s, "3", "M2", f"m2:n{n}")]["rerata"]
            cek(f"antarvarian {s} n{n}", enam(ras),
                idx[("antarvarian", "M2 rasio Varian 1/Varian 3", s, str(n))]["nilai"])
    # Angka K40 keputusan ketiga, dihitung ulang dengan pembulatan sendiri
    o = {v: st[("osaka", v, "M3", "m3:n1")]["rerata"] for v in "123"}
    cek("K40 M3 osaka dibulatkan", "28771|28793|28793", "|".join(str(round(o[v])) for v in "123"))
    cek("K40 M2 V3 osaka", 48730, round(st[("osaka", "3", "M2", "m2:n1")]["rerata"]))
    cek("K40 kemiringan osaka V1", 138899, round(garis[("osaka", "1")][1]))
    cek("K40 kemiringan Sepolia V1", 666032, round(garis[("sepolia", "1")][1]))
    cek("K40 rasio per berkas V1 (1 desimal)", "4.8",
        f"{float(garis[('sepolia', '1')][1] / garis[('osaka', '1')][1]):.1f}")

    # ------------------------------------------------ batas dan M6
    bt = baca("results/tahap6/pasca-pengukuran/perkiraan_batas.csv")
    for v, harap in (("1", 211), ("2", 210)):
        ok = [int(r["jumlah_berkas"]) for r in bt if r["varian"] == v and r["hasil"] == "berhasil"]
        ng = [int(r["jumlah_berkas"]) for r in bt if r["varian"] == v and r["hasil"] == "gagal"]
        cek(f"batas V{v}", f"{harap}|{harap + 1}", f"{max(ok)}|{min(ng)}")
        r = idx[("batas", "terbesar berhasil menurut eth_estimateGas", v, str(harap))]
        gas = {r2["gas_perkiraan"] for r2 in bt if r2["varian"] == v and r2["hasil"] == "berhasil"
               and int(r2["jumlah_berkas"]) == harap}
        cek(f"batas V{v} gas perkiraan", "|".join(sorted(gas)), r["nilai"])
        y1 = st[("sepolia", v, "M2", "m2:n1")]["median"]
        y100 = st[("sepolia", v, "M2", "m2:n100")]["median"]
        b = (y100 - y1) / 99
        cek(f"batas V{v} turunan median", enam(y1 - b + b * harap),
            idx[("batas", "gas pada batas, turunan garis median", v, str(harap))]["nilai"])
        a, b = garis[("sepolia", v)]
        cek(f"batas V{v} turunan rerata", enam(a + b * harap),
            idx[("batas", "gas pada batas, turunan garis rerata", v, str(harap))]["nilai"])
    a4 = {r["basis"]: r for r in baca("results/analisis/an4_garis.csv") if r["kode_metrik"] == "M6"}
    for basis, r in a4.items():
        k = idx[("m6", f"M6 10 KB ke 10 MB ({basis})", "3", "")]
        cek(f"M6 {basis}", f"{r['y_awal']};{r['y_akhir']}", k["nilai"])
        cek(f"M6 {basis} tidak meningkat", "ya", "ya" if Q(r["perubahan_ujung_persen"]) <= 0 else "tidak")

    # ------------------------------------------------ an9_pemanasan.csv
    pm = baca(f"{H}/an9_pemanasan.csv")
    cek("pemanasan: 24 baris", 24, len(pm))
    for r in pm:
        x = st[("sepolia", r["varian"], "D1", r["sel"])]
        harap = [enam(x["pem"]), str(x["jbp"]), "30", "tidak berlaku" if r["varian"] == "3" else str(x["nol"]),
                 enam(x["min"]), enam(x["maks"]), enam(x["rerata"]), enam(x["median"]), enam(x["pem"] - x["median"]),
                 "ya" if x["min"] <= x["pem"] <= x["maks"] else "tidak"]
        hasil = [r["pemanasan"], r["berkas_pasien_sebelumnya"], r["n_ulangan"], r["ulangan_nol"], r["min"], r["maks"],
                 r["rerata"], r["median"], r["selisih_pemanasan_median"], r["di_dalam_rentang"]]
        cek(f"pemanasan V{r['varian']} {r['sel']}", "|".join(harap), "|".join(hasil))
    cek("pemanasan: berkas pasien sebelumnya >= 1 pada semua sel", "ya",
        "ya" if all(int(r["berkas_pasien_sebelumnya"]) >= 1 for r in pm) else "tidak")

    # ------------------------------------------------ an9_persiapan.csv (K42 keputusan ketiga)
    pr = baca(f"{H}/an9_persiapan.csv")
    harap_p = []
    for data in ("osaka", "sepolia"):
        R = baca(f"results/pengukuran/{data}/persiapan.csv")
        for v in ("1", "2", "3"):
            Rv = sorted((r for r in R if r["varian"] == v), key=lambda r: r["waktu"])

            def ambil(pasien, rr, pertama):
                return [Q(r["nilai"]) for r in Rv if catatan(r["catatan"])["pasien"] == pasien
                        and r["ukuran_berkas"] == "10240" and r["jumlah_penerima"] == rr
                        and (r["jumlah_berkas_pasien"] == "0") == pertama
                        and (pertama or catatan(r["catatan"]).get("nol") != "1")]
            pp, gab = [], []
            for pasien in ("account1", "pasien-m2-n10", "pasien-m2-n50"):
                a, b = ambil(pasien, "0", True), ambil(pasien, "0", False)
                me = Q(statistics.median(b))
                pp.append(a[0])
                gab += b
                harap_p.append([data, v, "pasien", pasien, "0", enam(a[0]), "berkas berikutnya pasien yang sama",
                                str(len(b)), enam(min(b)), enam(max(b)), enam(me), enam(a[0] - me),
                                enam((a[0] - me) / me * 100), ""])
            r0 = Rv[0]
            c0 = catatan(r0["catatan"])
            sama = ambil(c0["pasien"], r0["jumlah_penerima"], False)
            pemb, dasar = (sama, "berkas 10 KB berikutnya pasien yang sama") if sama else \
                (gab, "berkas berikutnya ketiga pasien")
            x, me = Q(r0["nilai"]), Q(statistics.median(pemb))
            harap_p.append([data, v, "kontrak", c0["pasien"], r0["jumlah_penerima"], enam(x), dasar, str(len(pemb)),
                            enam(min(pemb)), enam(max(pemb)), enam(me), enam(x - me), enam((x - me) / me * 100),
                            enam(x - Q(statistics.median(pp))) if r0["jumlah_penerima"] == "0" else ""])
    cek("persiapan: 24 baris (dua data x tiga varian x empat baris)", 24, len(pr))
    for h_, r in zip(harap_p, pr):
        cek(f"persiapan {r['data']} V{r['varian']} {r['kelompok']} {r['pasien']}", "|".join(h_), "|".join(r.values()))
    osk = [r for r in pr if r["data"] == "osaka"]
    cek("persiapan osaka: selisih per pasien 17.000 sampai 17.200 gas; kontrak menambah 17.000 sampai 17.200",
        "ya", "ya" if all(17000 <= Q(r["selisih"]) <= 17200 for r in osk if r["kelompok"] == "pasien")
        and all(17000 <= Q(r["selisih_terhadap_berkas_pertama_pasien"]) <= 17200 for r in osk
                if r["kelompok"] == "kontrak") else "tidak")
    cek("persiapan: berkas pertama kontrak osaka pasien-m2-n1 r=0; Sepolia pasien-d1-r1 r=1", "ya",
        "ya" if [(r["data"], r["pasien"], r["jumlah_penerima"]) for r in pr if r["kelompok"] == "kontrak"] ==
        [("osaka", "pasien-m2-n1", "0")] * 3 + [("sepolia", "pasien-d1-r1", "1")] * 3 else "tidak")
    ukur6 = (AKAR / "blockchain/pengukuran/ukur6.js").read_text(encoding="utf-8").replace("\r\n", "\n")
    blok = ukur6[ukur6.index('if (u.jenis === "d1") {'):]
    cek("ukur6.js: jumlahBerkas dihitung sebelum daftarBerkas", "ya",
        "ya" if blok.index("const jumlahBerkas = (ks.berkas[pasien] ?? []).length;")
        < blok.index('fungsi: "daftarBerkas"') else "tidak")

    # ------------------------------------------------ klaim, bukti, kualitatif
    kl = baca(f"{H}/an9_klaim.csv")
    bk = baca(f"{H}/an9_bukti.csv")
    ku = baca(f"{H}/an9_kualitatif.csv")
    cek("klaim: kode", ",".join(f"K{i:02d}" for i in range(1, 26)), ",".join(r["kode"] for r in kl))
    cek("klaim: status dikenal", 0, sum(1 for r in kl if r["status"] not in STATUS))
    hit = Counter(r["status"] for r in kl)
    cek("klaim: rekap status", "sesuai 13|sebagian 7|tidak ditemukan 2|berbeda 2|di luar sumber 1",
        "|".join(f"{s} {hit[s]}" for s in ("sesuai", "sebagian", "tidak ditemukan", "berbeda", "di luar sumber")))
    per = Counter(r["kode"] for r in bk)
    cek("klaim: tanpa bukti hanya baris penelitian ini", "K25",
        ",".join(r["kode"] for r in kl if not per[r["kode"]]))
    salah = []
    for r in bk:
        if r["sumber"] in HALAMAN:
            gs, lo, hi = HALAMAN[r["sumber"]]
            if str(int(r["halaman_pdf"]) + gs) != r["halaman_cetak"] or not lo <= int(r["halaman_cetak"]) <= hi:
                salah.append(f"{r['kode']}.{r['nomor']}")
        elif r["sumber"] not in WEB or r["halaman_pdf"] != "0":
            salah.append(f"{r['kode']}.{r['nomor']}")
        if not r["kutipan"].strip():
            salah.append(f"{r['kode']}.{r['nomor']} kosong")
    cek("bukti: halaman cetak = PDF + geser dan di dalam rentang makalah", "-", ",".join(salah) or "-")
    cek("bukti: kode Q01-Q12 dan L01-L03 punya bukti", "ya",
        "ya" if all(per[f"Q{i:02d}"] for i in range(1, 13)) and all(per[f"L0{i}"] for i in (1, 2, 3)) else "tidak")
    l01 = [r["kutipan"] for r in bk if r["kode"] == "L01"][0]
    cek("bukti: angka Romel ada di kutipan Tabel 3 (L01)", "ya",
        "ya" if all(f"{n} {v:,}" in l01 for n, v in ROMEL.items()) else "tidak")
    cek("kualitatif: 15 sel, lima penelitian x tiga aspek", "15|5|mekanisme,keamanan,data",
        f"{len(ku)}|{len({r['penelitian'] for r in ku})}|" + ",".join(dict.fromkeys(r["aspek"] for r in ku)))

    # ------------------------------------------------ tabel md dan pemeriksaan AN9
    md = (AKAR / H / "an9_tabel.md").read_bytes()
    cek("md: akhir baris CRLF saja", "ya", "ya" if b"\n" not in md.replace(b"\r\n", b"") else "tidak")
    t = md.decode("utf-8")
    kode = {r["kode"] for r in kl} | {r["kode"] for r in ku} | {"L01", "L02", "L03"}
    cek("md: setiap kode K, Q, L muncul", "-", ",".join(sorted(k for k in kode if not re.search(rf"\b{k}\b", t))) or "-")
    cek("md: angka Romel tercantum", "ya", "ya" if all(f"{v:,}".replace(",", ".") in t for v in ROMEL.values())
        else "tidak")
    cek("md: angka K40 tercantum", "-", ",".join(x for x in K40_TEKS if x not in t) or "-")
    cek("md: frasa menurut perkiraan", "ya", "ya" if "menurut perkiraan" in t else "tidak")
    cek("md: tanpa kata perlindungan", 0, len(re.findall("perlindungan", t, re.I)))
    cek("md: tanpa 0x", 0, len(re.findall(r"0x[0-9a-fA-F]", t)))
    cek("md: tanpa angka hasil Rodrigues", "-", ",".join(re.findall(
        r"(?<![\d.,])(1\.?154|3\.?870|2\.?715|869|188|903|2\.?529|1\.?245|2\.?877|342|348)(?![\d.,])", t)) or "-")
    cek("md: tanpa angka simulasi 196/195", 0, len(re.findall(r"(?<![\d.,])19[56](?![\d.,])", t)))
    bag6 = t[t.index("## 6. "):t.index("## 7. ")]
    cek("md bagian 6: judul K42 ketiga, tiga subbagian, label K42", "ya", "ya" if all(x in bag6 for x in (
        "## 6. Pola berkas pertama–berikutnya dan `addRecord` Romel (K42 keputusan ketiga; K24 alasan 4)",
        "### 6.1 Data persiapan `osaka` (pembanding Romel)", "### 6.2 Data persiapan Sepolia (temuan)",
        "### 6.3 Lampiran: pemanasan D1 (protokol K24)",
        "Pengamatan satu transaksi per pasien dari data persiapan, bukan ulangan; data pendukung `osaka`",
        "penyebab pada Romel tidak dapat diperiksa karena kodenya tidak lengkap",
        "K24 alasan 4 tidak dipenuhi oleh pemanasan", "Protokol K24 tidak berubah")) else "tidak")
    kurang = [r for r in pr if r["kelompok"] == "pasien" and not any(
        ln.startswith(f"| {r['varian']} | `{r['pasien']}` |") and f"| {r['n_pembanding']}, " in ln for ln in bag6.split("\r\n"))]
    cek("md bagian 6: setiap baris pasien an9_persiapan.csv ada di tabel", "-", ",".join(
        f"{r['data']}:{r['varian']}:{r['pasien']}" for r in kurang) or "-")
    cek("md bagian 8: keterbatasan Ettaloui diganti; nomor 5 data persiapan", "ya", "ya" if
        "3. Kutipan halaman web (Eren dan Springer) tidak bergambar." in t and "5. Pembanding pertama–berikutnya "
        "memakai pengamatan satu transaksi per pasien dari data persiapan, bukan ulangan" in t
        and "Teks lengkap Ettaloui et al. (2024) belum dibaca" not in t else "tidak")
    pe = baca(f"{H}/an9_pemeriksaan.csv")
    cek("an9_pemeriksaan: semua sesuai", f"{len(pe)}|0", f"{len(pe)}|{sum(1 for r in pe if r['status'] != 'sesuai')}")
    print(f"Pemeriksa AN9: {len(gagal)} tidak sesuai.")
    return 1 if gagal else 0


if __name__ == "__main__":
    sys.exit(main())
