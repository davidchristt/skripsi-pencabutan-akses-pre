# -*- coding: utf-8 -*-
r"""Pemeriksa AN6 (langkah 7.3, Tahap 7; K41).

Ditulis terpisah dari analisis/an6.py dan tidak mengimpornya (juga tidak mengimpor an1 atau an2).
Membaca ulang berkas mentah di results/audit/ dan results/skenario/, lalu mencocokkan:
1. masukan: daftar berkas dan sidik di an6_masukan.csv sama dengan berkas di disk;
2. M7: jumlah per perangkat dan skala dari CSV M7 dan laporan mentah; acuan Laporan Tahap 4
   bagian 3 dan Laporan Tahap 6 bagian 6 (semua 0);
3. Mythril: cakupan kode terpasang, dipilih dengan aturan lain (kode dengan cabang terbanyak);
   acuan Laporan Tahap 4 bagian 3 (V1) dan Catatan Keputusan versi 52 (V2, V3);
4. Echidna: ringkasan kedua jalan dan keterulangan; acuan Laporan Tahap 4 bagian 3 dan Catatan
   Pengerjaan Tahap 6 bagian 9.8 (jalan resmi laptop);
5. skenario: hasil M1/M8 dari CSV, tiga jalan lokal, baris bukti di log; ekspektasi bagian 2,
   K26, K34; acuan Laporan Tahap 4 bagian 2 dan Laporan Tahap 5 bagian 3.2;
6. STRIDE: teks Tabel 3.1 apa adanya (hal. 61-62), dua baris revisi Tabel 3.1 (R34) menurut K42
   keputusan pertama sesudah baris Tampering, status T8, hasil per varian;
7. an6_tabel.md: baris tabel dan butir wajib; an6_pemeriksaan.csv tanpa TIDAK SESUAI; format
   keluaran CRLF dan UTF-8.
Hanya membaca. Pustaka bawaan; Python 3.10 sampai 3.13.

    python3 analisis/pemeriksa/periksa_an6.py       (VM atau sandbox)
    py -3.12 analisis\pemeriksa\periksa_an6.py      (laptop)
"""
import csv
import hashlib
import io
import json
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

SISTEM = Path(__file__).resolve().parents[2]
HASIL = SISTEM / "results" / "analisis"
AUDIT = SISTEM / "results" / "audit"
SKEN = SISTEM / "results" / "skenario"
V = ("1", "2", "3")
KONTRAK = {"1": "VarianStatis", "2": "VarianRotasiKunci", "3": "VarianPRE"}
KELUARAN = ("an6_masukan.csv", "an6_m7.csv", "an6_mythril.csv", "an6_echidna.csv", "an6_keterulangan.csv",
            "an6_skenario.csv", "an6_stride.csv", "an6_pemeriksaan.csv", "an6_tabel.md")

# acuan dari dokumen (bukan dari an6.py)
ACUAN_MYTHRIL = {  # persen instruksi (1 desimal), cabang, detik 95% (dibulatkan)
    "1": ("70,1", "147/164", 170),  # Laporan Tahap 4 bagian 3
    "2": ("67,4", "153/170", 189),  # Catatan Keputusan versi 52; Catatan Tahap 6 bagian 9.10
    "3": ("65,9", "123/138", 44)}
ACUAN_ECHIDNA = {  # (panggilan, instruksi unik, korpus) per (varian, jalan)
    ("1", 1): (100178, 8532, 5), ("1", 2): (100178, 8532, 5),  # Laporan Tahap 4 bagian 3
    ("2", 1): (100147, 9587, 5), ("2", 2): (100220, 9587, 5),  # Catatan Tahap 6 bagian 9.8
    ("3", 1): (100228, 6386, 4), ("3", 2): (100234, 6386, 5)}
ACUAN_KORPUS_V3 = (["90399058720865144.txt"], ["5012485044697160170.txt", "6290984122398232676.txt"], 3)
HARAPAN = {  # bagian 2 (S1-S2), K26 dan Laporan Tahap 3 (V1 S3-S6), K34 dan Laporan Tahap 5 (V2-V3)
    "1": {"S1a": "berhasil", "S1b": "berhasil", "S2": "berhasil", "S3": "berhasil", "S4": "gagal",
          "S5": "gagal", "S6": "tidak berlaku"},
    "2": {"S1a": "berhasil", "S1b": "berhasil", "S2": "gagal", "S3": "berhasil", "S4": "gagal",
          "S5": "gagal", "S6": "tidak berlaku"},
    "3": {"S1a": "berhasil", "S1b": "berhasil", "S2": "gagal", "S2-sub": "gagal", "S2-proxy": "gagal",
          "S3": "berhasil", "S4": "gagal", "S5": "gagal", "S6": "tidak berlaku"}}
