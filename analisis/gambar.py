# -*- coding: utf-8 -*-
r"""Gambar BAB IV (langkah 7.2-g, Tahap 7; K41 tambahan versi 62, keputusan kedua).

Hanya membaca tabel terperiksa di results/analisis/ (commit 4270d9e): an4_titik.csv (titik garis,
rata-rata), an2_latensi.csv (angka box plot, versi total; n dan sesi), an2_pencilan.csv (titik di luar
whisker), dan an2_gas.csv (n dan sesi sel gas). Tidak menghitung angka baru: yang dihitung hanya letak
(koordinat) dan garis bantu sumbu.

Keluaran di results/analisis/gambar/: tujuh SVG dan keterangan.md (draf keterangan gambar).
SVG polos (tanpa <style>, class, <defs>, <use>, clipPath) agar dapat disisipkan ke Word. Setiap tanda
data membawa atribut data-* (kode, varian, sel, peran, nilai) untuk analisis/pemeriksa/periksa_gambar.py.

    py -3.12 analisis\gambar.py
"""
import csv
import hashlib
import io
import math
import sys
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal
from pathlib import Path

sys.dont_write_bytecode = True
SISTEM = Path(__file__).resolve().parents[1]
HASIL = SISTEM / "results" / "analisis"
KELUAR = HASIL / "gambar"
MASUKAN = ("an2_gas.csv", "an2_latensi.csv", "an2_pencilan.csv", "an4_titik.csv")

FONT = "Arial, Helvetica, sans-serif"
HITAM, GRID, SUMBU = "#000000", "#d9d9d9", "#737373"
VARIAN = {"1": ("Varian 1", None, "lingkaran"), "2": ("Varian 2", "8 4", "persegi"), "3": ("Varian 3", "2 3", "segitiga")}
UKURAN = ("10KB", "100KB", "1MB", "5MB", "10MB")
SEL_TITIK = {  # (kode, titik) -> sel di tabel AN2
    "M2": lambda t: f"m2:{t}", "D7": lambda t: f"d7:{t}", "M4": lambda t: f"m4:{t}", "M6": lambda t: f"m4:{t}",
    "D1": lambda t: "d1:r0" if t == "r0" else f"d1:10KB:{t}", "D6": lambda t: f"d1:10KB:{t}"}


class Berhenti(Exception):
    pass


def baca(nama):
    teks = (HASIL / nama).read_text(encoding="utf-8")
    return list(csv.DictReader(io.StringIO(teks, newline="")))


def angka_id(x, d=0):
    s = format(Decimal(str(x)).quantize(Decimal(1).scaleb(-d), rounding=ROUND_HALF_UP), f",.{d}f")
    return s.replace(",", "\x00").replace(".", ",").replace("\x00", ".").replace("-", "−")


def k(x):
    return f"{x:.2f}"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def data_attr(d):
    return "".join(f' data-{a}="{esc(str(b))}"' for a, b in d.items())


def ukuran_teks(u):
    return u.replace("KB", " KB").replace("MB", " MB")


class Svg:
    def __init__(self, lebar, tinggi, nomor):
        self.w, self.h, self.nomor, self.el = lebar, tinggi, nomor, []
        self.el.append(f'<rect x="0" y="0" width="{lebar}" height="{tinggi}" fill="#ffffff"/>')

    def teks(self, x, y, isi, size=15, anchor="start", rot=False, bold=False, data=None):
        """isi boleh memuat *...* untuk huruf miring."""
        bagian = isi.split("*")
        span = "".join(f'<tspan font-style="italic">{esc(b)}</tspan>' if i % 2 else esc(b)
                       for i, b in enumerate(bagian) if b)
        tr = f' transform="rotate(-90 {k(x)} {k(y)})"' if rot else ""
        wt = ' font-weight="bold"' if bold else ""
        self.el.append(f'<text x="{k(x)}" y="{k(y)}" font-family="{FONT}" font-size="{size}" fill="{HITAM}"'
                       f' text-anchor="{anchor}"{wt}{tr}{data_attr(data or {})}>{span}</text>')

    def garis(self, x1, y1, x2, y2, warna=HITAM, tebal=1.0, putus=None, data=None):
        p = f' stroke-dasharray="{putus}"' if putus else ""
        self.el.append(f'<line x1="{k(x1)}" y1="{k(y1)}" x2="{k(x2)}" y2="{k(y2)}" stroke="{warna}"'
                       f' stroke-width="{tebal}"{p}{data_attr(data or {})}/>')

    def tulis(self, path):
        kepala = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w / 50:g}cm" height="{self.h / 50:g}cm"'
                  f' viewBox="0 0 {self.w} {self.h}" data-gambar="{self.nomor}">')
        isi = "\n".join([kepala] + self.el + ["</svg>"]) + "\n"
        with open(path, "w", encoding="utf-8", newline="\r\n") as fh:
            fh.write(isi)
        return isi


