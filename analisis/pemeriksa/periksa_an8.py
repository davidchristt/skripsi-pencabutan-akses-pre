# -*- coding: utf-8 -*-
r"""Pemeriksa AN8 (langkah 7.5): cocokkan keluaran AN8 dengan sumbernya, ditulis terpisah dari an8.py.

Tidak mengimpor an1 atau an8. Membaca keluaran an8 (an8_kutipan.csv, an8_pasal.csv, an8_pemeriksaan.csv,
an8_tabel.md) dan sumbernya (an6_skenario.csv, an6_m7.csv, an3_selisih.csv, log skenario Sepolia jalan 1,
kode kontrak), lalu menghitung ulang label dan bukti. Kutipan Pasal 11 dan Pasal 16 ayat (2) huruf a
dicocokkan dengan bunyi di Catatan Keputusan versi 61 (butir verifikasi 16). Kutipan U16-U21 dan empat baris
keterbatasan diperiksa menurut K42 keputusan kedua (Catatan Keputusan versi 63). Jalankan dari folder sistem:

    py -3.12 analisis\pemeriksa\periksa_an8.py
"""
import csv
import hashlib
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
AKAR = Path(__file__).resolve().parents[2]
H = AKAR / "results" / "analisis"
LOG = "results/skenario/varian{v}/sepolia/skenario_varian{v}_sepolia_jalan1_log.txt"
ACUAN_SIDIK = {
    "results/analisis/an6_skenario.csv": "3e0922ad8cf4076dd60b56e58d5396725f7d29631637ff59456a5bef24b1dc76",
    "results/analisis/an6_m7.csv": "c08f5a5ea46a2e73c584dd068d3cf9ef809a6d418e1b94b1a610f67b02825b0c",
    "results/analisis/an3_selisih.csv": "f6c1829cb5c75841bfeeaf9aa6c75618e96405da84f40453a4f9ff8c6ca372aa",
    LOG.format(v=1): "f907fd5cac7305d8aa68a47d542db29e07bb3c6669349e617f0aa1953754460c",
    LOG.format(v=2): "3e75e2b07a33f045e1919aca5ccf0c82bc8b0244ab392db2527f2c4a258a5223",
    LOG.format(v=3): "64d70af0c52f33f2d1f466c44665d2861de03fbac4cd27fbf8e22af3647bc4d6",
    "blockchain/contracts/RekamMedisBase.sol": "92b2b1f53a25aaffce784f1b89682152e53fdc6eb3241bd9b8b0f691c1117df6",
    "blockchain/contracts/VarianStatis.sol": "9bfe159e90ebaec89d9b10405d7dbe3025819a00deb0648d48075d03cf30f71a",
    "blockchain/contracts/VarianRotasiKunci.sol": "a6fb664c273348487a0feb9fd54aed77616fdea31d273025166a57cc97740b0c",
    "blockchain/contracts/VarianPRE.sol": "ec2e3244c0ef40893135bcbb593491a1e103389ab02ebe4932d05a3ec916d630",
}
# Halaman menurut Rancangan AN8 (K41 T9) dan K41 tambahan versi 61.
HALAMAN = {"U1": "5", "U2": "6", "U3": "6", "U4": "6", "U5": "8", "U6": "8", "U7": "8", "U8": "9", "U9": "9",
           "U10": "14", "U11": "15–16", "U12": "16", "U13": "16", "U14": "17", "U15": "17",
           # K42 keputusan kedua (hal. 9, 13, 17; Pasal 16 ayat (1) dan Pasal 43 dibaca dari gambar hal. 8 dan 18)
           "U16": "8", "U17": "9", "U18": "13", "U19": "17", "U20": "18", "U21": "18"}
# Bunyi menurut Catatan Keputusan versi 61, butir verifikasi 16.
CK61 = {"U4": "Subjek Data Pribadi berhak menunda atau membatasi pemrosesan Data Pribadi secara proporsional "
              "sesuai dengan tujuan pemrosesan Data Pribadi.",
        "U6": "pengumpulan Data Pribadi dilakukan secara terbatas dan spesifik, sah secara hukum, dan transparan;"}