T31 = [  # Tabel 3.1, dibaca dari gambar halaman 61-62
    ["Spoofing", "Pihak tidak berwenang menyamar sebagai pemilik data untuk memberikan izin akses",
     "Smart contract, aplikasi klien", "Keabsahan pemberi izin"],
    ["Tampering", "Perubahan isi berkas rekam medis pada penyimpanan maupun saat pertukaran", "IPFS, aplikasi klien",
     "Integritas data"],
    ["Repudiation", "Penyangkalan atas aktivitas akses maupun perubahan izin yang telah dilakukan", "Smart contract",
     "Keterlacakan aktivitas"],
    ["Information disclosure", "Pembacaan isi rekam medis oleh pihak yang izinnya telah dicabut",
     "Layanan enkripsi dan pengelolaan kunci", "Kerahasiaan rekam medis"],
    ["Denial of service", "Berkas rekam medis tidak dapat diakses karena ketidaktersediaan simpul penyimpan", "IPFS",
     "Ketersediaan data"],
    ["Elevation of privilege", "Penerima izin memperoleh kewenangan meneruskan izin kepada pihak lain",
     "Smart contract", "Keabsahan pemberi izin"]]
TANDA_R34 = "[revisi Tabel 3.1 (R34)]"
R34 = [  # K42 keputusan pertama (Catatan Keputusan versi 63): deskripsi disalin dari K42; kategori, komponen, dan
    # properti menurut K42 dengan huruf awal seperti Tabel 3.1; kolom terakhir skenario pengujinya
    ["Tampering", "Penyalipan urutan transaksi sehingga transaksi pihak yang izinnya sedang dicabut tereksekusi "
     "sebelum transaksi pencabutan", "Smart contract", "Integritas data (catatan izin dan riwayat versi)", "S3"],
    ["Tampering", "Pemanggilan ulang fungsi sebelum pemanggilan sebelumnya selesai sehingga keadaan kontrak menjadi "
     "tidak konsisten", "Smart contract", "Integritas data (catatan izin dan riwayat versi)", "S6"]]
KRITERIA_32 = {"S3": "Transaksi penyerang tereksekusi sebelum pencabutan",  # Tabel 3.2 hal. 72
               "S4": "Pihak selain pemilik data berhasil memberikan izin",
               "S5": "Transaksi lama berhasil dieksekusi ulang", "S6": "Fungsi berhasil dipanggil ulang sebelum selesai"}
temuan = []


def cocok(nama, ok, ket=""):
    temuan.append((nama, bool(ok), ket))


def tabel(nama):
    return list(csv.DictReader(io.StringIO((HASIL / nama).read_text(encoding="utf-8"), newline="")))


def mentah(p):
    return list(csv.DictReader(io.StringIO(p.read_text(encoding="utf-8"), newline="")))


def id_angka(x, d=0):
    q = Decimal(str(x)).quantize(Decimal(1).scaleb(-d), rounding=ROUND_HALF_UP)
    return f"{q:,.{d}f}".replace(",", "_").replace(".", ",").replace("_", ".")


def sidik_lf(p):
    return hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def catatan(teks):
    return dict(x.split("=", 1) for x in teks.split(";") if x)


