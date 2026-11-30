# -*- coding: utf-8 -*-
r"""AN4 Tahap 7 (K41): pola pertumbuhan terhadap ukuran berkas, n, dan r.

Baca saja: data dimuat lewat an1.muat(), rata-rata per sel dihitung ulang lewat an2.hitung()
(pecahan eksak); keluaran hanya ke results/analisis/. Jalankan dari folder sistem:

    py -3.12 analisis\an4.py

Pustaka bawaan Python saja; berjalan pada Python 3.10 sampai 3.13.

Isi (Rancangan AN4; K40 keputusan kelima dan ketiga; K41 T3 dan T4):
- Garis turunan dari dua titik ujung, mengikuti K40 keputusan ketiga (per berkas tambahan):
  kemiringan = (y_akhir - y_awal) / (x_akhir - x_awal), dari rata-rata seluruh ulangan.
- Titik tengah sebagai pemeriksa kelurusan: simpangan = (y_terukur - y_garis) / y_garis x 100.
- Perubahan antartitik ujung dalam persen. Tanpa ambang uji.
Sumbu:
- ukuran berkas (MB = 2^20 bita): D6 r = 0, M4, M6; ujung 10 KB dan 10 MB.
- n (jumlah berkas pasien): M2, M3, D5, D7; ujung 1 dan 100. M5: ujung 1 dan 50 dengan titik
  tengah 10 (sesi 4); n = 100 (sesi 7) disajikan terpisah dan berlabel (K41 T4).
- r (jumlah penerima aktif, sel 10 KB): D1 (r = 0 dari gabungan lima ukuran, T2), D3, D4, D6;
  ujung 0 dan 10.
Pelengkap median (K41 tambahan versi 62): garis yang sama juga ditarik dari median untuk latensi
(D6, D7, M4, M5, M6). Angka utama tetap dari rata-rata.
"""
import hashlib
import sys
from fractions import Fraction
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import an1  # noqa: E402
import an2  # noqa: E402

MB = Fraction(1, 1)
UKURAN_MB = {"10KB": Fraction(10, 1024), "100KB": Fraction(100, 1024), "1MB": MB, "5MB": 5 * MB, "10MB": 10 * MB}
SEL_UKURAN = ("10KB", "100KB", "1MB", "5MB", "10MB")

# (sumbu, kode, [(label titik, x, sel)], indeks ujung awal, indeks ujung akhir, titik terpisah)
GARIS = [
    ("ukuran", "D6", [(u, UKURAN_MB[u], f"d1:{u}:r0") for u in SEL_UKURAN], 0, 4, []),
    ("ukuran", "M4", [(u, UKURAN_MB[u], f"m4:{u}") for u in SEL_UKURAN], 0, 4, []),
    ("ukuran", "M6", [(u, UKURAN_MB[u], f"m4:{u}") for u in SEL_UKURAN], 0, 4, []),
    ("n", "M2", [(f"n{k}", Fraction(k), f"m2:n{k}") for k in (1, 10, 50, 100)], 0, 3, []),
    ("n", "M3", [(f"n{k}", Fraction(k), f"m3:n{k}") for k in (1, 10, 50, 100)], 0, 3, []),
    ("n", "D5", [(f"n{k}", Fraction(k), f"m2:n{k}") for k in (1, 10, 50, 100)], 0, 3, []),
    ("n", "D7", [(f"n{k}", Fraction(k), f"d7:n{k}") for k in (1, 10, 50, 100)], 0, 3, []),
    ("n", "M5", [(f"n{k}", Fraction(k), f"m2:n{k}") for k in (1, 10, 50)], 0, 2, [("n100", Fraction(100), "m2:n100")]),
    ("r", "D1", [("r0", Fraction(0), "d1:r0")] + [(f"r{k}", Fraction(k), f"d1:10KB:r{k}") for k in (1, 5, 10)], 0, 3, []),
    ("r", "D3", [(f"r{k}", Fraction(k), f"d1:10KB:r{k}") for k in (0, 1, 5, 10)], 0, 3, []),
    ("r", "D4", [(f"r{k}", Fraction(k), f"d1:10KB:r{k}") for k in (0, 1, 5, 10)], 0, 3, []),
    ("r", "D6", [(f"r{k}", Fraction(k), f"d1:10KB:r{k}") for k in (0, 1, 5, 10)], 0, 3, []),
]
SATUAN_X = {"ukuran": "MB", "n": "berkas", "r": "penerima"}
DESIMAL_KEMIRINGAN = {"gas": 0, "bita": 0, "operasi": 1, "ms": 1}
GARIS_PER_SUMBU = {"ukuran": 7, "n": 13, "r": 12}
KODE_MEDIAN = ("M4", "M5", "M6", "D6", "D7")  # K41 tambahan versi 62
GARIS_MEDIAN = 14  # D6 ukuran 3 + D6 r 3 + D7 3 + M4 3 + M5 1 + M6 1


