# -*- coding: utf-8 -*-
r"""Pemeriksa gambar BAB IV (langkah 7.2-g, Tahap 7; K41 tambahan versi 62).

Ditulis terpisah dari analisis/gambar.py dan tidak mengimpornya. Membaca SVG dengan xml.etree dan
tabel terperiksa dengan csv, lalu mencocokkan:
1. sidik keempat tabel masukan sama dengan commit 4270d9e (tabel yang diperiksa di 7.2-f);
2. isi setiap gambar: tanda data yang seharusnya ada (kode, varian, sel), nilainya sama dengan tabel,
   dan letaknya (koordinat) sama dengan pemetaan sumbu panelnya; garis menghubungkan titik yang sama;
   box plot: kotak Q1-Q3, median, whisker, rata-rata, dan setiap titik di luar whisker;
3. gaya: penanda dan jenis garis per varian sama di semua gambar; garis bantu dan label sumbu sesuai
   nilainya, desimal koma; tanpa unsur SVG yang berisiko di Word;
4. keterangan.md: sidik tabel, unsur wajib K41 tambahan versi 62, dan angka yang dikutip.
Hanya membaca. Pustaka bawaan; Python 3.10 sampai 3.13.

    python3 analisis/pemeriksa/periksa_gambar.py       (VM atau sandbox)
    py -3.12 analisis\pemeriksa\periksa_gambar.py      (laptop)
"""
import csv
import hashlib
import io
import re
import sys
import xml.etree.ElementTree as ET
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

SISTEM = Path(__file__).resolve().parents[2]
HASIL = SISTEM / "results" / "analisis"
GAMBAR = HASIL / "gambar"
NS = "{http://www.w3.org/2000/svg}"
SIDIK_4270D9E = {
    "an2_gas.csv": "6b6653b38ce879f977e3f59cf114aa883714bb24391b9e6671142002706cc03a",
    "an2_latensi.csv": "cb672a08fb9a1d5174b19334d40aa6cc6d22bd737956cc8767ab9fbca094bdc3",
    "an2_pencilan.csv": "6fa9dcd0f6f61a41b132ca2dbbda1404af7e2a628a82ab826bb6d1d9fec421d5",
    "an4_titik.csv": "aa6fb4e8709523d1077e366b238fa2b8e9896e5a0f215b8065c1b809f15c014b"}
UK = ("10KB", "100KB", "1MB", "5MB", "10MB")
BYTE = {"10KB": 10240, "100KB": 102400, "1MB": 1048576, "5MB": 5242880, "10MB": 10485760}
N, R = ("n1", "n10", "n50", "n100"), ("r0", "r1", "r5", "r10")
# isi yang seharusnya, ditulis ulang dari K41 tambahan versi 62 dan rincian 7.2-g yang disetujui 18.25
GARIS = {  # berkas: [(panel, kode, varian, [(sel, x)]), ...]
    "gambar1_m2_n.svg": [("1", "M2", "123", [(f"m2:{t}", int(t[1:])) for t in N])],
    "gambar2_d1_r.svg": [("1", "D1", "123", [("d1:r0", 0)] + [(f"d1:10KB:{t}", int(t[1:])) for t in R[1:]])],
    "gambar3_d7_n.svg": [("1", "D7", "123", [(f"d7:{t}", int(t[1:])) for t in N])],
    "gambar4_d6_r.svg": [("1", "D6", "123", [(f"d1:10KB:{t}", int(t[1:])) for t in R])],
    "gambar5_m4_m6_ukuran.svg": [("a", "M4", "123", [(f"m4:{u}", BYTE[u] / 2 ** 20) for u in UK]),
                                 ("b", "M6", "3", [(f"m4:{u}", BYTE[u] / 2 ** 20) for u in UK])]}
KOTAK = {  # berkas: [(panel, kode, sel), ...]
    "gambar6_d6_boxplot.svg": [(f"a{i + 1}", "D6", f"d1:10KB:{t}") for i, t in enumerate(R)]
    + [(f"b{i + 1}", "D6", f"d1:{u}:r0") for i, u in enumerate(UK[1:])],
    "gambar7_m4_d7_boxplot.svg": [(f"a{i + 1}", "M4", f"m4:{u}") for i, u in enumerate(UK)]
    + [(f"b{i + 1}", "D7", f"d7:{t}") for i, t in enumerate(N)]}