# ---------------------------------------------------------------- 1. masukan
def periksa_masukan():
    harap = []
    for v in V:
        a = AUDIT / f"varian{v}"
        harap += [a / f"audit_varian{v}_m7.csv", a / f"audit_varian{v}_penelaahan.csv", a / "echidna_jalan1.txt",
                  a / "echidna_jalan2.txt", a / f"mythril_varian{v}.json", a / f"slither_varian{v}.json"]
        for j in (1, 2):
            harap += [f for f in (a / f"echidna_jalan{j}" / "coverage").iterdir() if f.is_file()]
            harap += [f for f in (a / f"echidna_jalan{j}").iterdir() if f.is_file() and f.name.startswith("covered.")]
        s = SKEN / f"varian{v}"
        harap += [s / "sepolia" / f"skenario_varian{v}_sepolia_jalan1{x}" for x in (".csv", "_log.txt")]
        harap += [s / "hardhat-lokal" / f"skenario_varian{v}_hardhat-lokal_jalan{j}{x}" for j in (1, 2, 3)
                  for x in (".csv", "_log.txt")]
    disk = {f.relative_to(SISTEM).as_posix(): (f.stat().st_size, sidik_lf(f)) for f in harap}
    tercatat = {r["berkas"]: (int(r["bita"]), r["sha256_isi_lf"]) for r in tabel("an6_masukan.csv")}
    cocok("masukan: berkas yang dibaca an6 = berkas yang seharusnya", sorted(disk) == sorted(tercatat),
          f"lebih {sorted(set(tercatat) - set(disk))[:3]} kurang {sorted(set(disk) - set(tercatat))[:3]}")
    beda = [k for k in disk if tercatat.get(k) != disk[k]]
    cocok(f"masukan: bita dan SHA-256 ({len(disk)} berkas) sama dengan disk", not beda, str(beda[:3]))


# ---------------------------------------------------------------- 2. M7
def periksa_m7(echidna):
    peta = {"high": "tinggi", "medium": "sedang", "low": "rendah", "informational": "informasional",
            "optimization": "informasional", "properti_dilanggar": "tinggi"}
    hitung, salah = {}, []
    for v in V:
        baris = mentah(AUDIT / f"varian{v}" / f"audit_varian{v}_m7.csv")
        if len(baris) != 18:
            salah.append(f"V{v}: {len(baris)} baris")
        for r in baris:
            c = catatan(r["catatan"])
            if r["kode_metrik"] != "M7" or peta.get(c["tingkat"]) != c["skala"]:
                salah.append(f"V{v}: {r['catatan']}")
            k = (v, c["perangkat"], c["skala"], c["status"])
            hitung[k] = hitung.get(k, 0) + int(r["nilai"])
            for st in ("mentah", "terkonfirmasi"):
                kj = (v, "jumlah", c["skala"], st)
                hitung.setdefault(kj, 0)
            hitung[(v, "jumlah", c["skala"], c["status"])] += int(r["nilai"])
        sl = json.loads((AUDIT / f"varian{v}" / f"slither_varian{v}.json").read_text(encoding="utf-8"))
        my = json.loads((AUDIT / f"varian{v}" / f"mythril_varian{v}.json").read_text(encoding="utf-8"))
        telaah = mentah(AUDIT / f"varian{v}" / f"audit_varian{v}_penelaahan.csv")
        n_sl, n_my = len(sl["results"].get("detectors", [])), len(my[0]["issues"])
        n_ec = sum(1 for s in echidna[(v, 1)]["prop"].values() if s != "passing")
        cocok(f"M7 V{v}: laporan mentah Slither {n_sl}, Mythril {n_my}, Echidna dilanggar {n_ec}, penelaahan "
              f"{len(telaah)} = jumlah mentah M7",
              n_sl + n_my + n_ec == len(telaah) == sum(n for k, n in hitung.items()
                                                       if k[0] == v and k[1] != "jumlah" and k[3] == "mentah"))
    hasil = {(r["varian"], r["perangkat"], r["skala"]): (int(r["terkonfirmasi"]), int(r["mentah"]))
             for r in tabel("an6_m7.csv")}
    harap = {(v, a, s): (hitung[(v, a, s, "terkonfirmasi")], hitung[(v, a, s, "mentah")])
             for (v, a, s, st) in hitung if st == "mentah"}
    cocok("M7: an6_m7.csv = hitungan ulang dari CSV M7 (36 sel)", hasil == harap and len(hasil) == 36 and not salah,
          str(salah[:3]))
    cocok("M7: acuan Laporan Tahap 4 dan 6 (semua sel 0 terkonfirmasi, 0 mentah)",
          all(x == (0, 0) for x in hasil.values()))
    return harap


