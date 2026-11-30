# -*- coding: utf-8 -*-
r"""Pemeriksa AN1 (langkah 7.1-d, Tahap 7, K41 tambahan versi 61).

Ditulis terpisah dari analisis/an1.py dan tidak mengimpornya. Menghitung ulang dari
CSV mentah di results/pengukuran/, lalu mencocokkan ketiga keluaran AN1 di
results/analisis/. Hanya membaca; tidak menulis berkas apa pun.
Pustaka bawaan Python; berjalan pada Python 3.10 sampai 3.13.

    python3 analisis/pemeriksa/periksa_an1.py        (VM atau sandbox)
    py -3.12 analisis\pemeriksa\periksa_an1.py       (laptop)

Acuan harapan: Serah Terima Sistem D 5.2-5.4 dan Rancangan Tahap 7 AN1 (dokumen),
bukan nilai di an1.py. SHA-256 berkas aturan dicocokkan dengan potongan awal dan akhir
yang tercatat di dokumen.
"""
import csv
import hashlib
import io
import re
import sys
from pathlib import Path

SISTEM = Path(__file__).resolve().parents[2]
UKUR = SISTEM / "results" / "pengukuran"
KELUAR = SISTEM / "results" / "analisis"

# Dokumen: Serah Terima Sistem D 5.4 (potongan SHA-256), 5.2 (baris), 5.3 (kelompok, ulangan).
SHA_POTONGAN = {"pengecualian_data.csv": ("1030a626", "59dc4"),
                "koreksi_koneksi.csv": ("a6deb354", "9b5e5")}
DOK_BARIS = {("sepolia", 1): 1687, ("sepolia", 2): 1687, ("sepolia", 3): 1966,
             ("sepolia-d7", 1): 372, ("sepolia-d7", 2): 372, ("sepolia-d7", 3): 496,
             ("osaka", 1): 248, ("osaka", 2): 248, ("osaka", 3): 248}
DOK_KELOMPOK_SEPOLIA = {1: 57, 2: 57, 3: 66}
DOK_PENGECUALIAN = {  # (kelompok, sumber, varian): (baris, pemanasan)
    ("D7-lama-sesi4", "sepolia", 1): (93, 3), ("D7-lama-sesi4", "sepolia", 2): (93, 3),
    ("D7-lama-sesi4", "sepolia", 3): (93, 3),
    ("D7-lama-n100-sesi7", "sepolia", 1): (31, 1), ("D7-lama-n100-sesi7", "sepolia", 2): (31, 1),
    ("D7-lama-n100-sesi7", "sepolia", 3): (31, 1),
    ("pemeriksa-sesi8", "sepolia-d7", 1): (248, 8), ("pemeriksa-sesi8", "sepolia-d7", 2): (248, 8),
    ("pemeriksa-sesi8", "sepolia-d7", 3): (372, 12)}
DOK_ULANGAN = {"D2": 10}  # selain D2: 30 (K39)
POLA_CATATAN = re.compile(r"([^;=]+)=([^;]*)")

temuan = []   # (nama, cocok, keterangan)


def cocok(nama, kondisi, ket=""):
    temuan.append((nama, bool(kondisi), ket))


def sha_lf(p):
    return hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def catatan(teks):
    pasangan = POLA_CATATAN.findall(teks)
    if ";".join(f"{k}={v}" for k, v in pasangan) != teks.rstrip(";"):
        raise SystemExit(f"catatan tidak dapat diurai ulang: {teks[:40]}")
    return dict(pasangan)


def baca(p):
    teks = p.read_text(encoding="utf-8")
    tabel = list(csv.reader(io.StringIO(teks, newline="")))
    return tabel[0], tabel[1:], teks.count("\n")


def ringkas_nomor(daftar):
    if not daftar:
        return "-"
    potong, mulai = [], 0
    for i in range(1, len(daftar) + 1):
        if i == len(daftar) or daftar[i] != daftar[i - 1] + 1:
            a, b = daftar[mulai], daftar[i - 1]
            potong.append(str(a) if a == b else f"{a}-{b}")
            mulai = i
    return "|".join(potong)