def label_titik(t):
    if t in UKURAN_MB:
        return t.replace("KB", " KB").replace("MB", " MB")
    return f"*{t[0]}* = {t[1:]}"


def rerata_per_sel(sel_gas, sel_hitung, lat):
    """{(basis, varian, kode, sel): (nilai, sesi)}; basis 'rerata' untuk semua, 'median' untuk latensi."""
    m = {}
    for v, kode, sel, r in sel_gas + sel_hitung:
        m[("rerata", v, kode, sel)] = (r["rerata"], r["sesi"])
    for v, kode, sel, sesi, nama, n429, r in lat:
        if nama == "total":
            m[("rerata", v, kode, sel)] = (r["rerata"], sesi)
            m[("median", v, kode, sel)] = (r["median"], sesi)
    return m


def hitung(m, p):
    garis, titik = [], []
    for basis in ("rerata", "median"):
        for spek in GARIS:
            if basis == "rerata" or spek[1] in KODE_MEDIAN:
                g, t = hitung_satu(m, basis, *spek)
                garis += g
                titik += t
    for sumbu, n in GARIS_PER_SUMBU.items():
        p.cek(f"garis:{sumbu}", f"jumlah garis rata-rata pada sumbu {sumbu}", n,
              sum(1 for g in garis if g[0] == sumbu and g[-1] == "rerata"))
    p.cek("garis:median", "jumlah garis median (D6, D7, M4, M5, M6)", GARIS_MEDIAN,
          sum(1 for g in garis if g[-1] == "median"))
    p.cek("garis:sesi_tunggal", "garis yang titiknya melintasi sesi: hanya gas dan hitungan (M2, M3, D5), tidak ada garis latensi",
          "D5:1|D5:2|D5:3|M2:1|M2:2|M2:3|M3:1|M3:2|M3:3",
          "|".join(sorted(f"{g[1]}:{g[2]}" for g in garis if "|" in g[10] and g[-1] == "rerata")))
    return garis, titik


def hitung_satu(m, basis, sumbu, kode, daftar, i0, i1, terpisah):
    garis, titik = [], []
    m = {k[1:]: v for k, v in m.items() if k[0] == basis}
    for v in an1.VARIAN:
        if (v, kode, daftar[0][2]) not in m:
            continue
        for t, x, sel in daftar + terpisah:
            if (v, kode, sel) not in m:
                raise an1.Berhenti(f"sel {kode} {sel} Varian {v} tidak ada untuk sumbu {sumbu}")
        (t0, x0, s0), (t1, x1, s1) = daftar[i0], daftar[i1]
        y0, y1 = m[(v, kode, s0)][0], m[(v, kode, s1)][0]
        miring = (y1 - y0) / (x1 - x0)
        simp = []
        for i, (t, x, sel) in enumerate(daftar):
            y, sesi = m[(v, kode, sel)]
            yg = y0 + miring * (x - x0)
            peran = "ujung" if i in (i0, i1) else "tengah"
            dev = (y - yg) / yg * 100 if peran == "tengah" else None
            if dev is not None:
                simp.append((t, dev))
            titik.append((sumbu, kode, v, t, x, y, yg, dev, peran, sesi, basis))
        for t, x, sel in terpisah:
            y, sesi = m[(v, kode, sel)]
            titik.append((sumbu, kode, v, t, x, y, None, None, f"terpisah (sesi {sesi})", sesi, basis))
        garis.append((sumbu, kode, v, t0, t1, y0, y1, miring, (y1 - y0) / y0 * 100, simp,
                      "|".join(sorted({z for _, _, s in daftar for z in m[(v, kode, s)][1].split("|")}, key=int)),
                      basis))
    return garis, titik