def tanda(svg, v, cx, cy, data=None, skala=1.0):
    """Penanda varian: lingkaran hitam (V1), persegi berongga yang lebih besar (V2), segitiga hitam (V3).
    Bila nilai V1 dan V2 berimpit, lingkaran tampak di dalam persegi, sehingga keduanya tetap terlihat."""
    bentuk = VARIAN[v][2]
    d = data_attr(data or {})
    gaya = f'fill="{HITAM}" stroke="#ffffff" stroke-width="1.5"'
    if bentuk == "lingkaran":
        svg.el.append(f'<circle cx="{k(cx)}" cy="{k(cy)}" r="{4.6 * skala:g}" {gaya}{d}/>')
    elif bentuk == "persegi":
        s = 12.0 * skala
        svg.el.append(f'<rect x="{k(cx - s / 2)}" y="{k(cy - s / 2)}" width="{k(s)}" height="{k(s)}" fill="#ffffff"'
                      f' stroke="{HITAM}" stroke-width="1.6"{d}/>')
    else:
        a = 12.0 * skala
        h = a * math.sqrt(3) / 2
        pts = [(cx, cy - 2 * h / 3), (cx - a / 2, cy + h / 3), (cx + a / 2, cy + h / 3)]
        svg.el.append(f'<polygon points="{" ".join(f"{k(x)},{k(y)}" for x, y in pts)}" {gaya}{d}/>')


def sumbu_rapi(vmax, sasaran=5):
    """Langkah garis bantu 1, 2, 2,5, atau 5 kali 10^k; batas atas kelipatan langkah, sisa ruang >= 3%."""
    v = Decimal(str(vmax))
    mentah = v / sasaran
    mag = Decimal(1).scaleb(mentah.adjusted())
    for m in ("1", "2", "2.5", "5", "10"):
        langkah = Decimal(m) * mag
        if langkah >= mentah:
            break
    atas = (v / langkah).to_integral_value(rounding=ROUND_CEILING) * langkah
    if atas < v * Decimal("1.03"):
        atas += langkah
    return [Decimal(format(langkah * i, "f")) for i in range(int(atas / langkah) + 1)]


class Panel:
    def __init__(self, svg, nama, px0, px1, py0, py1, x0, x1, y0, y1, jenis, skala=1):
        self.svg, self.nama, self.px0, self.px1, self.py0, self.py1 = svg, nama, px0, px1, py0, py1
        self.x0, self.x1, self.y0, self.y1, self.skala = x0, x1, y0, y1, skala
        svg.el.append(f'<g data-panel="{nama}" data-jenis="{jenis}" data-x-min="{x0}" data-x-max="{x1}"'
                      f' data-px-min="{k(px0)}" data-px-max="{k(px1)}" data-y-min="{y0}" data-y-max="{y1}"'
                      f' data-py-min="{k(py0)}" data-py-max="{k(py1)}" data-skala="{skala}">')
        self.tutup = "</g>"

    def X(self, v):
        return self.px0 + (float(v) - float(self.x0)) / (float(self.x1) - float(self.x0)) * (self.px1 - self.px0)

    def Y(self, v):
        return self.py0 + (float(v) - float(self.y0)) / (float(self.y1) - float(self.y0)) * (self.py1 - self.py0)

    def sumbu_y(self, ticks, size=15):
        for t in ticks:
            y = self.Y(t)
            if t != 0:
                self.svg.garis(self.px0, y, self.px1, y, GRID, 1.0, data={"peran": "grid", "nilai": t})
            tampil = t / self.skala
            d = max(0, -tampil.normalize().as_tuple().exponent)
            self.svg.teks(self.px0 - 7, y + size * 0.35, angka_id(tampil, d), size, "end",
                          data={"peran": "label-y", "nilai": t})
        self.svg.garis(self.px0, self.py0, self.px1, self.py0, SUMBU, 1.2, data={"peran": "sumbu-x"})
        self.svg.garis(self.px0, self.py0, self.px0, self.py1, SUMBU, 1.2, data={"peran": "sumbu-y"})

    def sumbu_x(self, ticks, size=15):
        for t in ticks:
            x = self.X(t)
            self.svg.garis(x, self.py0, x, self.py0 + 5, SUMBU, 1.2, data={"peran": "tick-x", "nilai": t})
            self.svg.teks(x, self.py0 + 22, angka_id(t), size, "middle", data={"peran": "label-x", "nilai": t})

    def selesai(self):
        self.svg.el.append(self.tutup)


