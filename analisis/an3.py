# -*- coding: utf-8 -*-
r"""AN3 Tahap 7 (K41): selisih antarvarian dan M9.

Baca saja: data dimuat lewat an1.muat(), statistik per sel dihitung ulang lewat an2.hitung()
(pecahan eksak); keluaran hanya ke results/analisis/. Jalankan dari folder sistem:

    py -3.12 analisis\an3.py

Pustaka bawaan Python saja; berjalan pada Python 3.10 sampai 3.13.

Isi (Rancangan AN3; K40 keputusan kelima; K41 keputusan kedua; tambahan versi 61; K34):
- Selisih Vb - Va dan persen (Vb - Va) / Va x 100 dari rata-rata seluruh ulangan, pada sel
  yang sama: V2 - V1 dan V3 - V1 (sebelum-sesudah), V3 - V2 (tataran kedua K7). Untuk semua
  kode yang ada pada ketiga varian: gas (M2, M3, D1, D2), bita dan operasi (D3, D4, D5), dan
  latensi versi total (M4, D6, D7). M5 dan M6 hanya ada pada Varian 3, tidak dibandingkan.
- Pelengkap tanpa nol: hanya untuk V2 - V1 pada sel gas yang memuat nol > 0 di salah satu
  varian, memakai rata-rata ulangan tanpa nol (sel tanpa nol > 0: rata-rata seluruh ulangan).
- Pelengkap tanpa baris 429: selisih yang memakai sel D7 bertanda rpc_429 juga dihitung
  tanpa baris itu (penerapan K40 keputusan kelima pada selisih; tafsiran Sistem D).
- Pelengkap median (K41 tambahan versi 62): untuk D6, D7, M4, selisih dan persen juga dihitung
  dari median, seragam untuk semua sel dan pasangan; sel bertanda 429 juga tanpa baris itu.
  Tabel md menandai pasangan yang tanda selisih rata-rata dan mediannya berbeda.
- M9 = rata-rata M2 dan M3 Varian 2 atau 3 dikurangi Varian 1 pada n yang sama (K19; K34),
  dalam gas dan persen, beserta jumlah ulangan nol dan pelengkap tanpa nol (V2 - V1).
D7 seluruhnya dari sesi 8, sehingga selisihnya berada di dalam satu sesi (K40 tambahan v59).
"""
import hashlib
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import an1  # noqa: E402
import an2  # noqa: E402

PASANGAN = (("2", "1"), ("3", "1"), ("3", "2"))  # (Vb, Va): Vb - Va
KODE_BANDING = ("M2", "M3", "M4", "D1", "D2", "D3", "D4", "D5", "D6", "D7")
KODE_MEDIAN = ("M4", "D6", "D7")  # K41 tambahan versi 62
DESIMAL = {"gas": 0, "bita": 0, "operasi": 0, "ms": 1}


def persen(b, a):
    return (b - a) / a * 100


def bertanda(v, desimal):
    s = an2.angka_id(v, desimal)
    return s if s.startswith("−") or an2.bulatkan(v, desimal) == 0 else "+" + s


def kumpulkan(sel_gas, sel_hitung, lat):
    """{(kode, sel): {varian: dict statistik}} untuk versi total; latensi juga versi tanpa 429."""
    per, tanpa429 = {}, {}
    for v, kode, sel, r in sel_gas + sel_hitung:
        per.setdefault((kode, sel), {})[v] = r
    for v, kode, sel, sesi, nama, n429, r in lat:
        if nama == "total":
            per.setdefault((kode, sel), {})[v] = dict(r, n429=n429)
        elif nama == "total_tanpa_429":
            tanpa429.setdefault((kode, sel), {})[v] = r
    return per, tanpa429