def tabel_md(garis, titik):
    L = ["# AN4 — pola pertumbuhan", "",
         "Dihasilkan `analisis/an4.py` (Tahap 7, K41). Garis turunan dari dua titik ujung (K40 keputusan ketiga): "
         "kemiringan = (*y* akhir − *y* awal) / (*x* akhir − *x* awal), dari rata-rata seluruh ulangan. Titik tengah "
         "adalah pemeriksa kelurusan: simpangan = (*y* terukur − *y* garis) / *y* garis × 100. Perubahan ujung = "
         "(*y* akhir − *y* awal) / *y* awal × 100. Tanpa ambang uji; \"tetap atau meningkat\" dijawab secara deskriptif. "
         "MB = 2^20 bita.", ""]
    judul = {"ukuran": "Sumbu ukuran berkas (titik 10 KB, 100 KB, 1 MB, 5 MB, 10 MB)",
             "n": "Sumbu jumlah berkas pasien *n* (titik 1, 10, 50, 100)",
             "r": "Sumbu jumlah penerima aktif *r* pada 10 KB (titik 0, 1, 5, 10)"}
    L[2] += (" Untuk latensi (D6, D7, M4, M5, M6), garis yang sama juga ditarik dari median sebagai pelengkap "
             "(K41 tambahan versi 62); angka utama tetap rata-rata.")
    urut_garis = {(spek[0], spek[1]): i for i, spek in enumerate(GARIS)}
    nama_basis = {"rerata": "rata-rata", "median": "median"}
    kunci = lambda g: (urut_garis[(g[0], g[1])], g[2], g[-1] != "rerata")  # noqa: E731
    for sumbu in ("ukuran", "n", "r"):
        L += [f"## {judul[sumbu]}", "",
              "| Kode | Varian | Basis | Garis turunan dari titik | Kemiringan | Perubahan ujung | Simpangan titik tengah | Sesi |",
              "|---|---|---|---|---|---|---|---|"]
        for s, kode, v, t0, t1, y0, y1, miring, ubah, simp, sesi, basis in sorted((g for g in garis if g[0] == sumbu),
                                                                                   key=kunci):
            sat = an1.SATUAN[kode]
            kem = f"{an3_bertanda(miring, DESIMAL_KEMIRINGAN[sat])} {sat}/{SATUAN_X[sumbu]}"
            sp = "; ".join(f"{label_titik(t)}: {an3_bertanda(d, 1)}%" for t, d in simp)
            L.append(f"| {kode} | {v} | {nama_basis[basis]} | {label_titik(t0)} dan {label_titik(t1)} | {kem} | "
                     f"{an3_bertanda(ubah, 1)}% | {sp} | {sesi.replace('|', ', ')} |")
        L.append("")
    L += ["## Garis dengan tanda kemiringan rata-rata dan median berbeda (K41 tambahan versi 62)", "",
          "Kesimpulan \"tetap\" atau \"meningkat\" untuk garis ini tidak ditarik dari rata-rata saja; keduanya "
          "disajikan dan ulangan yang menarik rata-rata ditunjuk (daftar pencilan di `an2_tabel.md`).", "",
          "| Sumbu | Kode | Varian | Kemiringan rata-rata (perubahan ujung) | Kemiringan median (perubahan ujung) |",
          "|---|---|---|---|---|"]
    ada = False
    for g in garis:
        if g[-1] != "median":
            continue
        r = next(h for h in garis if h[:3] == g[:3] and h[-1] == "rerata")
        d = DESIMAL_KEMIRINGAN[an1.SATUAN[g[1]]]
        a, b = r[7], g[7]  # tanda eksak kemiringan (sama dengan tanda perubahan ujung)
        if (a > 0) != (b > 0) or (a < 0) != (b < 0):
            ada = True
            sat = f"{an1.SATUAN[g[1]]}/{SATUAN_X[g[0]]}"
            L.append(f"| {g[0]} | {g[1]} | {g[2]} | {an3_bertanda(r[7], d)} {sat} ({an3_bertanda(r[8], 1)}%) | "
                     f"{an3_bertanda(g[7], d)} {sat} ({an3_bertanda(g[8], 1)}%) |")
    if not ada:
        L.append("| — | — | — | tidak ada | — |")
    L.append("")
    sendiri = [x for x in titik if x[8].startswith("terpisah")]
    if sendiri:
        L += ["## Titik yang disajikan terpisah (K41 T4)", "",
              "| Kode | Varian | Titik | Basis | Nilai | Keterangan |", "|---|---|---|---|---|---|"]
        for sumbu, kode, v, t, x, y, yg, dev, peran, sesi, basis in sendiri:
            L.append(f"| {kode} | {v} | {label_titik(t)} | {nama_basis[basis]} | {an2.angka_id(y, 1)} ms | "
                     f"{peran}; tidak dipakai untuk garis |")
        L.append("")
    return "\n".join(L)