BENTUK = {"1": "circle", "2": "rect", "3": "polygon"}
PUTUS = {"1": None, "2": "8 4", "3": "2 3"}
TERLARANG = ("style", "defs", "use", "marker", "clipPath", "mask", "pattern", "linearGradient", "radialGradient",
             "image", "foreignObject", "script", "filter", "symbol")
temuan = []


def cocok(nama, ok, ket=""):
    temuan.append((nama, bool(ok), ket))


def dekat(a, b, tol=0.02):
    return abs(float(a) - float(b)) <= tol


def tabel(nama):
    return list(csv.DictReader(io.StringIO((HASIL / nama).read_text(encoding="utf-8"), newline="")))


def id_angka(x, d):
    s = format(Decimal(str(x)).quantize(Decimal(1).scaleb(-d), rounding=ROUND_HALF_UP), f",.{d}f")
    return s.replace(",", "_").replace(".", ",").replace("_", ".").replace("-", "−")


def pusat(el):
    tag = el.tag.replace(NS, "")
    if tag == "circle":
        return float(el.get("cx")), float(el.get("cy"))
    if tag == "rect":
        return float(el.get("x")) + float(el.get("width")) / 2, float(el.get("y")) + float(el.get("height")) / 2
    pts = [tuple(map(float, p.split(","))) for p in el.get("points").split()]
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)


class Peta:
    def __init__(self, g):
        f = {a: float(g.get(f"data-{a}")) for a in ("x-min", "x-max", "px-min", "px-max", "y-min", "y-max", "py-min", "py-max")}
        self.f, self.skala, self.jenis = f, Decimal(g.get("data-skala")), g.get("data-jenis")

    def X(self, v):
        f = self.f
        return f["px-min"] + (float(v) - f["x-min"]) / (f["x-max"] - f["x-min"]) * (f["px-max"] - f["px-min"])

    def Y(self, v):
        f = self.f
        return f["py-min"] + (float(v) - f["y-min"]) / (f["y-max"] - f["y-min"]) * (f["py-max"] - f["py-min"])


def panel_svg(root):
    return {g.get("data-panel"): g for g in root.iter(f"{NS}g") if g.get("data-panel")}


def periksa_sumbu(nama, g, peta, salah):
    """Garis bantu dan label sumbu tegak: letak sesuai nilai, langkah sama, mulai nol, desimal koma."""
    label = [t for t in g.iter(f"{NS}text") if t.get("data-peran") == "label-y"]
    nilai = sorted(Decimal(t.get("data-nilai")) for t in label)
    if not nilai or nilai[0] != 0 or float(nilai[-1]) != peta.f["y-max"] or peta.f["y-min"] != 0:
        salah.append(f"{nama}: rentang sumbu")
        return
    beda = {nilai[i + 1] - nilai[i] for i in range(len(nilai) - 1)}
    if len(beda) != 1:
        salah.append(f"{nama}: langkah tidak sama")
    for t in label:
        v = Decimal(t.get("data-nilai"))
        tampil = v / peta.skala
        d = max(0, -tampil.normalize().as_tuple().exponent)
        if "".join(t.itertext()) != id_angka(tampil, d) or not dekat(float(t.get("y")) - 0.35 * float(t.get("font-size")), peta.Y(v)):
            salah.append(f"{nama}: label {v}")
    for ln in g.iter(f"{NS}line"):
        if ln.get("data-peran") == "grid" and not (dekat(ln.get("y1"), peta.Y(ln.get("data-nilai"))) and ln.get("y1") == ln.get("y2")):
            salah.append(f"{nama}: grid {ln.get('data-nilai')}")
    if sum(1 for ln in g.iter(f"{NS}line") if ln.get("data-peran") == "grid") != len(nilai) - 1:
        salah.append(f"{nama}: jumlah grid")


