# -*- coding: utf-8 -*-
r"""AN5 Tahap 7 (K41): sesi pengukuran Sepolia, M5 per sesi, dan lampiran D7 n = 100.

Baca saja: data dimuat lewat an1.muat(); log sesi dibaca dari results/pengukuran/ (hanya baris
kepala, pengaturan, waktu bolak-balik RPC, bagian persiapan, dan akhir sesi; baris galat tidak
disalin). Keluaran hanya ke results/analisis/. Jalankan dari folder sistem:

    py -3.12 analisis\an5.py

Pustaka bawaan Python saja; berjalan pada Python 3.10 sampai 3.13.

Isi (Rancangan AN5; K41 T4 dan T5; K40 keputusan keempat; K40 tambahan versi 59):
- Tabel sesi Sepolia 1-8 (P-5): waktu mulai, isi, label koneksi tercatat dan sesudah koreksi
  (koreksi_koneksi.csv), RTT awal (median 10 eth_blockNumber, ukur6.js dan ukurD7.js), jumlah
  baris data menurut kedudukan, sel latensi resmi, dan akhir sesi. Sesi osaka (Hardhat lokal)
  berpenomoran sendiri dan tidak termasuk.
- M5 per sesi, tanpa uji: sesi 4 (n = 1, 10, 50, resmi), sesi 7 (n = 100, resmi), sesi 8
  (keempat tingkat, pemeriksa; hanya hasil pemeriksaan di lampiran, K40 tambahan versi 59).
- Lampiran pelaksanaan D7 n = 100, sesi 7 (D7-lama-n100-sesi7) lawan sesi 8 (resmi): bukti
  temuan bahwa angka mutlak latensi bergantung pada sesi; bukan hasil D7 dan tidak digabung.
  Ukuran mengikuti Laporan tambahan D7 bagian 5: rata-rata, median, median waktu per pembacaan
  (rpc_ms / rpc), dan median sisa di luar pembacaan klien dan pengiriman (D7 - rpc_ms - kirim_ms).
"""
import datetime
import hashlib
import re
import sys
from collections import Counter
from fractions import Fraction
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import an1  # noqa: E402
import an2  # noqa: E402

LOG = {**{n: f"{an1.DIR_UKUR}/sepolia/sesi{n:02d}_log.txt" for n in range(1, 8)},
       8: f"{an1.DIR_UKUR}/sepolia-d7/sesi08_log.txt"}
POLA_KEPALA = re.compile(r"^=== (.+), sesi (\d+) \u2014 (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z) ===$")
POLA_KONEKSI = re.compile(r"^pengaturan: KONEKSI=(\S+)")
POLA_RTT = re.compile(r"^waktu bolak-balik RPC \(median 10 eth_blockNumber\): (\d+,\d) ms \(rentang (\d+,\d)\u2013(\d+,\d)")
POLA_PERSIAPAN = re.compile(r"^== persiapan (Varian \d) \(\w+\) ==$")
POLA_AKHIR = re.compile(r"^akhir sesi (\d+): (.*)$")
RTT_ADA = "1|2|3|4|6|7|8"  # sesi 5 gagal saat mulai (koreksi_koneksi.csv)


def angka_log(teks):
    return Fraction(teks.replace(",", "."))


def baca_log(n):
    rel = LOG[n]
    with open(an1.jalur(rel), encoding="utf-8") as fh:
        baris = [b.rstrip("\r\n") for b in fh]
    m = POLA_KEPALA.match(baris[0]) if baris else None
    if not m or int(m.group(2)) != n:
        raise an1.Berhenti(f"kepala log tidak dikenali: {rel}")
    hasil = {"sesi": n, "judul": m.group(1), "mulai_utc": m.group(3), "koneksi": None, "rtt": None,
             "rtt_rentang": None, "persiapan": [], "akhir": None}
    for b in baris[1:]:
        if hasil["koneksi"] is None and (k := POLA_KONEKSI.match(b)):
            hasil["koneksi"] = k.group(1)
        elif hasil["rtt"] is None and (k := POLA_RTT.match(b)):
            hasil["rtt"], hasil["rtt_rentang"] = angka_log(k.group(1)), (angka_log(k.group(2)), angka_log(k.group(3)))
        elif (k := POLA_PERSIAPAN.match(b)) and k.group(1) not in hasil["persiapan"]:
            hasil["persiapan"].append(k.group(1))
        elif (k := POLA_AKHIR.match(b)) and int(k.group(1)) == n:
            hasil["akhir"] = k.group(2)
    return hasil