def legenda_varian(svg, y, daftar, cx=400, size=15):
    lebar_item = [62 + len(VARIAN[v][0]) * size * 0.55 for v in daftar]
    x = cx - (sum(lebar_item) + 26 * (len(daftar) - 1)) / 2
    for v, w in zip(daftar, lebar_item):
        nama, putus, _ = VARIAN[v]
        svg.garis(x, y, x + 46, y, HITAM, 2.0, putus, data={"peran": "legenda", "varian": v})
        tanda(svg, v, x + 23, y, {"peran": "legenda", "varian": v})
        svg.teks(x + 54, y + size * 0.35, nama, size)
        x += w + 26


# ------------------------------------------------------------------ gambar garis (1-5)
def titik_garis(titik, kode, sumbu, v):
    rows = [r for r in titik if (r["sumbu"], r["kode_metrik"], r["varian"], r["basis"]) == (sumbu, kode, v, "rerata")
            and r["peran"] in ("ujung", "tengah")]
    return sorted(rows, key=lambda r: float(r["x"]))


def panel_garis(svg, nama, region, top, bottom, kode, sumbu, varian, titik, xticks, xlabel, ylabel, skala, judul=None):
    rx0, rx1 = region
    px0, px1 = rx0 + 95, rx1 - 22
    semua = [float(r["y_terukur"]) for v in varian for r in titik_garis(titik, kode, sumbu, v)]
    yt = sumbu_rapi(max(semua))
    p = Panel(svg, nama, px0, px1, bottom, top, xticks[0], xticks[-1], yt[0], yt[-1], "garis", skala)
    p.sumbu_y(yt)
    p.sumbu_x(xticks)
    svg.teks((px0 + px1) / 2, bottom + 50, xlabel, 16, "middle")
    svg.teks(rx0 + 24, (top + bottom) / 2, ylabel, 16, "middle", rot=True)
    if judul:
        svg.teks(px0, top - 14, judul, 16, "start", bold=True)
    for v in varian:
        rows = titik_garis(titik, kode, sumbu, v)
        pts = " ".join(f"{k(p.X(r['x']))},{k(p.Y(r['y_terukur']))}" for r in rows)
        putus = VARIAN[v][1]
        dash = f' stroke-dasharray="{putus}"' if putus else ""
        svg.el.append(f'<polyline points="{pts}" fill="none" stroke="{HITAM}" stroke-width="2"{dash}'
                      f' stroke-linejoin="round"{data_attr({"peran": "garis", "kode": kode, "varian": v})}/>')
    for v in sorted(varian, reverse=True):  # V1 (lingkaran, paling kecil) digambar terakhir agar tetap tampak
        for r in titik_garis(titik, kode, sumbu, v):
            tanda(svg, v, p.X(r["x"]), p.Y(r["y_terukur"]),
                  {"peran": "rerata", "kode": kode, "varian": v, "sel": SEL_TITIK[kode](r["titik"]),
                   "x": r["x"], "nilai": r["y_terukur"]})
    p.selesai()
    return p


def gambar_garis(nomor, berkas, isi, titik):
    tinggi = 450
    svg = Svg(800, tinggi, nomor)
    n = len(isi)
    top, bottom = (40 if n > 1 else 25), 340
    for i, (nama, kode, sumbu, varian, xticks, xlabel, ylabel, skala, judul) in enumerate(isi):
        region = (i * 800 / n, (i + 1) * 800 / n)
        panel_garis(svg, nama, region, top, bottom, kode, sumbu, varian, titik, xticks, xlabel, ylabel, skala, judul)
    legenda_varian(svg, bottom + 88, ["1", "2", "3"])
    return svg.tulis(KELUAR / berkas)