def hitung(per, tanpa429, p):
    selisih = []  # (kode, sel, Vb, Va, basis, ra, rb, na, nb, nol_a, nol_b)
    for (kode, sel), rv in sorted(per.items(), key=lambda k: (an1.urut_kode(k[0][0]), an1.kunci_sel(k[0][1]))):
        if kode not in KODE_BANDING:
            continue
        if sorted(rv) != list(an1.VARIAN):
            raise an1.Berhenti(f"sel {kode} {sel} tidak lengkap pada ketiga varian")
        for vb, va in PASANGAN:
            a, b = rv[va], rv[vb]
            selisih.append((kode, sel, vb, va, "seluruh ulangan", a["rerata"], b["rerata"], a["n"], b["n"],
                            a.get("ulangan_nol"), b.get("ulangan_nol")))
            if (vb, va) == ("2", "1") and kode in an2.KODE_GAS and (a.get("ulangan_nol") or b.get("ulangan_nol")):
                ra = a["rerata_tanpa_nol"] if a.get("ulangan_nol") else a["rerata"]
                rb = b["rerata_tanpa_nol"] if b.get("ulangan_nol") else b["rerata"]
                na = a["n_tanpa_nol"] if a.get("ulangan_nol") else a["n"]
                nb = b["n_tanpa_nol"] if b.get("ulangan_nol") else b["n"]
                selisih.append((kode, sel, vb, va, "tanpa nol", ra, rb, na, nb, a.get("ulangan_nol"), b.get("ulangan_nol")))
            ada429 = (kode, sel) in tanpa429 and (va in tanpa429[(kode, sel)] or vb in tanpa429[(kode, sel)])
            if ada429:
                ta, tb = tanpa429[(kode, sel)].get(va, a), tanpa429[(kode, sel)].get(vb, b)
                selisih.append((kode, sel, vb, va, "tanpa baris 429", ta["rerata"], tb["rerata"], ta["n"], tb["n"],
                                None, None))
            if kode in KODE_MEDIAN:
                selisih.append((kode, sel, vb, va, "median", a["median"], b["median"], a["n"], b["n"], None, None))
                if ada429:
                    selisih.append((kode, sel, vb, va, "median tanpa baris 429", ta["median"], tb["median"],
                                    ta["n"], tb["n"], None, None))
    sel_banding = {(x[0], x[1]) for x in selisih}
    p.cek("sel_dibandingkan", "sel yang dibandingkan (gas 16, bita dan operasi 20, latensi 17)", 53, len(sel_banding))
    p.cek("baris_seluruh_ulangan", "baris selisih basis seluruh ulangan (53 sel x 3 pasangan)", 159,
          sum(1 for x in selisih if x[4] == "seluruh ulangan"))
    p.cek("baris_tanpa_nol", "baris pelengkap tanpa nol, hanya V2 - V1", "7|2-1",
          f"{sum(1 for x in selisih if x[4] == 'tanpa nol')}|"
          + "|".join(sorted({f'{x[2]}-{x[3]}' for x in selisih if x[4] == 'tanpa nol'})))
    p.cek("baris_tanpa_429", "baris pelengkap tanpa 429 (D7 n = 10: V2 - V1 dan V3 - V2)", 2,
          sum(1 for x in selisih if x[4] == "tanpa baris 429"))
    p.cek("baris_median", "baris pelengkap median (D6 8, D7 4, M4 5 sel x 3 pasangan)", 51,
          sum(1 for x in selisih if x[4] == "median"))
    p.cek("baris_median_tanpa_429", "baris median tanpa 429 (D7 n = 10: V2 - V1 dan V3 - V2)", 2,
          sum(1 for x in selisih if x[4] == "median tanpa baris 429"))
    m9 = [x for x in selisih if x[0] in ("M2", "M3") and x[3] == "1" and x[4] in ("seluruh ulangan", "tanpa nol")]
    p.cek("m9_baris", "baris M9 (M2 dan M3 x 4 tingkat n x V2, V3; pelengkap tanpa nol M2 V2 - V1)", 19, len(m9))
    return selisih, m9