def main():
    print("Pemeriksa AN1 (7.1-d): hitung ulang terpisah dan cocokkan keluaran AN1")
    # Berkas aturan: SHA-256 terhadap potongan di dokumen
    for nama, (awal, akhir) in SHA_POTONGAN.items():
        h = sha_lf(UKUR / nama)
        cocok(f"sha256 {nama}", h.startswith(awal) and h.endswith(akhir), h[:8] + ".." + h[-5:])

    # Muat seluruh baris data: [sumber, varian, no, kode, nomor, waktu, jbp, sesi, sel, pemanasan, catatan]
    semua, info_masukan = [], {}
    for sumber in ("sepolia", "sepolia-d7", "osaka"):
        for v in (1, 2, 3):
            p = UKUR / sumber / f"varian{v}.csv"
            kepala, isi, n_lf = baca(p)
            ix = {k: i for i, k in enumerate(kepala)}
            cocok(f"baris {sumber}/varian{v}", len(isi) == DOK_BARIS[(sumber, v)] == n_lf - 1,
                  f"{len(isi)} (dok {DOK_BARIS[(sumber, v)]})")
            for no, r in enumerate(isi, 1):
                c = catatan(r[ix["catatan"]])
                semua.append([sumber, v, no, r[ix["kode_metrik"]], int(r[ix["nomor_pengulangan"]]),
                              r[ix["waktu"]], r[ix["jumlah_berkas_pasien"]], c.get("sesi"), c.get("sel"),
                              c.get("kondisi") == "pertama", c])

    # Pengecualian: dibaca dari berkas aturan, lalu dibandingkan dengan dokumen
    _, aturan, _ = baca(UKUR / "pengecualian_data.csv")
    kedudukan, tumpang = {}, []
    for kel, berkas, kode, sesi, jbp, jml, pem, w1, w2 in (a[:9] for a in aturan):
        sumber, vv = berkas.split("/")[-2], int(berkas[-5])
        pilih = [r for r in semua if r[0] == sumber and r[1] == vv and r[3] in kode.split("|")
                 and r[7] == sesi and r[6] in jbp.split("|")]
        n_pem = sum(r[9] for r in pilih)
        waktu = sorted(r[5] for r in pilih) or ["-"]
        cocok(f"pengecualian {kel} {sumber}/varian{vv}",
              (len(pilih), n_pem) == (int(jml), int(pem)) == DOK_PENGECUALIAN[(kel, sumber, vv)]
              and (waktu[0], waktu[-1]) == (w1, w2), f"{len(pilih)} baris, {n_pem} pemanasan")
        for r in pilih:
            kunci = (r[0], r[1], r[2])
            if kunci in kedudukan:
                tumpang.append(kunci)
            kedudukan[kunci] = kel
    cocok("tidak ada baris terpilih dua kelompok pengecualian", not tumpang, str(tumpang[:3]))
    for r in semua:
        r.append(kedudukan.get((r[0], r[1], r[2]), "pendukung" if r[0] == "osaka" else "resmi"))

    resmi = [r for r in semua if r[11] == "resmi"]
    cocok("D7 resmi hanya dari sepolia-d7", {r[0] for r in resmi if r[3] == "D7"} == {"sepolia-d7"})
    cocok("sepolia-d7 resmi hanya D7", {r[3] for r in resmi if r[0] == "sepolia-d7"} == {"D7"})
    cocok("tidak ada baris resmi sesi 8 selain D7", not [r for r in resmi if r[7] == "8" and r[3] != "D7"])
    cocok("baris sepolia sesi 8 tidak ada", not [r for r in semua if r[0] == "sepolia" and r[7] == "8"])

    # Kelompok, dihitung ulang
    kel_hitung = {}
    for r in semua:
        kel_hitung.setdefault((r[0], str(r[1]), r[3], r[8], r[11]), []).append(r)
    for v in (1, 2, 3):
        n = len({(r[3], r[8]) for r in semua if r[0] == "sepolia" and r[1] == v})
        cocok(f"kelompok sepolia/varian{v} sebelum", n == DOK_KELOMPOK_SEPOLIA[v], str(n))
    rusak = []
    for k, d in kel_hitung.items():
        if k[4] not in ("resmi", "pendukung"):
            continue
        ul = sorted(r[4] for r in d if not r[9])
        pm = [r[4] for r in d if r[9]]
        if pm != [0] or ul != list(range(1, DOK_ULANGAN.get(k[2], 30) + 1)):
            rusak.append(k)
    cocok("setiap kelompok resmi/pendukung: 1 pemanasan + 30 ulangan (D2 10)", not rusak, str(rusak[:3]))

    # Keluaran AN1: an1_kelompok.csv harus sama persis dengan hitungan ulang
    k_an1 = baca(KELUAR / "an1_kelompok.csv")[1]
    harap = set()
    for (s, v, kode, sel, ked), d in kel_hitung.items():
        ul = sorted(r[4] for r in d if not r[9])
        sesi = "|".join(sorted({r[7] for r in d}, key=int))
        harap.add((s, v, kode, sel, ked, str(len(d)), str(sum(r[9] for r in d)), str(len(ul)),
                   ringkas_nomor(ul), sesi))
    dapat = {tuple(r) for r in k_an1}
    cocok("an1_kelompok.csv = hitung ulang", dapat == harap and len(k_an1) == len(harap),
          f"{len(k_an1)} baris AN1, {len(harap)} hitung ulang, beda {len(dapat ^ harap)}")

    # an1_masukan.csv: ukuran, baris, SHA-256 dihitung ulang
    m_an1 = baca(KELUAR / "an1_masukan.csv")[1]
    beda = []
    for rel, bita, nb, sha in m_an1:
        p = SISTEM.joinpath(*rel.split("/"))
        nyata = (str(p.stat().st_size), str(baca(p)[2] - 1), sha_lf(p))
        if nyata != (bita, nb, sha):
            beda.append(rel)
    cocok("an1_masukan.csv = hitung ulang (12 berkas)", len(m_an1) == 12 and not beda, str(beda))

    # an1_pemeriksaan.csv: semua sesuai, dan angka kunci sama dengan hitung ulang
    pr = {r[0]: r for r in baca(KELUAR / "an1_pemeriksaan.csv")[1]}
    cocok("an1_pemeriksaan.csv semua 'sesuai'", all(r[4] == "sesuai" and r[2] == r[3] for r in pr.values()),
          f"{len(pr)} butir")
    for s in ("sepolia", "sepolia-d7", "osaka"):
        for v in (1, 2, 3):
            rel = f"results/pengukuran/{s}/varian{v}.csv"
            pakai = [r for r in semua if r[0] == s and r[1] == v and r[11] in ("resmi", "pendukung")]
            nilai = {f"baris:{rel}": len([r for r in semua if r[0] == s and r[1] == v]),
                     f"baris_sesudah:{rel}": len(pakai),
                     f"kelompok_sesudah:{rel}": len({(r[3], r[8]) for r in pakai}),
                     f"kelompok_sebelum:{rel}": len({(r[3], r[8]) for r in semua if r[0] == s and r[1] == v})}
            for butir, n in nilai.items():
                cocok(f"angka {butir}", butir in pr and pr[butir][3] == str(n), f"{n}")
            kode = set(pr.get(f"kode_sesudah:{rel}", ["", "", "", ""])[3].split())
            cocok(f"kode_sesudah {s}/varian{v}", kode == {r[3] for r in pakai})
    d7 = len([r for r in resmi if r[3] == "D7"])
    cocok("angka d7_resmi:baris", pr.get("d7_resmi:baris", [""] * 4)[3] == str(d7), str(d7))

    # Koreksi label koneksi dan dibuang.csv
    _, koreksi, _ = baca(UKUR / "koreksi_koneksi.csv")
    for r in koreksi:
        d = [x for x in semua if x[0] != "osaka" and x[7] == r[0]]
        cocok(f"koreksi sesi {r[0]}", str(len(d)) == r[7] and {x[10].get("koneksi") for x in d} <= {r[2]},
              f"{len(d)} baris")
    _, dibuang, _ = baca(UKUR / "sepolia" / "dibuang.csv")
    w, sesi, var, sel, nomor, sebab, h = dibuang[0][:7]
    tx = {r[10].get("tx") for r in semua if r[0] == "sepolia" and r[1] == int(var)}
    ganti = [r for r in resmi if r[0] == "sepolia" and r[1] == int(var) and r[3] == "D1" and r[8] == sel
             and r[4] == int(nomor)]
    cocok("dibuang: 1 baris, hash tidak di data, pengganti ada",
          len(dibuang) == 1 and h not in tx and len(ganti) == 1, f"{var} {sel} nomor {nomor}")

    salah = [t for t in temuan if not t[1]]
    for nama, ok, ket in temuan:
        if not ok or nama.startswith(("sha256", "baris ", "pengecualian", "an1_", "kelompok sepolia")):
            print(f"  {'COCOK' if ok else 'TIDAK COCOK':<11} {nama}  {ket}".rstrip())
    print(f"Ringkasan: {len(temuan)} pemeriksaan, {len(temuan) - len(salah)} cocok, {len(salah)} tidak cocok")
    print("PEMERIKSA AN1: COCOK" if not salah else "PEMERIKSA AN1: TIDAK COCOK")
    return 0 if not salah else 1


if __name__ == "__main__":
    sys.exit(main())