# Kata kunci isi pokok menurut Rancangan AN8, sebagai pemeriksa kasar ketikan.
POKOK = {"U1": "data dan informasi kesehatan", "U2": "menghapus", "U3": "menarik kembali persetujuan",
         "U7": "menjamin hak Subjek Data Pribadi", "U8": "pengaksesan yang tidak sah",
         "U9": "dapat dibuktikan secara jelas", "U10": "perekaman terhadap seluruh kegiatan pemrosesan",
         "U11": "langkah teknis operasional", "U12": "diakses secara tidak sah",
         "U13": "sistem keamanan", "U14": "menghentikan pemrosesan", "U15": "3 x 24",
         "U16": "transfer, penyebarluasan, atau pengungkapan", "U18": "terbatas dan spesifik, sah secara hukum, dan transparan",
         "U20": "penarikan kembali persetujuan pemrosesan Data Pribadi", "U21": "Penghapusan Data Pribadi"}
# Frasa yang dikutip K42 keputusan kedua (Catatan Keputusan versi 63).
K42 = {"U19": "baik sebagian maupun seluruhnya", "U17": "kecuali ditentukan lain oleh peraturan perundang-undangan"}
# Pemetaan yang disahkan (Rancangan AN8; K41 keputusan ketiga), dengan ketentuan Pasal 16 ayat (2) dipecah.
PETA = {"P4": ("Pasal 4 ayat (2) huruf a", "U1", "justifikasi"), "P8": ("Pasal 8", "U2", "keterbatasan"),
        "P9": ("Pasal 9", "U3", "kemampuan"), "P11": ("Pasal 11", "U4", "keterbatasan"),
        "P16a": ("Pasal 16 ayat (2) huruf a", "U5 U6", "keterbatasan"),
        "P16c": ("Pasal 16 ayat (2) huruf c", "U5 U7", "kemampuan"),
        "P16e": ("Pasal 16 ayat (2) huruf e", "U5 U8", "kemampuan"),
        "P16g": ("Pasal 16 ayat (2) huruf g", "U5 U17", "keterbatasan"),  # K42 keputusan kedua
        "P16h": ("Pasal 16 ayat (2) huruf h", "U5 U9", "kemampuan"),
        "P27": ("Pasal 27", "U18 U16", "keterbatasan"),  # K42 keputusan kedua
        "P31": ("Pasal 31", "U10", "kemampuan"), "P35": ("Pasal 35 huruf a", "U11", "kemampuan"),
        "P39": ("Pasal 39 ayat (1)–(2)", "U12 U13", "kemampuan"), "P40": ("Pasal 40 ayat (1)–(2)", "U14 U15", "kemampuan"),
        "P41": ("Pasal 41 ayat (1)", "U19", "keterbatasan"), "P43": ("Pasal 43 ayat (1)", "U20 U21", "keterbatasan")}
PENCABUTAN = ("P9", "P16c", "P16e", "P35", "P39", "P40")
TETAP = {"P8": "tidak", "P11": "sebagian", "P16a": "sebagian", "P16h": "sebagian", "P31": "sebagian", "P4": "—",
         "P16g": "tidak", "P27": "sebagian", "P41": "sebagian", "P43": "tidak"}  # empat terakhir: K42 keputusan kedua
V = ("1", "2", "3")

hasil = []


def cocok(nama, ok, rinci=""):
    hasil.append((nama, bool(ok)))
    print(f"  {'COCOK' if ok else 'TIDAK COCOK':<11} {nama}" + (f"  {rinci}" if rinci and not ok else ""))


def lf(rel):
    return (AKAR / rel).read_bytes().replace(b"\r\n", b"\n")