# ---------------------------------------------------------------- 3. Mythril
def periksa_mythril():
    hasil = {(r["varian"], r["kode"]): r for r in tabel("an6_mythril.csv")}
    baris_md = {}
    for v in V:
        o = json.loads((AUDIT / f"varian{v}" / f"mythril_varian{v}.json").read_text(encoding="utf-8"))[0]
        cak = o["meta"]["mythril_execution_info"]["coverage"]
        akhir = {}
        for c in cak:
            akhir[c["code_hash"]] = c
        terpasang = max(akhir.values(), key=lambda c: c["total_branches"])
        seri = [c for c in cak if c["code_hash"] == terpasang["code_hash"]]
        batas = 0.95 * terpasang["instructions_covered"]
        t95 = min(c["time_elapsed"] for c in seri if c["instructions_covered"] >= batas) / 1e9
        r = hasil[(v, "terpasang")]
        sama = (int(r["instruksi_tercakup"]), int(r["instruksi_total"]), int(r["cabang_tercakup"]),
                int(r["cabang_total"])) == (terpasang["instructions_covered"], terpasang["total_instructions"],
                                            terpasang["branches_covered"], terpasang["total_branches"])
        sama = sama and abs(float(r["detik_95persen_instruksi"]) - t95) < 1e-6 and int(r["temuan"]) == len(o["issues"])
        sama = sama and abs(float(r["durasi_analisis_s"]) - o["meta"]["mythril_execution_info"]["analysis_duration"] / 1e9) < 1e-6
        pi = id_angka(100 * terpasang["instructions_covered"] / terpasang["total_instructions"], 1)
        pc = id_angka(100 * terpasang["branches_covered"] / terpasang["total_branches"], 1)
        acuan = (pi, f"{terpasang['branches_covered']}/{terpasang['total_branches']}", round(t95))
        cocok(f"Mythril V{v}: kode terpasang sama dengan hitungan ulang; acuan dokumen {ACUAN_MYTHRIL[v]}",
              sama and acuan == ACUAN_MYTHRIL[v], f"{acuan}")
        baris_md[v] = (f"| Varian {v} | `{KONTRAK[v]}` | {pi}% ({id_angka(terpasang['instructions_covered'])}/"
                       f"{id_angka(terpasang['total_instructions'])}) | {pc}% ({terpasang['branches_covered']}/"
                       f"{terpasang['total_branches']}) | {id_angka(t95)} s | "
                       f"{id_angka(o['meta']['mythril_execution_info']['analysis_duration'] / 1e9, 1)} s | "
                       f"{len(o['issues'])} |")
    return baris_md


# ---------------------------------------------------------------- 4. Echidna
def baca_echidna(v, j):
    hasil = {"prop": {}, "angka": {}}
    for b in (AUDIT / f"varian{v}" / f"echidna_jalan{j}.txt").read_text(encoding="utf-8").splitlines():
        kiri, _, kanan = b.partition(": ")
        if kiri.startswith("echidna_I") and kanan:
            hasil["prop"][kiri[8:10]] = kanan.split("!")[0]
        elif kiri in ("Total calls", "Unique instructions", "Corpus size", "Seed"):
            hasil["angka"][kiri] = int(kanan)
    folder = AUDIT / f"varian{v}" / f"echidna_jalan{j}"
    hasil["korpus"] = {f.name: f.read_bytes() for f in (folder / "coverage").iterdir() if f.is_file()}
    hasil["laporan"] = {f.suffix: f.read_bytes() for f in folder.iterdir() if f.name.startswith("covered.")}
    return hasil