def wib(utc):
    """'2026-11-26T15:26:33.239Z' -> '26/11 22.26' (WIB = UTC + 7)."""
    t = datetime.datetime.strptime(utc[:19], "%Y-%m-%dT%H:%M:%S") + datetime.timedelta(hours=7)
    return t.strftime("%d/%m %H.%M")


def tabel_sesi(data, koreksi, p):
    kor = {k["sesi"]: k for k in koreksi}
    sesi = []
    semua = [b for (s, v), d in data.items() if s != "osaka" for b in d]
    for n in range(1, 9):
        log = baca_log(n)
        b_n = [b for b in semua if b.sesi == str(n)]
        ked = Counter(b.kedudukan for b in b_n)
        sel = {(b.kode, b.sel) for b in b_n if b.kedudukan == "resmi" and b.kode in an2.KODE_LATENSI}
        sel_lat = " ".join(f"{k} {sum(1 for x in sel if x[0] == k)}" for k in an1.URUT_KODE if any(x[0] == k for x in sel))
        k = kor.get(str(n))
        if k:
            p.cek(f"koreksi:sesi{n}", "label koneksi di log sama dengan koneksi_tercatat", k["koneksi_tercatat"], log["koneksi"])
        isi = []
        if log["persiapan"]:
            isi.append("persiapan " + ", ".join(log["persiapan"]))
        kode_data = sorted({b.kode for b in b_n}, key=an1.urut_kode)
        if kode_data:
            isi.append("pengukuran " + " ".join(kode_data))
        sesi.append({"sesi": n, "mulai_utc": log["mulai_utc"], "mulai_wib": wib(log["mulai_utc"]),
                     "isi": "; ".join(isi) or (k["dampak"].split(";")[0] if k else "-"),
                     "koneksi_tercatat": log["koneksi"], "koneksi_terkoreksi": k["koneksi_terkoreksi"] if k else log["koneksi"],
                     "lokasi": k["lokasi"] if k else "", "rtt": log["rtt"], "rtt_rentang": log["rtt_rentang"],
                     "baris_resmi": ked.get("resmi", 0),
                     "baris_lain": sum(c for kk, c in ked.items() if kk != "resmi"),
                     "kedudukan_lain": "|".join(f"{kk}:{c}" for kk, c in sorted(ked.items()) if kk != "resmi"),
                     "sel_latensi_resmi": sel_lat, "akhir": log["akhir"] or "tidak tercatat di log"})
    p.cek("sesi:rtt_ada", "sesi yang mencatat RTT awal", RTT_ADA, "|".join(str(s["sesi"]) for s in sesi if s["rtt"] is not None))
    p.cek("sesi:baris_resmi", "jumlah baris resmi (termasuk pemanasan) di seluruh sesi", 1563 + 1563 + 1842 + 372,
          sum(s["baris_resmi"] for s in sesi))
    p.cek("sesi:latensi_lintas_sesi", "kode latensi resmi yang diukur di lebih dari satu sesi (hanya M5, K41 T4)", "M5",
          "|".join(sorted(k for k in an2.KODE_LATENSI
                          if sum(1 for s in sesi if re.search(rf"\b{k}\b", s["sel_latensi_resmi"])) > 1)))
    return sesi