def an3_bertanda(v, desimal):
    s = an2.angka_id(v, desimal)
    return s if s.startswith("−") or an2.bulatkan(v, desimal) == 0 else "+" + s


def main():
    print("AN4 Tahap 7 (K41): pola pertumbuhan")
    p = an1.Pemeriksaan()
    try:
        hasil = an1.muat()
        p2 = an1.Pemeriksaan()
        sel_gas, sel_hitung, t2, lat = an2.hitung(hasil["data"], p2)
        if p2.gagal():
            raise an1.Berhenti("pemeriksaan AN2 tidak sesuai; jalankan analisis/an2.py")
        garis, titik = hitung(rerata_per_sel(sel_gas, sel_hitung, lat), p)
        if p.gagal():
            raise an1.Berhenti(f"{len(p.gagal())} butir pemeriksaan AN4 tidak sesuai")
    except an1.Berhenti as e:
        for b in p.gagal():
            print(f"TIDAK SESUAI  {b[0]}  harapan={b[2]}  hasil={b[3]}")
        print(f"BERHENTI: {e}. Keluaran tidak ditulis (kode keluar 1).")
        return 1
    D = an1.DIR_KELUAR
    c = an2.csv_angka
    keluaran = [
        an2.tulis_csv(f"{D}/an4_garis.csv",
                      ["sumbu", "kode_metrik", "varian", "satuan", "satuan_x", "titik_awal", "titik_akhir", "y_awal",
                       "y_akhir", "kemiringan", "perubahan_ujung_persen", "simpangan_tengah_persen", "sesi", "basis"],
                      [[s, k, v, an1.SATUAN[k], SATUAN_X[s], t0, t1, c(y0), c(y1), c(mi), c(ub),
                        "|".join(f"{t}:{c(d)}" for t, d in sp), se, bs]
                       for s, k, v, t0, t1, y0, y1, mi, ub, sp, se, bs in garis]),
        an2.tulis_csv(f"{D}/an4_titik.csv",
                      ["sumbu", "kode_metrik", "varian", "titik", "x", "y_terukur", "y_garis", "simpangan_persen",
                       "peran", "sesi", "basis"],
                      [[s, k, v, t, c(x), c(y), c(yg), c(dv), pr, se, bs] for s, k, v, t, x, y, yg, dv, pr, se, bs in titik]),
        an2.tulis_csv(f"{D}/an4_pemeriksaan.csv", ["butir", "uraian", "harapan", "hasil", "status"],
                      [list(b) + ["sesuai" if b[2] == b[3] else "TIDAK SESUAI"] for b in p.butir]),
    ]
    with open(an1.jalur(f"{D}/an4_tabel.md"), "w", encoding="utf-8", newline="\r\n") as fh:
        fh.write(tabel_md(garis, titik) + "\n")
    keluaran.append(f"{D}/an4_tabel.md")
    print(f"Pemeriksaan AN4: {len(p.butir)} butir, semuanya sesuai.")
    print("Keluaran (SHA-256 berkas):")
    for rel in keluaran:
        print(f"  {rel:<36} {hashlib.sha256(an1.jalur(rel).read_bytes()).hexdigest()}")
    print("SELESAI: kode keluar 0.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