# ------------------------------------------------------------------ box plot (6-7)
def panel_kotak(svg, nama, x0, x1, top, bottom, kode, sel, judul, lat, pencilan):
    px0, px1 = x0 + 52, x1 - 8
    st = {v: lat[(v, kode, sel)] for v in "123"}
    yt = sumbu_rapi(max(float(st[v]["maks"]) for v in "123"), 4)
    p = Panel(svg, nama, px0, px1, bottom, top, 0, 3, yt[0], yt[-1], "kotak")
    p.sumbu_y(yt, 13)
    svg.teks((px0 + px1) / 2, top - 10, judul, 14, "middle")
    lebar = (px1 - px0) / 3
    for i, v in enumerate("123"):
        s = st[v]
        cx = px0 + (i + 0.5) * lebar
        bw = min(lebar * 0.52, 26)
        dat = {"kode": kode, "varian": v, "sel": sel}
        yq1, yq3 = p.Y(s["q1"]), p.Y(s["q3"])
        svg.garis(cx, p.Y(s["whisker_bawah"]), cx, yq1, HITAM, 1.0, data=dict(dat, peran="whisker-bawah", nilai=s["whisker_bawah"]))
        svg.garis(cx, yq3, cx, p.Y(s["whisker_atas"]), HITAM, 1.0, data=dict(dat, peran="whisker-atas", nilai=s["whisker_atas"]))
        for peran, nilai in (("ujung-bawah", s["whisker_bawah"]), ("ujung-atas", s["whisker_atas"])):
            svg.garis(cx - bw / 4, p.Y(nilai), cx + bw / 4, p.Y(nilai), HITAM, 1.0, data=dict(dat, peran=peran, nilai=nilai))
        svg.el.append(f'<rect x="{k(cx - bw / 2)}" y="{k(yq3)}" width="{k(bw)}" height="{k(yq1 - yq3)}" fill="#ffffff"'
                      f' stroke="{HITAM}" stroke-width="1.2"{data_attr(dict(dat, peran="kotak", q1=s["q1"], q3=s["q3"]))}/>')
        svg.garis(cx - bw / 2, p.Y(s["median"]), cx + bw / 2, p.Y(s["median"]), HITAM, 2.4,
                  data=dict(dat, peran="median", nilai=s["median"]))
        for r in pencilan.get((v, kode, sel), []):
            svg.el.append(f'<circle cx="{k(cx)}" cy="{k(p.Y(r["nilai"]))}" r="2.6" fill="none" stroke="{HITAM}"'
                          f' stroke-width="1"{data_attr(dict(dat, peran="pencilan", nomor=r["nomor_pengulangan"], nilai=r["nilai"]))}/>')
        tanda(svg, v, cx, p.Y(s["rerata"]), dict(dat, peran="rerata", nilai=s["rerata"]), 0.75)
        svg.teks(cx, bottom + 18, f"V{v}", 13, "middle", data={"peran": "label-x", "varian": v})
    p.selesai()


def legenda_kotak(svg, y):
    x = 40
    svg.garis(x + 10, y - 13, x + 10, y - 7, HITAM, 1.0)
    svg.garis(x + 10, y + 7, x + 10, y + 13, HITAM, 1.0)
    svg.garis(x + 5, y - 13, x + 15, y - 13, HITAM, 1.0)
    svg.garis(x + 5, y + 13, x + 15, y + 13, HITAM, 1.0)
    svg.el.append(f'<rect x="{x}" y="{y - 7}" width="20" height="14" fill="#ffffff" stroke="{HITAM}" stroke-width="1.2"/>')
    svg.garis(x, y + 1, x + 20, y + 1, HITAM, 2.4)
    svg.teks(x + 30, y + 5, "Kotak: Q1–Q3 (*inclusive*); garis tebal: median; "
                            "*whisker*: data terjauh dalam 1,5 × IQR", 14)
    y2 = y + 30
    xx = x + 10
    for v in "123":
        tanda(svg, v, xx, y2, {"peran": "legenda", "varian": v}, 0.75)
        svg.teks(xx + 11, y2 + 5, f"rata-rata {VARIAN[v][0]}", 14)
        xx += 150
    svg.el.append(f'<circle cx="{k(xx)}" cy="{k(y2)}" r="2.6" fill="none" stroke="{HITAM}" stroke-width="1"/>')
    svg.teks(xx + 10, y2 + 5, "titik di luar *whisker* (tidak dibuang)", 14)