def m5_per_sesi(data, p):
    out = []
    v3 = [b for s in ("sepolia", "sepolia-d7") for b in data[(s, "3")] if b.kode == "M5" and not b.pemanasan]
    for sesi, ked, harap in (("4", "resmi", 90), ("7", "resmi", 30), ("8", "pemeriksa-sesi8", 120)):
        d = [b for b in v3 if b.sesi == sesi and b.kedudukan == ked]
        p.cek(f"m5:sesi{sesi}", f"ulangan M5 sesi {sesi} ({ked})", harap, len(d))
        tingkat = ", ".join(t.split(":n")[1] for t in sorted({b.sel for b in d}, key=an1.kunci_sel))
        out.append((sesi, ked, tingkat, an2.ringkas_latensi([an2.pecahan_dari(b) for b in d])))
    return out


def lampiran_d7(data, p):
    out, per_baca = [], {}
    for sesi, ked, sumber in (("7", "D7-lama-n100-sesi7", "sepolia"), ("8", "resmi", "sepolia-d7")):
        semua_baca = []
        for v in an1.VARIAN:
            d = [b for b in data[(sumber, v)] if b.kode == "D7" and b.kedudukan == ked and not b.pemanasan
                 and b.kolom["jumlah_berkas_pasien"] == "100"]
            p.cek(f"d7n100:sesi{sesi}:V{v}", "ulangan D7 n = 100", 30, len(d))
            total = [an2.pecahan_dari(b) for b in d]
            baca = [an2.pecahan_dari(b, "rpc_ms") / an2.pecahan_dari(b, "rpc") for b in d]
            sisa = [an2.pecahan_dari(b) - an2.pecahan_dari(b, "rpc_ms") - an2.pecahan_dari(b, "kirim_ms") for b in d]
            semua_baca += baca
            out.append((sesi, v, an2.ringkas_latensi(total), an2.ringkas_latensi(baca)["median"],
                        an2.ringkas_latensi(sisa)["median"], sum(1 for b in d if int(b.cat.get("rpc_429") or 0) > 0)))
        per_baca[sesi] = an2.ringkas_latensi(semua_baca)["median"]
    return out, per_baca