def tabel_md(selisih, m9):
    L = ["# AN3 — selisih antarvarian dan M9", "",
         "Dihasilkan `analisis/an3.py` (Tahap 7, K41). Selisih = V*b* − V*a*; persen = (V*b* − V*a*) / V*a* × 100, "
         "dari rata-rata seluruh ulangan (K40 keputusan kelima). Pelengkap tanpa `nol` hanya untuk V2 − V1 "
         "(K41 tambahan versi 61). D7 seluruhnya dari sesi 8. M5 dan M6 hanya ada pada Varian 3, sehingga tidak "
         "dibandingkan. Latensi memakai versi total. Persen ditulis satu desimal; 0,0% berarti besarnya kurang dari "
         "0,05%.", ""]
    utama = [x for x in selisih if x[4] == "seluruh ulangan"]
    for kode in KODE_BANDING:
        baris = [x for x in utama if x[0] == kode]
        satuan = an1.SATUAN[kode]
        d = DESIMAL[satuan]
        L += [f"## {kode} ({satuan})", "", "| Sel | V2 − V1 | V3 − V1 | V3 − V2 |", "|---|---|---|---|"]
        for sel in dict.fromkeys(x[1] for x in baris):
            isi = []
            for vb, va in PASANGAN:
                x = next(y for y in baris if y[1] == sel and (y[2], y[3]) == (vb, va))
                isi.append(f"{bertanda(x[6] - x[5], d)} ({bertanda(persen(x[6], x[5]), 1)}%)")
            L.append(f"| {an2.label_sel(sel)} | " + " | ".join(isi) + " |")
        L.append("")
    L += ["## Pelengkap median untuk latensi (K41 tambahan versi 62)", "",
          "Selisih dan persen dari median, seragam untuk semua sel dan pasangan. Angka utama tetap dari rata-rata.", ""]
    med = [x for x in selisih if x[4] == "median"]
    for kode in KODE_MEDIAN:
        L += [f"### {kode} (ms), dari median", "", "| Sel | V2 − V1 | V3 − V1 | V3 − V2 |", "|---|---|---|---|"]
        for sel in dict.fromkeys(x[1] for x in med if x[0] == kode):
            isi = []
            for vb, va in PASANGAN:
                x = next(y for y in med if y[0] == kode and y[1] == sel and (y[2], y[3]) == (vb, va))
                isi.append(f"{bertanda(x[6] - x[5], 1)} ({bertanda(persen(x[6], x[5]), 1)}%)")
            L.append(f"| {an2.label_sel(sel)} | " + " | ".join(isi) + " |")
        L.append("")
    L += ["### Pasangan dengan tanda selisih rata-rata dan median berbeda", "",
          "Menurut K41 tambahan versi 62, kesimpulan untuk pasangan ini tidak ditarik dari rata-rata saja; keduanya "
          "disajikan dan ulangan yang menarik rata-rata ditunjuk (daftar pencilan di `an2_tabel.md`).", "",
          "| Kode | Sel | Pasangan | Selisih rata-rata | Selisih median |", "|---|---|---|---|---|"]
    for x in med:
        y = next(z for z in selisih if z[:4] == x[:4] and z[4] == "seluruh ulangan")
        tr, tm = y[6] - y[5], x[6] - x[5]  # tanda eksak, bukan tanda sesudah pembulatan
        if (tr > 0) != (tm > 0) or (tr < 0) != (tm < 0):
            L.append(f"| {x[0]} | {an2.label_sel(x[1])} | V{x[2]} − V{x[3]} | {bertanda(y[6] - y[5], 1)} "
                     f"({bertanda(persen(y[6], y[5]), 1)}%) | {bertanda(x[6] - x[5], 1)} ({bertanda(persen(x[6], x[5]), 1)}%) |")
    L.append("")
    L += ["## Pelengkap: V2 − V1 tanpa `nol` (K41 keputusan kedua)", "",
          "Rata-rata tanpa bungkusan berakhiran `0x00`; sel yang tidak memuat `nol` > 0 memakai rata-rata seluruh "
          "ulangan. `nol` tidak berlaku pada D2 Varian 1.", "",
          "| Kode | Sel | Ulangan `nol` V1; V2 | Seluruh ulangan | Tanpa `nol` (*n* V1; V2) |", "|---|---|---|---|---|"]
    for x in selisih:
        if x[4] == "tanpa nol":
            semua = next(y for y in selisih if y[:4] == x[:4] and y[4] == "seluruh ulangan")
            nol = "; ".join("tidak berlaku" if z is None else str(z) for z in (x[9], x[10]))
            L.append(f"| {x[0]} | {an2.label_sel(x[1])} | {nol} | {bertanda(semua[6] - semua[5], 0)} "
                     f"({bertanda(persen(semua[6], semua[5]), 1)}%) | {bertanda(x[6] - x[5], 0)} "
                     f"({bertanda(persen(x[6], x[5]), 1)}%) ({x[7]}; {x[8]}) |")
    L += ["", "## Pelengkap: selisih tanpa baris 429 (K40 keputusan kelima; median menurut K41 tambahan versi 62)", "",
          "| Kode | Sel | Pasangan | Rata-rata, dengan baris 429 | Rata-rata, tanpa baris 429 (*n* V*a*; V*b*) | "
          "Median, dengan baris 429 | Median, tanpa baris 429 |", "|---|---|---|---|---|---|---|"]
    for x in selisih:
        if x[4] == "tanpa baris 429":
            semua, med, medt = (next(y for y in selisih if y[:4] == x[:4] and y[4] == b)
                                for b in ("seluruh ulangan", "median", "median tanpa baris 429"))
            L.append(f"| {x[0]} | {an2.label_sel(x[1])} | V{x[2]} − V{x[3]} | {bertanda(semua[6] - semua[5], 1)} "
                     f"({bertanda(persen(semua[6], semua[5]), 1)}%) | {bertanda(x[6] - x[5], 1)} "
                     f"({bertanda(persen(x[6], x[5]), 1)}%) ({x[7]}; {x[8]}) | {bertanda(med[6] - med[5], 1)} "
                     f"({bertanda(persen(med[6], med[5]), 1)}%) | {bertanda(medt[6] - medt[5], 1)} "
                     f"({bertanda(persen(medt[6], medt[5]), 1)}%) |")
    L += ["", "## M9 — pertambahan gas akibat mitigasi (K19; K34)", "",
          "M9 = rata-rata M2 atau M3 Varian 2 atau 3 dikurangi Varian 1 pada *n* yang sama. Nilai negatif adalah "
          "penurunan dan ditulis apa adanya.", "",
          "| Kode | *n* | Ulangan `nol` V1; V2 | V2 − V1 | V2 − V1 tanpa `nol` | V3 − V1 |", "|---|---|---|---|---|---|"]
    for kode in ("M2", "M3"):
        for sel in dict.fromkeys(x[1] for x in m9 if x[0] == kode):
            v21 = next(x for x in m9 if x[0] == kode and x[1] == sel and x[2] == "2" and x[4] == "seluruh ulangan")
            v31 = next(x for x in m9 if x[0] == kode and x[1] == sel and x[2] == "3")
            tn = [x for x in m9 if x[0] == kode and x[1] == sel and x[4] == "tanpa nol"]
            nol = "; ".join("tidak berlaku" if z is None else str(z) for z in (v21[9], v21[10]))
            pel = f"{bertanda(tn[0][6] - tn[0][5], 0)} ({bertanda(persen(tn[0][6], tn[0][5]), 1)}%)" if tn else "—"
            L.append(f"| {kode} | {an2.label_sel(sel)} | {nol} | {bertanda(v21[6] - v21[5], 0)} "
                     f"({bertanda(persen(v21[6], v21[5]), 1)}%) | {pel} | {bertanda(v31[6] - v31[5], 0)} "
                     f"({bertanda(persen(v31[6], v31[5]), 1)}%) |")
    return "\n".join(L) + "\n"