def gambar_kotak(nomor, berkas, baris, lat, pencilan):
    tinggi_baris, atas_legenda = 262, 30
    tinggi = 20 + tinggi_baris * len(baris) + 80
    svg = Svg(800, tinggi, nomor)
    for j, (nama_baris, judul, ylabel, kode, sel_daftar) in enumerate(baris):
        y0 = 20 + j * tinggi_baris
        svg.teks(30, y0 + 14, judul, 15, "start", bold=True)
        top, bottom = y0 + 58, y0 + 58 + 165
        svg.teks(14, (top + bottom) / 2, ylabel, 15, "middle", rot=True)
        lebar = (800 - 30) / len(sel_daftar)
        for i, (sel, judul_panel) in enumerate(sel_daftar):
            panel_kotak(svg, f"{nama_baris}{i + 1}", 30 + i * lebar, 30 + (i + 1) * lebar, top, bottom, kode, sel,
                        judul_panel, lat, pencilan)
    legenda_kotak(svg, 20 + tinggi_baris * len(baris) + atas_legenda)
    return svg.tulis(KELUAR / berkas)


# ------------------------------------------------------------------ keterangan
def keterangan(gas, lat, sidik):
    def n_sel(kode, sel, v="1"):
        return (gas.get((v, kode, sel)) or lat[(v, kode, sel)])["n"]

    def sesi(kode, sel, v="1"):
        return (gas.get((v, kode, sel)) or lat[(v, kode, sel)])["sesi"].replace("|", ", ")

    m2v3 = sorted({angka_id(gas[("3", "M2", f"m2:n{n}")]["rerata"]) for n in (1, 10, 50, 100)})
    d7_429 = [(v, s) for (v, kd, s), r in lat.items() if kd == "D7" and int(r["baris_429"]) > 0]
    tanpa429 = {(v, s): r for (v, kd, s, versi), r in LAT_VERSI.items() if kd == "D7" and versi == "total_tanpa_429"}
    catat429 = "; ".join(f"sel Varian {v} *n* = {s.split(':n')[1]} memuat {lat[(v, 'D7', s)]['baris_429']} baris ber-429 "
                         f"(rata-rata tanpa baris itu {angka_id(tanpa429[(v, s)]['rerata'], 1)} ms, tabel AN2)"
                         for v, s in d7_429)
    kotak = ("Kotak: Q1–Q3 (metode *inclusive*); garis tebal di dalam kotak: median; penanda: rata-rata "
             "(bentuk sama dengan grafik garis); *whisker*: data terjauh dalam 1,5 × IQR dari tepi kotak; "
             "lingkaran kecil: titik di luar *whisker*, tetap ditampilkan dan tidak dibuang. Setiap panel memakai "
             "skala sumbu tegak sendiri, mulai dari nol.")
    garis = "Titik: rata-rata per sel (angka utama), dihubungkan garis lurus; sumbu linear; tanpa batang galat."
    quiet = "Latensi diukur dengan laptop dalam Legion Quiet Mode."
    gambar = [
        ("1", "gambar1_m2_n.svg", "Gas pemberian izin (M2) terhadap jumlah berkas pasien *n*",
         f"{garis} Sumber: Sepolia; *n* = 1, 10, dan 50 dari sesi {sesi('M2', 'm2:n1')}, *n* = 100 dari sesi "
         f"{sesi('M2', 'm2:n100')}; "
         f"{n_sel('M2', 'm2:n1')} ulangan per sel. M2 Varian 3 tetap {' sampai '.join(m2v3)} gas pada semua *n*, sehingga "
         "garisnya berimpit dengan sumbu mendatar pada skala ini. Garis Varian 1 dan 2 hampir berimpit (tabel AN3)."),
        ("2", "gambar2_d1_r.svg", "Gas pendaftaran (D1) terhadap jumlah penerima aktif *r*",
         f"{garis} Sumber: Sepolia sesi {sesi('D1', 'd1:r0')}. Titik *r* = 0 adalah gabungan lima ukuran berkas "
         f"({n_sel('D1', 'd1:r0')} ulangan; syarat T2 terpenuhi); *r* = 1, 5, 10 adalah sel 10 KB "
         f"({n_sel('D1', 'd1:10KB:r1')} ulangan per sel). Garis Varian 1 dan 2 hampir berimpit (tabel AN3)."),
        ("3", "gambar3_d7_n.svg", "Latensi sisi klien saat pemberian izin (D7) terhadap jumlah berkas pasien *n*",
         f"{garis} Sumber: Sepolia sesi {sesi('D7', 'd7:n1')}, {n_sel('D7', 'd7:n1')} ulangan per sel. {quiet} "
         f"Angka mutlak D7 hanya dibandingkan di dalam sesi 8. Pelengkap: {catat429}."),
        ("4", "gambar4_d6_r.svg", "Latensi sisi klien saat pendaftaran (D6) terhadap jumlah penerima aktif *r*",
         f"{garis} Sumber: Sepolia sesi {sesi('D6', 'd1:10KB:r0')}, sel 10 KB, {n_sel('D6', 'd1:10KB:r0')} ulangan per sel. "
         f"{quiet}"),
        ("5", "gambar5_m4_m6_ukuran.svg", "(a) Latensi menyeluruh (M4) dan (b) durasi transformasi oleh *proxy* (M6) "
         "terhadap ukuran berkas",
         f"{garis} Sumber: Sepolia sesi {sesi('M4', 'm4:10KB')}, {n_sel('M4', 'm4:10KB')} ulangan per sel; titik 10 KB, "
         "100 KB, 1 MB, 5 MB, dan 10 MB (MB = 2^20 bita). Pada sumbu linear, titik 10 KB dan 100 KB berdekatan. M6 hanya "
         f"ada pada Varian 3. {quiet}"),
        ("6", "gambar6_d6_boxplot.svg", "Sebaran latensi sisi klien saat pendaftaran (D6) per sel",
         f"{kotak} Sumber: Sepolia sesi {sesi('D6', 'd1:10KB:r0')}, {n_sel('D6', 'd1:10KB:r0')} ulangan per sel. {quiet}"),
        ("7", "gambar7_m4_d7_boxplot.svg", "Sebaran (a) latensi menyeluruh (M4) per ukuran berkas dan (b) latensi sisi "
         "klien saat pemberian izin (D7) per *n*",
         f"{kotak} Sumber: Sepolia; (a) M4 sesi {sesi('M4', 'm4:10KB')}, (b) D7 sesi {sesi('D7', 'd7:n1')}; "
         f"{n_sel('M4', 'm4:10KB')} ulangan per sel. {quiet} Pelengkap D7: {catat429}."),
    ]
    L = ["# Draf keterangan gambar BAB IV (langkah 7.2-g)", "",
         "Dibuat `analisis/gambar.py` (K41 tambahan versi 62, keputusan kedua) hanya dari tabel terperiksa di "
         "`results/analisis/`; diperiksa `analisis/pemeriksa/periksa_gambar.py`. Nomor gambar di naskah ditentukan "
         "saat penulisan BAB IV. Penanda dan jenis garis sama di semua gambar: Varian 1 lingkaran dan garis utuh, "
         "Varian 2 persegi dan garis putus-putus, Varian 3 segitiga dan garis titik-titik. Angka di keterangan diambil "
         "dari tabel yang sama.", "", "| Tabel masukan | SHA-256 |", "|---|---|"]
    L += [f"| `{n}` | `{s}` |" for n, s in sidik]
    for no, berkas, judul, teks in gambar:
        L += ["", f"## Gambar {no}. {judul}", "", f"Berkas: `results/analisis/gambar/{berkas}`", "", teks]
    isi = "\n".join(L) + "\n"
    with open(KELUAR / "keterangan.md", "w", encoding="utf-8", newline="\r\n") as fh:
        fh.write(isi)
    return isi