def tabel_md(sesi, m5, d7, per_baca, aturan):
    A = an2.angka_id
    L = ["# AN5 — sesi pengukuran, M5 per sesi, dan lampiran D7", "",
         "Dihasilkan `analisis/an5.py` (Tahap 7, K41). Waktu dalam WIB (UTC + 7). Sesi `osaka` (Hardhat lokal) "
         "berpenomoran sendiri dan tidak termasuk tabel ini. Tanpa uji inferensial (K41 T5).", "",
         "## Sesi pengukuran Sepolia (P-5)", "",
         "RTT awal: median 10 panggilan `eth_blockNumber` di awal sesi (`ukur6.js`, `ukurD7.js`). Label koneksi "
         "dikoreksi menurut `koreksi_koneksi.csv` (K40 keputusan keempat).", "",
         "| Sesi | Mulai | Isi | Koneksi tercatat → sesudah koreksi | RTT awal, ms (rentang) | Baris resmi | "
         "Baris lain | Sel latensi resmi | Akhir sesi menurut log |", "|---|---|---|---|---|---|---|---|---|"]
    for s in sesi:
        kon = s["koneksi_tercatat"] if s["koneksi_terkoreksi"] == s["koneksi_tercatat"] else \
            f"{s['koneksi_tercatat']} → {s['koneksi_terkoreksi']}; lokasi: {s['lokasi']}"
        rtt = "—" if s["rtt"] is None else f"{A(s['rtt'], 1)} ({A(s['rtt_rentang'][0], 1)}–{A(s['rtt_rentang'][1], 1)})"
        lain = "—" if not s["baris_lain"] else f"{A(s['baris_lain'], 0)} ({s['kedudukan_lain'].replace('|', '; ').replace(':', ': ')})"
        L.append(f"| {s['sesi']} | {s['mulai_wib']} | {s['isi']} | {kon} | {rtt} | {A(s['baris_resmi'], 0)} | {lain} | "
                 f"{s['sel_latensi_resmi'] or '—'} | {s['akhir']} |")
    L += ["", "Baris resmi dan baris lain termasuk baris pemanasan. Sel latensi resmi: kode dan jumlah sel.", "",
          "## M5 per sesi (P-5; K41 T4 dan T5)", "",
          "Durasi pembuatan kunci re-enkripsi, Varian 3. Sesi 8 hanya pemeriksa (K40 tambahan versi 59).", "",
          "| Sesi | Kedudukan | Tingkat *n* | Ulangan | Median [Q1; Q3] | Rata-rata ± SD | Terkecil–terbesar |",
          "|---|---|---|---|---|---|---|"]
    for sesi_n, ked, tingkat, r in m5:
        L.append(f"| {sesi_n} | {ked} | {tingkat} | {r['n']} | {A(r['median'], 2)} [{A(r['q1'], 2)}; {A(r['q3'], 2)}] | "
                 f"{A(r['rerata'], 2)} ± {A(r['sd'], 2)} | {A(r['min'], 2)}–{A(r['maks'], 2)} |")
    L += ["", "M5 memakai dua desimal di tabel ini agar sebanding dengan Laporan tambahan D7 bagian 5.", "",
          "## Lampiran pelaksanaan: D7 *n* = 100, sesi 7 lawan sesi 8 (K40 tambahan versi 59)", "",
          "**Bukan hasil D7 dan tidak digabung.** Bukti temuan bahwa angka mutlak latensi bergantung pada sesi; klaim D7 "
          "hanya dari perbandingan di dalam sesi 8. Sesi 7 = kelompok `D7-lama-n100-sesi7`.", "",
          "| Ukuran (ms) | Varian 1: sesi 7 → sesi 8 | Varian 2: sesi 7 → sesi 8 | Varian 3: sesi 7 → sesi 8 |",
          "|---|---|---|---|"]
    per = {(s, v): (r, baca, sisa, n429) for s, v, r, baca, sisa, n429 in d7}

    def ubah(a, b):
        return f" ({an2.angka_id((b - a) / a * 100, 1) if (b - a) < 0 else '+' + an2.angka_id((b - a) / a * 100, 1)}%)"

    baris = [("Rata-rata ± SD", lambda x: f"{A(x[0]['rerata'], 1)} ± {A(x[0]['sd'], 1)}", lambda x: x[0]["rerata"]),
             ("Median", lambda x: A(x[0]["median"], 1), lambda x: x[0]["median"]),
             ("Median waktu per pembacaan (`rpc_ms` / `rpc`)", lambda x: A(x[1], 1), None),
             ("Median sisa di luar pembacaan klien dan pengiriman", lambda x: A(x[2], 1), lambda x: x[2]),
             ("Baris ber-429", lambda x: str(x[3]), None)]
    for nama, f, g in baris:
        isi = []
        for v in an1.VARIAN:
            a, b = per[("7", v)], per[("8", v)]
            isi.append(f"{f(a)} → {f(b)}" + (ubah(g(a), g(b)) if g else ""))
        L.append(f"| {nama} | " + " | ".join(isi) + " |")
    L += ["", f"Median waktu per pembacaan, ketiga varian digabung: sesi 7 {A(per_baca['7'], 1)} ms, sesi 8 "
          f"{A(per_baca['8'], 1)} ms. Pada Varian 3, sisa masih memuat empat pembacaan rantai oleh *proxy*.", "",
          "## Kejadian pengukuran (lampiran pelaksanaan)", "",
          "Dari `pengecualian_data.csv` (kolom alasan); penyebab perlambatan tetap \"tidak diketahui\" (K40).", "",
          "| Kelompok | Alasan |", "|---|---|"]
    for kel in dict.fromkeys(a["kelompok"] for a in aturan):
        alasan = next(a["alasan"] for a in aturan if a["kelompok"] == kel)
        L.append(f"| `{kel}` | {alasan} |")
    return "\n".join(L) + "\n"