def periksa_garis(berkas, root, nilai_tabel, titik4, gaya, salah):
    panel = panel_svg(root)
    for nama, kode, varian, sel_x in GARIS[berkas]:
        g = panel.get(nama)
        if g is None:
            salah.append(f"{berkas} panel {nama} tidak ada")
            continue
        peta = Peta(g)
        periksa_sumbu(f"{berkas}:{nama}", g, peta, salah)
        tanda = [e for e in g if e.get("data-peran") == "rerata"]
        harap = {(kode, v, s) for v in varian for s, _ in sel_x}
        dapat = [(e.get("data-kode"), e.get("data-varian"), e.get("data-sel")) for e in tanda]
        if sorted(dapat) != sorted(harap):
            salah.append(f"{berkas}:{nama} himpunan titik {len(dapat)} lawan {len(harap)}")
        x_sel = dict(sel_x)
        maks = 0.0
        for e in tanda:
            kd, v, s = e.get("data-kode"), e.get("data-varian"), e.get("data-sel")
            if (kd, v, s) not in harap:
                continue
            nilai = nilai_tabel[(v, kd, s)]
            maks = max(maks, float(nilai))
            t4 = titik4.get((kd, v, s))
            cx, cy = pusat(e)
            if not (dekat(e.get("data-nilai"), nilai, 1e-9) and t4 is not None and dekat(t4[1], nilai, 1e-9)
                    and dekat(e.get("data-x"), x_sel[s], 1e-6) and dekat(t4[0], x_sel[s], 1e-6)
                    and dekat(cx, peta.X(x_sel[s])) and dekat(cy, peta.Y(nilai))):
                salah.append(f"{berkas}:{nama} titik {kd} V{v} {s}")
            gaya.setdefault(("tanda", v, "garis"), set()).add((e.tag.replace(NS, ""), e.get("r"), e.get("width"), e.get("fill")))
        if maks > peta.f["y-max"]:
            salah.append(f"{berkas}:{nama} titik di luar sumbu")
        for v in varian:
            pl = [e for e in g if e.tag == f"{NS}polyline" and e.get("data-varian") == v and e.get("data-kode") == kode]
            if len(pl) != 1:
                salah.append(f"{berkas}:{nama} garis V{v}: {len(pl)}")
                continue
            pts = [tuple(map(float, p.split(","))) for p in pl[0].get("points").split()]
            harap_pts = sorted((peta.X(x), peta.Y(nilai_tabel[(v, kode, s)])) for s, x in sel_x)
            if len(pts) != len(harap_pts) or not all(dekat(a[0], b[0]) and dekat(a[1], b[1]) for a, b in zip(pts, harap_pts)):
                salah.append(f"{berkas}:{nama} titik garis V{v}")
            gaya.setdefault(("putus", v), set()).add(pl[0].get("stroke-dasharray"))