def periksa_echidna(e):
    tabel_e = {(r["varian"], int(r["jalan"])): r for r in tabel("an6_echidna.csv")}
    for (v, j), (panggil, instr, korpus) in sorted(ACUAN_ECHIDNA.items()):
        x, r = e[(v, j)], tabel_e[(v, j)]
        ok = (sorted(x["prop"]) == ["I1", "I2", "I3", "I4", "I5"] and all(s == "passing" for s in x["prop"].values())
              and (x["angka"]["Total calls"], x["angka"]["Unique instructions"], x["angka"]["Corpus size"],
                   len(x["korpus"])) == (panggil, instr, korpus, korpus) and x["angka"]["Seed"] == 1
              and [r[f"I{i}"] for i in range(1, 6)] == ["lulus"] * 5
              and (int(r["panggilan"]), int(r["instruksi_unik"]), int(r["korpus"])) == (panggil, instr, korpus))
        cocok(f"Echidna V{v} jalan {j}: I1-I5 lulus, {panggil} panggilan, {instr} instruksi, korpus {korpus} "
              f"(acuan dokumen = berkas = an6_echidna.csv)", ok)
    ulang = {(r["varian"], r["butir"]): r for r in tabel("an6_keterulangan.csv")}
    for v in V:
        a, b = e[(v, 1)], e[(v, 2)]
        sama_isi = sorted(n for n in a["korpus"] if b["korpus"].get(n) == a["korpus"][n])
        hanya1, hanya2 = sorted(set(a["korpus"]) - set(b["korpus"])), sorted(set(b["korpus"]) - set(a["korpus"]))
        if v == "3":
            ok_acuan = (hanya1, hanya2, len(sama_isi)) == ACUAN_KORPUS_V3
        else:
            ok_acuan = not hanya1 and not hanya2 and len(sama_isi) == len(a["korpus"])
        html_a = a["laporan"][".html"].decode("utf-8").split("\n")
        html_b = b["laporan"][".html"].decode("utf-8").split("\n")
        beda = [i for i in range(min(len(html_a), len(html_b))) if html_a[i] != html_b[i]]
        jam = len(html_a) == len(html_b) and len(beda) == 1 and "Report generated by" in html_a[beda[0]]
        laporan_sama = a["laporan"][".txt"] == b["laporan"][".txt"] and a["laporan"][".lcov"] == b["laporan"][".lcov"]
        u = {k[1]: r for k, r in ulang.items() if k[0] == v}
        ok_tabel = (u["korpus"]["sama"] == ("ya" if not hanya1 and not hanya2 else "tidak")
                    and u["txt"]["sama"] == u["lcov"]["sama"] == "ya" and u["html"]["sama"] == "ya"
                    and u["panggilan"]["sama"] == ("ya" if a["angka"]["Total calls"] == b["angka"]["Total calls"] else "tidak")
                    and u["hasil"]["sama"] == u["instruksi"]["sama"] == "ya")
        cocok(f"Echidna V{v} keterulangan: korpus (acuan {'9.8' if v != '1' else 'Tahap 4'}), laporan .txt/.lcov "
              f"identik, .html hanya baris jam, an6_keterulangan.csv sesuai", ok_acuan and laporan_sama and jam and ok_tabel,
              f"{hanya1} {hanya2} {len(sama_isi)} {laporan_sama} {jam}")