def main():
    print("AN5 Tahap 7 (K41): sesi pengukuran, M5 per sesi, lampiran D7")
    p = an1.Pemeriksaan()
    try:
        hasil = an1.muat()
        sesi = tabel_sesi(hasil["data"], hasil["koreksi"], p)
        m5 = m5_per_sesi(hasil["data"], p)
        d7, per_baca = lampiran_d7(hasil["data"], p)
        if p.gagal():
            raise an1.Berhenti(f"{len(p.gagal())} butir pemeriksaan AN5 tidak sesuai")
    except an1.Berhenti as e:
        for b in p.gagal():
            print(f"TIDAK SESUAI  {b[0]}  harapan={b[2]}  hasil={b[3]}")
        print(f"BERHENTI: {e}. Keluaran tidak ditulis (kode keluar 1).")
        return 1
    D, c = an1.DIR_KELUAR, an2.csv_angka
    keluaran = [
        an2.tulis_csv(f"{D}/an5_sesi.csv",
                      ["sesi", "mulai_utc", "mulai_wib", "isi", "koneksi_tercatat", "koneksi_terkoreksi", "lokasi",
                       "rtt_median_ms", "rtt_min_ms", "rtt_maks_ms", "baris_resmi", "baris_lain", "kedudukan_lain",
                       "sel_latensi_resmi", "akhir_sesi"],
                      [[s["sesi"], s["mulai_utc"], s["mulai_wib"], s["isi"], s["koneksi_tercatat"], s["koneksi_terkoreksi"],
                        s["lokasi"], c(s["rtt"]), c(s["rtt_rentang"][0]) if s["rtt_rentang"] else "",
                        c(s["rtt_rentang"][1]) if s["rtt_rentang"] else "", s["baris_resmi"], s["baris_lain"],
                        s["kedudukan_lain"], s["sel_latensi_resmi"], s["akhir"]] for s in sesi]),
        an2.tulis_csv(f"{D}/an5_m5_sesi.csv", ["sesi", "kedudukan", "tingkat_n", "n", "rerata", "sd", "median", "q1", "q3",
                                               "min", "maks"],
                      [[s, k, t, r["n"]] + [c(r[x]) for x in ("rerata", "sd", "median", "q1", "q3", "min", "maks")]
                       for s, k, t, r in m5]),
        an2.tulis_csv(f"{D}/an5_lampiran_d7.csv", ["sesi", "varian", "n", "rerata", "sd", "median", "median_per_baca",
                                                   "median_sisa", "baris_429"],
                      [[s, v, r["n"], c(r["rerata"]), c(r["sd"]), c(r["median"]), c(b), c(si), n429]
                       for s, v, r, b, si, n429 in d7]
                      + [[s, "gabungan", "", "", "", "", c(per_baca[s]), "", ""] for s in ("7", "8")]),
        an2.tulis_csv(f"{D}/an5_pemeriksaan.csv", ["butir", "uraian", "harapan", "hasil", "status"],
                      [list(b) + ["sesuai" if b[2] == b[3] else "TIDAK SESUAI"] for b in p.butir]),
    ]
    with open(an1.jalur(f"{D}/an5_tabel.md"), "w", encoding="utf-8", newline="\r\n") as fh:
        fh.write(tabel_md(sesi, m5, d7, per_baca, hasil["aturan"]))
    keluaran.append(f"{D}/an5_tabel.md")
    print(f"Pemeriksaan AN5: {len(p.butir)} butir, semuanya sesuai.")
    print("Keluaran (SHA-256 berkas):")
    for rel in keluaran:
        print(f"  {rel:<36} {hashlib.sha256(an1.jalur(rel).read_bytes()).hexdigest()}")
    print("SELESAI: kode keluar 0.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