def periksa_kotak(berkas, root, lat, pencilan, gaya, salah):
    panel = panel_svg(root)
    for nama, kode, sel in KOTAK[berkas]:
        g = panel.get(nama)
        if g is None:
            salah.append(f"{berkas} panel {nama} tidak ada")
            continue
        peta = Peta(g)
        periksa_sumbu(f"{berkas}:{nama}", g, peta, salah)
        if peta.f["x-min"] != 0 or peta.f["x-max"] != 3:
            salah.append(f"{berkas}:{nama} sumbu x")
        for i, v in enumerate("123"):
            s = lat[(v, kode, sel)]
            el = [e for e in g if e.get("data-varian") == v and e.get("data-sel") == sel and e.get("data-kode") == kode]
            per = {}
            for e in el:
                per.setdefault(e.get("data-peran"), []).append(e)
            cx = peta.X(i + 0.5)
            ok = set(per) <= {"kotak", "median", "whisker-bawah", "whisker-atas", "ujung-bawah", "ujung-atas", "rerata", "pencilan"}
            for p in ("kotak", "median", "whisker-bawah", "whisker-atas", "ujung-bawah", "ujung-atas", "rerata"):
                ok = ok and len(per.get(p, [])) == 1
            if not ok:
                salah.append(f"{berkas}:{nama} unsur V{v}: {sorted((p, len(x)) for p, x in per.items())}")
                continue
            kt = per["kotak"][0]
            ok = (dekat(kt.get("data-q1"), s["q1"], 1e-9) and dekat(kt.get("data-q3"), s["q3"], 1e-9)
                  and dekat(kt.get("y"), peta.Y(s["q3"])) and dekat(float(kt.get("y")) + float(kt.get("height")), peta.Y(s["q1"]))
                  and dekat(float(kt.get("x")) + float(kt.get("width")) / 2, cx))
            md = per["median"][0]
            ok = ok and dekat(md.get("data-nilai"), s["median"], 1e-9) and dekat(md.get("y1"), peta.Y(s["median"])) \
                and md.get("y1") == md.get("y2") and dekat((float(md.get("x1")) + float(md.get("x2"))) / 2, cx)
            for p, ujung, pangkal in (("whisker-bawah", "whisker_bawah", "q1"), ("whisker-atas", "whisker_atas", "q3")):
                w = per[p][0]
                ys = sorted([float(w.get("y1")), float(w.get("y2"))])
                hs = sorted([peta.Y(s[ujung]), peta.Y(s[pangkal])])
                ok = ok and dekat(w.get("data-nilai"), s[ujung], 1e-9) and dekat(ys[0], hs[0]) and dekat(ys[1], hs[1]) \
                    and dekat(w.get("x1"), cx) and dekat(w.get("x2"), cx)
            for p, ujung in (("ujung-bawah", "whisker_bawah"), ("ujung-atas", "whisker_atas")):
                u = per[p][0]
                ok = ok and dekat(u.get("y1"), peta.Y(s[ujung])) and u.get("y1") == u.get("y2")
            rt = per["rerata"][0]
            rx, ry = pusat(rt)
            ok = ok and dekat(rt.get("data-nilai"), s["rerata"], 1e-9) and dekat(rx, cx) and dekat(ry, peta.Y(s["rerata"]))
            gaya.setdefault(("tanda", v, "kotak"), set()).add((rt.tag.replace(NS, ""), rt.get("r"), rt.get("width"), rt.get("fill")))
            luar = sorted((int(e.get("data-nomor")), float(e.get("data-nilai"))) for e in per.get("pencilan", []))
            harap = sorted((int(r["nomor_pengulangan"]), float(r["nilai"])) for r in pencilan.get((v, kode, sel), []))
            ok = ok and luar == harap and len(harap) == int(s["n_pencilan"])
            for e in per.get("pencilan", []):
                ok = ok and dekat(e.get("cx"), cx) and dekat(e.get("cy"), peta.Y(e.get("data-nilai")))
            ok = ok and float(s["maks"]) <= peta.f["y-max"]
            if not ok:
                salah.append(f"{berkas}:{nama} {kode} {sel} V{v}")


def periksa_unsur(berkas, root, salah):
    """Unsur yang berisiko tidak tampil di Word, teks tanpa huruf, dan format angka."""
    for e in root.iter():
        tag = e.tag.replace(NS, "")
        if tag in TERLARANG or e.get("class") is not None or e.get("style") is not None or e.get("dominant-baseline"):
            salah.append(f"{berkas}: unsur {tag}")
        if tag == "text" and not (e.get("font-family") and e.get("font-size")):
            salah.append(f"{berkas}: teks tanpa font")
    teks = " ".join("".join(t.itertext()) for t in root.iter(f"{NS}text"))
    if re.search(r"\d\.\d(?!\d\d)", teks) or re.search(r"(?<![\w])-\d", teks):
        salah.append(f"{berkas}: format angka")
    if root.get("width") != "16cm":
        salah.append(f"{berkas}: lebar")