def baca(rel):
    with open(AKAR / rel, encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def daftar(xs):
    xs = list(xs)
    return xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + (", dan " if len(xs) > 2 else " dan ") + xs[-1]


def main():
    print("Pemeriksa AN8 (7.5): cocokkan tabel AN8 dengan sumbernya")
    salah = [r for r, s in ACUAN_SIDIK.items() if hashlib.sha256(lf(r)).hexdigest() != s]
    cocok("sidik: sepuluh berkas masukan sama dengan berkas ter-commit", not salah, str(salah))
    ku = baca("results/analisis/an8_kutipan.csv")
    ps = baca("results/analisis/an8_pasal.csv")
    md = (H / "an8_tabel.md").read_text(encoding="utf-8")
    baris = md.split("\n")

    # 1. kutipan
    kode = [r["kode"] for r in ku]
    cocok("kutipan: 21 baris U1-U21 dengan halaman menurut Rancangan AN8, versi 61, dan K42 keputusan kedua",
          kode == list(HALAMAN) and all(r["halaman"] == HALAMAN[r["kode"]] for r in ku))
    b = {r["kode"]: r["bunyi"] for r in ku}
    cocok("kutipan: Pasal 11 dan Pasal 16 ayat (2) huruf a sama dengan Catatan Keputusan versi 61",
          all(b[k] == v for k, v in CK61.items()))
    cocok("kutipan: kata kunci isi pokok Rancangan AN8 ada pada kutipannya",
          all(v in b[k] for k, v in POKOK.items()), str([k for k, v in POKOK.items() if v not in b[k]]))
    cocok("kutipan: frasa yang dikutip K42 keputusan kedua ada pada U17 dan U19",
          all(v in b[k] for k, v in K42.items()))
    cocok("kutipan: tanpa spasi ganda; '3 x 24' memakai huruf x seperti gambar halaman",
          all("  " not in t and t == t.strip() for t in b.values()) and "×" not in md)
    cocok("kutipan: setiap baris tabel bagian 1 = an8_kutipan.csv",
          all(f"| {r['kode']} | {r['ketentuan']} | {r['halaman']} | “{r['bunyi']}” |" in baris for r in ku))

    # 2. pemetaan dan label
    pk = {r["kode"]: r for r in ps}
    cocok("pemetaan: 16 baris untuk 14 ketentuan yang disahkan (K41 ketiga; K42 kedua), dengan kutipan dan kedudukannya",
          list(pk) == list(PETA) and all((pk[k]["ketentuan"], pk[k]["kutipan"], pk[k]["kedudukan"]) == PETA[k]
                                         for k in PETA))
    sk = {(r["varian"], r["skenario"]): r for r in baca("results/analisis/an6_skenario.csv")}
    h = {k: r["hasil"] for k, r in sk.items()}
    s2 = {"1": ["S2"], "2": ["S2"], "3": ["S2", "S2-sub", "S2-proxy"]}
    harap = {v: ("ya" if all(h[(v, s)] == "gagal" for s in s2[v]) else "sebagian") for v in V}
    lab = {k: {v: pk[k][f"label_v{v}"] for v in V} for k in pk}
    cocok("label pencabutan dihitung ulang dari an6_skenario (V1 sebagian; V2, V3 ya)",
          all(lab[k] == harap for k in PENCABUTAN) and [harap[v] for v in V] == ["sebagian", "ya", "ya"])
    cocok("label tetap: Pasal 8, 16 ayat (2) huruf g, 43 ayat (1) tidak; Pasal 11, 16 ayat (2) huruf a dan h, 27, "
          "31, 41 ayat (1) sebagian; Pasal 4 tidak dinilai",
          all(lab[k][v] == t for k, t in TETAP.items() for v in V))
    cocok("label hanya dari empat label yang disetujui, kecuali baris justifikasi",
          all(x in ("ya", "sebagian", "tidak", "di luar lingkup") for k in pk if k != "P4" for x in lab[k].values()))
    sel_md = {}
    for k, r in pk.items():
        ln = f"| {r['ketentuan']} | " + " | ".join(f"**{r[f'label_v{v}']}**: {r[f'bukti_v{v}']}" for v in V) + " |"
        sel_md[k] = ln in baris
    cocok("dukungan: setiap baris tabel bagian 3 = an8_pasal.csv", all(sel_md.values()),
          str([k for k, ok in sel_md.items() if not ok]))

    # 3. bukti hasil uji
    def teks(v, xs):
        out = []
        for hs in ("berhasil", "gagal"):
            ys = [s for s in xs if h[(v, s)] == hs]
            if ys:
                out.append(f"{daftar(ys)} {hs}")
        return "; ".join(out)
    m7 = {v: sum(int(r["terkonfirmasi"]) for r in baca("results/analisis/an6_m7.csv")
                 if r["varian"] == v and r["perangkat"] == "jumlah") for v in V}
    aman = {v: s2[v] + ["S4", "S5"] for v in V}
    ok = all(teks(v, s2[v]) in pk[k][f"bukti_v{v}"] for k in ("P9", "P16c", "P35", "P40") for v in V) and \
        all(teks(v, aman[v]) + f"; M7 terkonfirmasi {m7[v]}" in pk[k][f"bukti_v{v}"] for k in ("P16e", "P39")
            for v in V)
    cocok("bukti: hasil skenario dan M7 pada setiap sel = an6_skenario dan an6_m7", ok)
    log = {v: lf(LOG.format(v=v)).decode("utf-8") for v in V}
    fakta = {
        "penanda": all("(penanda saja, tanpa tindakan kriptografis)" in log[v] for v in ("1", "2")),
        "1blok": all(re.search(r"masuk: Pasien cabutIzin [^\n]*\(1 blok sesudah dikirim\)", log[v]) for v in V),
        "kfrag": "jumlah kfrag di proxy 2 → 1" in log["3"] and "dihapus (event IzinDicabut)" in log["3"],
        "transformasi": '"POST /transformasi HTTP/1.1"' in log["3"],
    }
    cocok("bukti log: penanda V1-V2, pencabutan 1 blok, kfrag 2 → 1 dan dihapus, permintaan transformasi",
          all(fakta.values()), str([k for k, x in fakta.items() if not x]))
    cocok("bukti log dipakai di sel yang benar",
          all("“penanda saja, tanpa tindakan kriptografis”" in pk[k]["bukti_v1"] for k in ("P9", "P40"))
          and all("juga hanya penanda" in pk[k]["bukti_v2"] for k in ("P9", "P40"))
          and all("jumlah *kfrag* 2 → 1" in pk[k]["bukti_v3"] for k in ("P9", "P40"))
          and all(pk["P40"][f"bukti_v{v}"].startswith("pencabutan masuk 1 blok sesudah dikirim") for v in V)
          and "permintaan transformasi tampil di log layanan *proxy*" in pk["P31"]["bukti_v3"])
    src = {n: lf(f"blockchain/contracts/{n}.sol").decode("utf-8") for n in
           ("RekamMedisBase", "VarianStatis", "VarianRotasiKunci", "VarianPRE")}
    ev = re.findall(r"^\s*event (\w+)\(", src["RekamMedisBase"], re.M)
    ev3 = re.findall(r"^\s*event (\w+)\(", src["VarianPRE"], re.M)
    turun = all(re.search(rf"^contract {n} is RekamMedisBase \{{", src[n], re.M)
                for n in ("VarianStatis", "VarianRotasiKunci", "VarianPRE"))
    daf = daftar(f"`{x}`" for x in ev)
    cocok("bukti kontrak: event RekamMedisBase dan VarianPRE di sel Pasal 31; ketiga kontrak mewarisi RekamMedisBase",
          turun and len(ev) == 5 and ev3 == ["KunciVerifikasiDidaftarkan"]
          and all(f"*event* di rantai: {daf}" in pk["P31"][f"bukti_v{v}"] for v in V)
          and f"ditambah `{ev3[0]}`" in pk["P31"]["bukti_v3"]
          and not any("ditambah" in pk["P31"][f"bukti_v{v}"] for v in ("1", "2")))
    s3 = {(r["kode_metrik"], r["sel"], r["pasangan"], r["basis"]): r for r in baca("results/analisis/an3_selisih.csv")}
    d3 = {"1": s3[("D3", "d1:10KB:r0", "V2-V1", "seluruh ulangan")]["rerata_a"],
          "2": s3[("D3", "d1:10KB:r0", "V2-V1", "seluruh ulangan")]["rerata_b"],
          "3": s3[("D3", "d1:10KB:r0", "V3-V1", "seluruh ulangan")]["rerata_b"]}
    d3 = {v: str(int(float(x))) for v, x in d3.items()}
    cocok("bukti D3: bahan kunci di rantai pada Pasal 8 dan bagian 6 = an3_selisih",
          all(f"bahan kunci {d3[v]} bita pada *r* = 0" in pk["P8"][f"bukti_v{v}"] for v in V)
          and f"D3 pada *r* = 0: {d3['1']}, {d3['2']}, dan {d3['3']} bita" in md
          and all(int(x) > 0 for x in d3.values()))
    cocok("K42 kedua: bukti Pasal 27 = Pasal 16 ayat (2) huruf a; Pasal 41 ayat (1): pembatasan sebagian, versi baru "
          "V1 (S2), 3 x 24 jam; Pasal 16 ayat (2) huruf g dan 43 ayat (1): catatan di rantai dengan D3; kfrag hanya V3",
          all(pk["P27"][f"bukti_v{v}"] == pk["P16a"][f"bukti_v{v}"] for v in V)
          and all("pembatasan sebagian tidak tersedia karena izin berlaku per pasien" in pk["P41"][f"bukti_v{v}"]
                  and "3 x 24 jam" in pk["P41"][f"bukti_v{v}"] for v in V)
          and f"versi baru ({teks('1', ['S2'])})" in pk["P41"]["bukti_v1"]
          and not any("versi baru" in pk["P41"][f"bukti_v{v}"] for v in ("2", "3"))
          and all(f"bahan kunci {d3[v]} bita pada *r* = 0" in pk[k][f"bukti_v{v}"] for k in ("P16g", "P43") for v in V)
          and all("kecuali ditentukan lain oleh peraturan perundang-undangan" in pk["P16g"][f"bukti_v{v}"] for v in V)
          and "*kfrag*" in pk["P43"]["bukti_v3"] and not any("*kfrag*" in pk["P43"][f"bukti_v{v}"] for v in ("1", "2")))
    r3 = {v: sk[(v, "S3")]["rincian"] for v in V}
    cocok("catatan S3: berhasil pada ketiga varian, tambahVersi mendahului cabutIzin (an6_skenario)",
          all(h[(v, "S3")] == "berhasil" and r3[v].startswith("`tambahVersi` indeks 0, `cabutIzin` indeks 1")
              for v in V) and "- [HASIL] S3 berhasil pada ketiga varian:" in md)
    cocok("temuan tataran ketiga: S1a dan S1b berhasil pada ketiga varian (an6_skenario)",
          all(h[(v, s)] == "berhasil" for v in V for s in ("S1a", "S1b"))
          and "(S1a dan S1b berhasil pada ketiga varian)" in md)

    # 4. teks wajib
    wajib = ["sebagai landasan justifikasi dan analisis kesesuaian, bukan sebagai kajian hukum formal” (proposal hal. 12)",
             "Label menyatakan dukungan teknis, bukan kepatuhan hukum.",
             "Label tidak dijumlahkan menjadi skor",
             "1. Izin berlaku per pasien", "2. Bahan yang sudah diperoleh sebelum pencabutan tidak dapat ditarik kembali",
             "3. *Proxy* Varian 3 terpusat dan dipercaya sebagian",
             "dipetakan ke Pasal 11, Pasal 16 ayat (2) huruf a, Pasal 27, dan Pasal 41 ayat (1) (K41 keputusan ketiga; "
             "K42 keputusan kedua).",
             "4. Catatan di rantai bersifat permanen; dipetakan ke Pasal 8, Pasal 16 ayat (2) huruf g, dan Pasal 43 "
             "ayat (1) (K42 keputusan kedua).",
             "5. Peran pengendali dan prosesor Data Pribadi tidak dipetakan secara hukum.",
             "6. Penilaian ini bukan kajian hukum formal (proposal hal. 12, batasan masalah 7).",
             "Menurut gambar halaman UU, hak itu berada di Pasal 5 (hal. 5), Pasal 6 (hal. 5), Pasal 9 (hal. 6), dan "
             "Pasal 8 (hal. 6).",
             "Rentang “Pasal 6–13” tidak mencakup Pasal 5.",
             "Pasal 16 ayat (1) huruf e (U16) memasukkan transfer dan pengungkapan sebagai bentuk pemrosesan.",
             "ayat (2) (U21) menyerahkan pelaksanaannya pada ketentuan peraturan perundang-undangan.",
             "Proposal hal. 46 menyatakan bahwa rantai hanya menyimpan penunjuk berkas dan nilai *hash* verifikasi."]
    cocok("teks wajib: batasan masalah 7, arti label, enam keterbatasan, catatan K42 kedua, catatan rujukan proposal",
          all(w in md for w in wajib), str([w[:40] for w in wajib if w not in md]))
    cocok("ejaan: tidak ada “perlindungan”; “Pelindungan” hanya di dalam kutipan UU",
          not re.search("perlindungan", md, re.I)
          and all("Pelindungan" not in ln or ln.startswith("| U") for ln in baris))

    # 5. format dan pemeriksaan
    fm = []
    for n in ("an8_kutipan.csv", "an8_pasal.csv", "an8_pemeriksaan.csv", "an8_tabel.md"):
        x = (H / n).read_bytes()
        try:
            x.decode("utf-8")
        except UnicodeDecodeError:
            fm.append(n)
            continue
        if x.count(b"\n") != x.count(b"\r\n") or not x.endswith(b"\r\n") or re.search(rb"[ \t]\r\n", x):
            fm.append(n)
    cocok("format: empat keluaran UTF-8, CRLF, tanpa spasi di akhir baris", not fm, str(fm))
    pm = baca("results/analisis/an8_pemeriksaan.csv")
    cocok(f"an8_pemeriksaan.csv: {len(pm)} butir, semuanya sesuai",
          pm and all(r["status"] == "sesuai" and r["harapan"] == r["hasil"] for r in pm))

    n_ok = sum(1 for _, o in hasil if o)
    print(f"Ringkasan: {len(hasil)} pemeriksaan, {n_ok} cocok, {len(hasil) - n_ok} tidak cocok")
    print("PEMERIKSA AN8: " + ("COCOK" if n_ok == len(hasil) else "TIDAK COCOK"))
    return 0 if n_ok == len(hasil) else 1


if __name__ == "__main__":
    sys.exit(main())