# ---------------------------------------------------------------- 5. skenario
def periksa_skenario():
    nilai = {}
    for v in V:
        s = SKEN / f"varian{v}"
        resmi = mentah(s / "sepolia" / f"skenario_varian{v}_sepolia_jalan1.csv")
        lokal = [mentah(s / "hardhat-lokal" / f"skenario_varian{v}_hardhat-lokal_jalan{j}.csv") for j in (1, 2, 3)]
        bersih = [sorted(tuple(v2 for k2, v2 in r.items() if k2 not in ("waktu", "nomor_pengulangan")) for r in d)
                  for d in lokal]
        cocok(f"Skenario V{v}: tiga jalan lokal identik di luar waktu dan nomor_pengulangan; nomor = jalan",
              bersih[0] == bersih[1] == bersih[2] and all({r["nomor_pengulangan"] for r in d} == {str(j)}
                                                           for j, d in zip((1, 2, 3), lokal)))
        n = {}
        for r in resmi:
            sk = catatan(r["catatan"])["skenario"]
            n.setdefault(sk, set()).add((r["kode_metrik"], r["nilai"]))
        lok = {}
        for r in lokal[0]:
            c = catatan(r["catatan"])
            lok.setdefault(c["skenario"], set()).add((r["kode_metrik"], r["nilai"]))
            if c["skenario"] == "S4":
                nilai[(v, "S4:percobaan")] = c["percobaan"]
            if c["skenario"] == "S5":
                nilai[(v, "S5:lapisan")] = c.get("lapisan")
        ok = all(len({x for _, x in n[sk]}) == 1 and {k for k, _ in n[sk]} == {"M1", "M8"} and lok[sk] == n[sk]
                 for sk in n)
        ok = ok and all(lok[sk] == {("M8", HARAPAN[v][sk])} for sk in ("S3", "S4", "S5")) and "S6" not in lok \
            and "S6" not in n
        cocok(f"Skenario V{v}: Sepolia M1 = M8, lokal S1-S2 = Sepolia, S3-S5 hanya M8, S6 tanpa baris", ok)
        for sk, isi in n.items():
            nilai[(v, sk)] = next(iter(isi))[1]
        for sk in ("S3", "S4", "S5"):
            nilai[(v, sk)] = next(iter(lok[sk]))[1]
        nilai[(v, "S6")] = "tidak berlaku"
        log_s = (s / "sepolia" / f"skenario_varian{v}_sepolia_jalan1_log.txt").read_text(encoding="utf-8")
        frasa = [f"{sk}: serangan {nilai[(v, sk)].upper()} —" for sk in n]
        frasa += ["identik=true"] + (["422 VerifikasiCfragGagal", "403 IzinTidakAktif"] if v == "3" else [])
        cocok(f"Skenario V{v}: log Sepolia memuat baris bukti setiap S1-S2", all(f in log_s for f in frasa),
              str([f for f in frasa if f not in log_s]))
        for j in (1, 2, 3):
            log_l = (s / "hardhat-lokal" / f"skenario_varian{v}_hardhat-lokal_jalan{j}_log.txt").read_text(encoding="utf-8")
            frasa = ["S3: serangan BERHASIL —", "ditolak BukanPenulis", "S4: serangan GAGAL —",
                     "catatan izin pasien tidak berubah", "Nonce too low", "ditolak di lapisan protokol",
                     f"S6: kode {KONTRAK[v]} yang terpasang", "tidak memuat CREATE, CALL, CALLCODE, DELEGATECALL, "
                     "CREATE2, STATICCALL, SELFDESTRUCT", "S6 tidak berlaku, tanpa baris M8"]
            cocok(f"Skenario V{v} jalan lokal {j}: log memuat bukti S3-S6", all(f in log_l for f in frasa) and
                  "catatan izin pasien berubah: ya" not in log_l, str([f for f in frasa if f not in log_l]))
    hasil = {(r["varian"], r["skenario"]): r for r in tabel("an6_skenario.csv")}
    salah = []
    for v in V:
        for sk, h in HARAPAN[v].items():
            r = hasil.get((v, sk))
            if r is None or (r["hasil"], r["ekspektasi"], r["sesuai"]) != (nilai[(v, sk)], h, "ya" if nilai[(v, sk)] == h else "tidak"):
                salah.append((v, sk))
    cocok("Skenario: an6_skenario.csv (23 baris) = hitungan ulang; ekspektasi bagian 2, K26, K34", not salah
          and len(hasil) == 23, str(salah))
    cocok("Skenario: semua hasil sesuai ekspektasi (acuan Laporan Tahap 4 bagian 2; Catatan Keputusan versi 54)",
          all(nilai[(v, sk)] == h for v in V for sk, h in HARAPAN[v].items()))
    cocok("Skenario: S4 percobaan 6/6/3 (K38 kedua); S5 lapisan protokol (K26); kolom lapisan an6",
          [nilai[(v, "S4:percobaan")] for v in V] == ["6", "6", "3"] and all(nilai[(v, "S5:lapisan")] == "protokol"
                                                                            for v in V)
          and all(hasil[(v, "S4")]["lapisan"] == "kontrak" and hasil[(v, "S5")]["lapisan"] == "protokol" for v in V))
    berubah = sorted({sk for v in ("2", "3") for sk in HARAPAN["1"] if nilai[(v, sk)] != nilai[("1", sk)]})
    cocok("Skenario: hanya S2 yang berubah dari V1 ke V2/V3", berubah == ["S2"] and
          sorted(k for k, r in hasil.items() if r["berubah_dari_v1"] == "ya") == [("2", "S2"), ("3", "S2")], str(berubah))
    return nilai