def periksa_keterangan(gas, lat_versi, lat):
    teks = (GAMBAR / "keterangan.md").read_text(encoding="utf-8")
    bagian = {m.group(1): m.group(2) for m in re.finditer(r"## Gambar (\d)\. (.*?)(?=\n## Gambar |\Z)", teks, re.S)}
    salah = []
    if sorted(bagian) != [str(i) for i in range(1, 8)]:
        salah.append(f"gambar di keterangan: {sorted(bagian)}")
    for nama, s in SIDIK_4270D9E.items():
        if f"| `{nama}` | `{s}` |" not in teks:
            salah.append(f"sidik {nama}")
    wajib = {"*": ("Sepolia", "ulangan per sel"),
             "12345": ("sumbu linear", "tanpa batang galat", "rata-rata"),
             "34567": ("Legion Quiet Mode",), "37": ("sesi 8",),
             "67": ("Q1–Q3", "*inclusive*", "1,5 × IQR", "median", "rata-rata", "tidak dibuang"),
             "1": ("berimpit dengan sumbu",)}
    for no, isi in bagian.items():
        for kunci, frasa in wajib.items():
            if kunci == "*" or no in kunci:
                salah += [f"Gambar {no}: '{f}'" for f in frasa if f not in isi]
        if f"`results/analisis/gambar/gambar{no}_" not in isi:
            salah.append(f"Gambar {no}: berkas")
    m2v3 = {id_angka(gas[("3", "M2", f"m2:n{n}")]["rerata"], 0) for n in (1, 10, 50, 100)}
    if len(m2v3) != 1 or f"tetap {m2v3.pop()} gas" not in bagian.get("1", ""):
        salah.append("Gambar 1: angka M2 Varian 3")
    for (v, kd, s), r in lat.items():
        if kd == "D7" and int(r["baris_429"]) > 0:
            angka = id_angka(lat_versi[(v, kd, s, "total_tanpa_429")]["rerata"], 1)
            for no in "37":
                if f"rata-rata tanpa baris itu {angka} ms" not in bagian.get(no, ""):
                    salah.append(f"Gambar {no}: pelengkap 429")
    sesi = {"1": [("M2", "m2:n1"), ("M2", "m2:n100")], "2": [("D1", "d1:r0")], "3": [("D7", "d7:n1")],
            "4": [("D6", "d1:10KB:r0")], "5": [("M4", "m4:10KB")], "6": [("D6", "d1:10KB:r0")], "7": [("M4", "m4:10KB"), ("D7", "d7:n1")]}
    for no, daftar in sesi.items():
        for kd, s in daftar:
            r = gas.get(("1", kd, s)) or lat[("1", kd, s)]
            if f"sesi {r['sesi']}" not in bagian.get(no, ""):
                salah.append(f"Gambar {no}: sesi {kd}")
    if "150 ulangan" not in bagian.get("2", "") or gas[("1", "D1", "d1:r0")]["n"] != "150":
        salah.append("Gambar 2: n r = 0")
    cocok("keterangan.md: sidik tabel, unsur wajib versi 62, sesi, n, dan angka yang dikutip", not salah, str(salah[:4]))


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    print("Pemeriksa gambar BAB IV (7.2-g): cocokkan SVG dan keterangan dengan tabel terperiksa")
    beda = [n for n, s in SIDIK_4270D9E.items() if hashlib.sha256((HASIL / n).read_bytes()).hexdigest() != s]
    cocok("tabel masukan sama dengan commit 4270d9e (diperiksa di 7.2-f)", not beda, str(beda))
    gas = {(r["varian"], r["kode_metrik"], r["sel"]): r for r in tabel("an2_gas.csv")}
    lat_versi = {(r["varian"], r["kode_metrik"], r["sel"], r["versi"]): r for r in tabel("an2_latensi.csv")}
    lat = {k[:3]: r for k, r in lat_versi.items() if k[3] == "total"}
    pencilan = {}
    for r in tabel("an2_pencilan.csv"):
        pencilan.setdefault((r["varian"], r["kode_metrik"], r["sel"]), []).append(r)
    peta_titik = {"M2": lambda t: f"m2:{t}", "D7": lambda t: f"d7:{t}", "M4": lambda t: f"m4:{t}", "M6": lambda t: f"m4:{t}",
                  "D1": lambda t: "d1:r0" if t == "r0" else f"d1:10KB:{t}", "D6": lambda t: f"d1:10KB:{t}"}
    titik4 = {}
    for r in tabel("an4_titik.csv"):
        if r["basis"] == "rerata" and r["peran"] in ("ujung", "tengah") and r["kode_metrik"] in peta_titik \
                and (r["kode_metrik"], r["sumbu"]) != ("D6", "ukuran"):
            titik4[(r["kode_metrik"], r["varian"], peta_titik[r["kode_metrik"]](r["titik"]))] = (r["x"], r["y_terukur"])
    nilai = {k: r["rerata"] for k, r in gas.items()}
    nilai.update({k: r["rerata"] for k, r in lat.items()})
    berkas = sorted(p.name for p in GAMBAR.glob("*.svg"))
    cocok("tepat tujuh gambar (K41 tambahan versi 62: paling banyak tujuh)", berkas == sorted(list(GARIS) + list(KOTAK)), str(berkas))
    gaya = {}
    for b in berkas:
        try:
            root = ET.parse(GAMBAR / b).getroot()
        except ET.ParseError as e:
            cocok(f"{b}: terbaca", False, str(e))
            continue
        salah = []
        if b in GARIS:
            periksa_garis(b, root, nilai, titik4, gaya, salah)
            jumlah = sum(1 for e in root.iter() if e.get("data-peran") == "rerata")
            harap = sum(len(v) * len(sx) for _, _, v, sx in GARIS[b])
        else:
            periksa_kotak(b, root, lat, pencilan, gaya, salah)
            jumlah = sum(1 for e in root.iter() if e.get("data-peran") in ("rerata", "kotak", "median", "pencilan"))
            harap = sum(3 * 3 + sum(len(pencilan.get((v, kd, s), [])) for v in "123") for _, kd, s in KOTAK[b])
        if jumlah != harap:
            salah.append(f"jumlah tanda data {jumlah}, harap {harap}")
        periksa_unsur(b, root, salah)
        for e in root.iter():
            if e.get("data-peran") == "legenda" and e.tag == f"{NS}line":
                gaya.setdefault(("putus", e.get("data-varian")), set()).add(e.get("stroke-dasharray"))
            elif e.get("data-peran") == "legenda" and e.tag != f"{NS}text":
                gaya.setdefault(("legenda", e.get("data-varian")), set()).add(e.tag.replace(NS, ""))
                gaya.setdefault(("isian", e.get("data-varian")), set()).add(e.get("fill"))
        cocok(f"{b}: nilai, letak, sumbu, unsur", not salah, str(salah[:3]))
    seragam = [k for k, v in gaya.items() if len(v) != 1]
    bentuk = all(next(iter(gaya.get(("tanda", v, j), {("?",)})))[0] == BENTUK[v] for v in "123" for j in ("garis", "kotak")) \
        and all(gaya.get(("legenda", v)) == {BENTUK[v]} for v in "123")
    putus = all(gaya.get(("putus", v)) == {PUTUS[v]} for v in "123")
    isian = all(gaya.get(("isian", v)) == {next(iter(gaya[("tanda", v, "garis")]))[3]} for v in "123")
    cocok("penanda dan jenis garis per varian sama di semua gambar", not seragam and bentuk and putus and isian,
          f"{seragam} {sorted((k, sorted(map(str, v))) for k, v in gaya.items() if k[0] != 'tanda')}")
    periksa_keterangan(gas, lat_versi, lat)
    salah = [t for t in temuan if not t[1]]
    for nama, ok, ket in temuan:
        print(f"  {'COCOK' if ok else 'TIDAK COCOK':<11} {nama}  {ket if not ok else ''}".rstrip())
    print(f"Ringkasan: {len(temuan)} pemeriksaan, {len(temuan) - len(salah)} cocok, {len(salah)} tidak cocok")
    print("PEMERIKSA GAMBAR: COCOK" if not salah else "PEMERIKSA GAMBAR: TIDAK COCOK")
    return 0 if not salah else 1


if __name__ == "__main__":
    sys.exit(main())