LAT_VERSI = {}


def main():
    print("Gambar BAB IV (7.2-g, K41 tambahan versi 62): SVG dari tabel terperiksa")
    try:
        for n in MASUKAN:
            if not (HASIL / n).is_file():
                raise Berhenti(f"tabel {n} tidak ada; jalankan analisis/an2.py dan an4.py lebih dahulu")
        sidik = [(n, hashlib.sha256((HASIL / n).read_bytes()).hexdigest()) for n in MASUKAN]
        gas = {(r["varian"], r["kode_metrik"], r["sel"]): r for r in baca("an2_gas.csv")}
        for r in baca("an2_latensi.csv"):
            LAT_VERSI[(r["varian"], r["kode_metrik"], r["sel"], r["versi"])] = r
        lat = {(v, kd, s): r for (v, kd, s, versi), r in LAT_VERSI.items() if versi == "total"}
        pencilan = {}
        for r in baca("an2_pencilan.csv"):
            pencilan.setdefault((r["varian"], r["kode_metrik"], r["sel"]), []).append(r)
        titik = baca("an4_titik.csv")
    except (Berhenti, OSError, KeyError) as e:
        print(f"BERHENTI: {e}")
        return 1
    KELUAR.mkdir(exist_ok=True)
    xn, xr, xmb = [0, 20, 40, 60, 80, 100], [0, 2, 4, 6, 8, 10], [0, 2, 4, 6, 8, 10]
    ln, lr, lmb = "Jumlah berkas pasien, *n*", "Jumlah penerima aktif, *r*", "Ukuran berkas (MB)"
    juta = Decimal(1000000)
    keluaran = [
        ("gambar1_m2_n.svg", gambar_garis(1, "gambar1_m2_n.svg", [
            ("1", "M2", "n", "123", xn, ln, "Gas pemberian izin, M2 (juta gas)", juta, None)], titik)),
        ("gambar2_d1_r.svg", gambar_garis(2, "gambar2_d1_r.svg", [
            ("1", "D1", "r", "123", xr, lr, "Gas pendaftaran, D1 (juta gas)", juta, None)], titik)),
        ("gambar3_d7_n.svg", gambar_garis(3, "gambar3_d7_n.svg", [
            ("1", "D7", "n", "123", xn, ln, "Latensi pemberian izin, D7 (ms)", 1, None)], titik)),
        ("gambar4_d6_r.svg", gambar_garis(4, "gambar4_d6_r.svg", [
            ("1", "D6", "r", "123", xr, lr, "Latensi pendaftaran, D6 (ms)", 1, None)], titik)),
        ("gambar5_m4_m6_ukuran.svg", gambar_garis(5, "gambar5_m4_m6_ukuran.svg", [
            ("a", "M4", "ukuran", "123", xmb, lmb, "Latensi menyeluruh, M4 (ms)", 1, "(a) M4"),
            ("b", "M6", "ukuran", "3", xmb, lmb, "Transformasi oleh *proxy*, M6 (ms)", 1, "(b) M6, Varian 3")], titik)),
        ("gambar6_d6_boxplot.svg", gambar_kotak(6, "gambar6_d6_boxplot.svg", [
            ("a", "(a) Sel 10 KB menurut *r*, sesi 4", "Latensi D6 (ms)", "D6",
             [(f"d1:10KB:r{r}", f"10 KB, *r* = {r}") for r in (0, 1, 5, 10)]),
            ("b", "(b) *r* = 0 menurut ukuran berkas, sesi 4", "Latensi D6 (ms)", "D6",
             [(f"d1:{u}:r0", f"{ukuran_teks(u)}, *r* = 0") for u in UKURAN[1:]])], lat, pencilan)),
        ("gambar7_m4_d7_boxplot.svg", gambar_kotak(7, "gambar7_m4_d7_boxplot.svg", [
            ("a", "(a) M4 menurut ukuran berkas, sesi 4", "Latensi M4 (ms)", "M4",
             [(f"m4:{u}", ukuran_teks(u)) for u in UKURAN]),
            ("b", "(b) D7 menurut *n*, sesi 8", "Latensi D7 (ms)", "D7",
             [(f"d7:n{n}", f"*n* = {n}") for n in (1, 10, 50, 100)])], lat, pencilan)),
    ]
    teks = keterangan(gas, lat, sidik)
    print("Masukan (SHA-256 tabel terperiksa):")
    for n, s in sidik:
        print(f"  results/analisis/{n:<20} {s}")
    print("Keluaran (SHA-256 berkas):")
    for berkas, isi in keluaran + [("keterangan.md", teks)]:
        print(f"  results/analisis/gambar/{berkas:<26} {hashlib.sha256((KELUAR / berkas).read_bytes()).hexdigest()}")
    print("SELESAI: kode keluar 0.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