# ---------------------------------------------------------------- 6. STRIDE
def periksa_stride(nilai, e):
    st = [list(r.values()) for r in tabel("an6_stride.csv")]
    asli = [r for r in st if not r[0].endswith(TANDA_R34)]
    revisi = [r for r in st if r[0].endswith(TANDA_R34)]
    i_t = [r[0] for r in st].index("Tampering")
    bersih = [[x[:-len(TANDA_R34) - 1] if x.endswith(" " + TANDA_R34) else None for x in r[:4]] + [r[4]]
              for r in revisi]
    cocok("STRIDE: enam baris Tabel 3.1 apa adanya; dua baris R34 (K42 pertama) tepat sesudah Tampering, keempat "
          "kolomnya bertanda",
          len(st) == 8 and [r[:4] for r in asli] == T31 and st[i_t + 1:i_t + 3] == revisi and bersih == R34,
          str(bersih))
    status = {r[0]: r[8] for r in asli}
    luar = ("Tampering", "Repudiation", "Denial of service")
    cocok("STRIDE: kategori tanpa pengujian ditandai di luar lingkup (T8); yang lain diuji; S3 tidak ditangani di "
          "kode (K34 ketiga); S6 tidak berlaku dengan tiga bukti",
          all(status[k] == "Di luar lingkup" and st[[r[0] for r in st].index(k)][4] == "—" for k in luar)
          and all(status[k].startswith("Diuji") for k in status if k not in luar)
          and [r[8] for r in revisi] == ["Diuji; tidak ditangani di kode (K34 keputusan ketiga)",
                                         "Tidak berlaku, dengan tiga bukti (K26; K28 keputusan kedua)"]
          and "nomor 6" in revisi[0][9] and "tiga bukti" in revisi[1][9].lower(), str(status))
    salah = []
    for r in st:
        for i, v in enumerate(V):
            for butir in ([] if r[5 + i] == "—" else r[5 + i].split("; ")):
                kode, hasil = butir.split(" ", 1)
                hasil = hasil.replace(" (protokol)", "")
                if kode.startswith("I"):
                    ok = e[(v, 1)]["prop"][kode] == "passing" and hasil == "lulus"
                else:
                    ok = nilai[(v, kode)] == hasil
                if not ok:
                    salah.append((r[0], v, butir))
    cocok("STRIDE: hasil per varian sama dengan hasil skenario dan Echidna", not salah, str(salah[:3]))


# ---------------------------------------------------------------- 7. md dan format
def periksa_md(m7, baris_mythril, nilai, e):
    md = (HASIL / "an6_tabel.md").read_text(encoding="utf-8")
    baris = md.split("\n")
    judul = [b for b in baris if b.startswith("#")]
    cocok("md: urutan judul bagian", [j.split(" ")[1] for j in judul[1:]] ==
          ["1.", "1.1", "1.2", "1.3", "2.", "3.", "4.", "5."], str(judul))
    nama = {"slither": "Slither", "mythril": "Mythril", "echidna": "Echidna", "jumlah": "Jumlah"}
    harap = []
    for v in V:
        for a in ("slither", "mythril", "echidna", "jumlah"):
            sel = [f"{m7[(v, a, s)][0]} ({m7[(v, a, s)][1]})" if (v, a, s) in m7 else "–"
                   for s in ("tinggi", "sedang", "rendah", "informasional")]
            harap.append(f"| Varian {v} | {nama[a]} | " + " | ".join(sel) + " |")
    harap += list(baris_mythril.values())
    harap.append("| Panggilan | | " + " | ".join(id_angka(e[(v, 1)]["angka"]["Total calls"]) for v in V) + " |")
    harap.append("| Panggilan | " + " | ".join(
        f"{id_angka(e[(v, 1)]['angka']['Total calls'])} / {id_angka(e[(v, 2)]['angka']['Total calls'])}" +
        ("" if e[(v, 1)]["angka"]["Total calls"] == e[(v, 2)]["angka"]["Total calls"] else " (berbeda)") for v in V) + " |")
    kurang = [h for h in harap if h not in baris]
    cocok(f"md: {len(harap)} baris tabel M7, Mythril, Echidna sama dengan hitungan ulang", not kurang, str(kurang[:2]))
    awal = []
    for sk in ("S1a", "S1b", "S2", "S2-sub", "S2-proxy", "S3", "S4", "S5", "S6"):
        isi = [f"{nilai[(v, sk)]} / {HARAPAN[v][sk]}" if sk in HARAPAN[v] else "—" for v in V]
        n = sum(1 for v in V if sk in HARAPAN[v])
        awal.append((f"| {sk} | ", " | " + " | ".join(isi) + f" | {n}/{n} | "))
    for sk in ("S3", "S4", "S5", "S6"):
        hasil3 = " / ".join(nilai[(v, sk)] for v in V)
        awal.append((f"| {sk} | ", f" | {KRITERIA_32[sk]} | "))
        awal.append((f"| {sk} | ", f" | {hasil3} | "))
    kurang = [a for a in awal if not any(b.startswith(a[0]) and a[1] in b for b in baris)]
    cocok("md: matriks M1/M8 sebelum-sesudah dan tabel M8 S3-S6 sesuai hitungan ulang", not kurang, str(kurang[:2]))
    kurang = [r for r in T31 if not any(b.startswith(f"| *{r[0]}* | {r[1]} | ") for b in baris)]
    kurang += [r for r in R34 if not any(b.startswith(
        f"| *{r[0]}* {TANDA_R34} | {r[1]} {TANDA_R34} | *{r[2]}* {TANDA_R34} | {r[3]} {TANDA_R34} | {r[4]} | ")
        for b in baris)]
    cocok("md: enam baris STRIDE dengan teks Tabel 3.1 dan dua baris R34 bertanda; tabel kelas tanpa baris "
          "padanan tidak ada lagi", not kurang and "baris padanan" not in md and "| Kelas serangan |" not in md,
          str(kurang[:1]))
    wajib = ["bukan cacat kode semata", "bukan keberhasilan S4", "bukan bukti kontrak bertahan atas usahanya sendiri",
             "EIP-155 tidak diuji", "bukan hasil mitigasi", "berlaku dalam batas cakupan", "ditandai di luar lingkup",
             "[USULAN]", "[FAKTA, K42 keputusan pertama]", "Sesuai, dengan revisi Tabel 3.1 (R34)",
             "daftar penyimpangan nomor 6", "--filter-paths \"contracts/uji\"", "K29 tambahan versi 52",
             "disampaikan ke pembimbing bersama sistem jadi", "penyesuaian rancangan fungsi yang rentan terhadap "
             "penyalipan urutan transaksi", "*front-running* atas transaksi pemberian izin tidak diuji",
             "Tabel 3.1 tidak memuat *proxy* sebagai komponen (K6)"]
    kurang = [w for w in wajib if w not in md]
    cocok("md: butir wajib K28 kedua, K29, T8, dan jejak rencana ada", not kurang, str(kurang))
    cocok("md: tiga penyimpangan tercatat (S5, S6, perbaikan kode S3)",
          md.count("Menyimpang; disampaikan ke pembimbing bersama sistem jadi") == 2
          and "Menyimpang untuk S3; disampaikan ke pembimbing bersama sistem jadi" in md)