def main():
    print("AN3 Tahap 7 (K41): selisih antarvarian dan M9")
    p = an1.Pemeriksaan()
    try:
        hasil = an1.muat()
        p2 = an1.Pemeriksaan()
        sel_gas, sel_hitung, t2, lat = an2.hitung(hasil["data"], p2)
        if p2.gagal():
            raise an1.Berhenti("pemeriksaan AN2 tidak sesuai; jalankan analisis/an2.py")
        per, tanpa429 = kumpulkan(sel_gas, sel_hitung, lat)
        selisih, m9 = hitung(per, tanpa429, p)
        if p.gagal():
            raise an1.Berhenti(f"{len(p.gagal())} butir pemeriksaan AN3 tidak sesuai")
    except an1.Berhenti as e:
        for b in p.gagal():
            print(f"TIDAK SESUAI  {b[0]}  harapan={b[2]}  hasil={b[3]}")
        print(f"BERHENTI: {e}. Keluaran tidak ditulis (kode keluar 1).")
        return 1
    D = an1.DIR_KELUAR
    kepala = ["kode_metrik", "sel", "satuan", "pasangan", "basis", "rerata_a", "rerata_b", "selisih", "persen",
              "n_a", "n_b", "ulangan_nol_a", "ulangan_nol_b"]

    def baris(x):
        nol = ["" if z is None else z for z in (x[9], x[10])]
        return [x[0], x[1], an1.SATUAN[x[0]], f"V{x[2]}-V{x[3]}", x[4], an2.csv_angka(x[5]), an2.csv_angka(x[6]),
                an2.csv_angka(x[6] - x[5]), an2.csv_angka(persen(x[6], x[5])), x[7], x[8]] + nol

    keluaran = [
        an2.tulis_csv(f"{D}/an3_selisih.csv", kepala, [baris(x) for x in selisih]),
        an2.tulis_csv(f"{D}/an3_m9.csv", kepala, [baris(x) for x in m9]),
        an2.tulis_csv(f"{D}/an3_pemeriksaan.csv", ["butir", "uraian", "harapan", "hasil", "status"],
                      [list(b) + ["sesuai" if b[2] == b[3] else "TIDAK SESUAI"] for b in p.butir]),
    ]
    with open(an1.jalur(f"{D}/an3_tabel.md"), "w", encoding="utf-8", newline="\r\n") as fh:
        fh.write(tabel_md(selisih, m9))
    keluaran.append(f"{D}/an3_tabel.md")
    print(f"Pemeriksaan AN3: {len(p.butir)} butir, semuanya sesuai.")
    print("Keluaran (SHA-256 berkas):")
    for rel in keluaran:
        print(f"  {rel:<36} {hashlib.sha256(an1.jalur(rel).read_bytes()).hexdigest()}")
    print("SELESAI: kode keluar 0.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