def periksa_format():
    salah = []
    for n in KELUARAN:
        b = (HASIL / n).read_bytes()
        try:
            t = b.decode("utf-8")
        except UnicodeDecodeError:
            salah.append(f"{n}: bukan UTF-8")
            continue
        if b.count(b"\n") != b.count(b"\r\n") or not b.endswith(b"\r\n"):
            salah.append(f"{n}: akhir baris bukan CRLF")
        if any(x != x.rstrip() for x in t.split("\r\n")):
            salah.append(f"{n}: spasi di akhir baris")
    cocok("format: sembilan keluaran UTF-8, CRLF, tanpa spasi di akhir baris", not salah, str(salah))
    p = tabel("an6_pemeriksaan.csv")
    cocok(f"an6_pemeriksaan.csv: {len(p)} butir, semuanya sesuai", p and all(r["status"] == "sesuai" for r in p))


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    print("Pemeriksa AN6 (7.3): cocokkan tabel AN6 dengan berkas mentah dan acuan dokumen")
    periksa_masukan()
    e = {(v, j): baca_echidna(v, j) for v in V for j in (1, 2)}
    m7 = periksa_m7(e)
    baris_mythril = periksa_mythril()
    periksa_echidna(e)
    nilai = periksa_skenario()
    periksa_stride(nilai, e)
    periksa_md(m7, baris_mythril, nilai, e)
    periksa_format()
    salah = [t for t in temuan if not t[1]]
    for nama, ok, ket in temuan:
        print(f"  {'COCOK' if ok else 'TIDAK COCOK':<11} {nama}  {ket if not ok else ''}".rstrip())
    print(f"Ringkasan: {len(temuan)} pemeriksaan, {len(temuan) - len(salah)} cocok, {len(salah)} tidak cocok")
    print("PEMERIKSA AN6: COCOK" if not salah else "PEMERIKSA AN6: TIDAK COCOK")
    return 0 if not salah else 1


if __name__ == "__main__":
    sys.exit(main())
