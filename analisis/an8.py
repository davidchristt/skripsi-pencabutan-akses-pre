# -*- coding: utf-8 -*-
r"""AN8 Tahap 7 (K41): kesesuaian sistem dengan UU No. 27 Tahun 2022 pada tataran konseptual.

Baca saja: results/analisis/an6_skenario.csv dan an6_m7.csv (commit 3a06888), an3_selisih.csv (commit
4270d9e), log skenario Sepolia jalan 1 ketiga varian, serta kode kontrak RekamMedisBase.sol dan
VarianPRE.sol. Sidik isi (CRLF dinormalkan ke LF) dicocokkan lebih dahulu. Kutipan pasal diketik dari
gambar halaman berkas UU (K41 tambahan versi 61); berkas UU tidak dibaca skrip ini. Jalankan dari folder
sistem:

    py -3.12 analisis\an8.py

Pustaka bawaan Python saja; Python 3.10 sampai 3.13; keluaran tanpa waktu jalan.

Isi (Rancangan AN8; K41 keputusan ketiga dan tambahan versi 61; proposal hal. 12, 45-46, 74-75, 80):
1. Kutipan langsung 21 bagian pasal untuk empat belas ketentuan, beserta halamannya. U16-U21 dan empat
   baris keterbatasan (Pasal 16 ayat (2) huruf g, Pasal 27, Pasal 41 ayat (1), Pasal 43 ayat (1))
   ditambahkan menurut K42 keputusan kedua.
2. Pemetaan setiap ketentuan ke kebutuhan teknis dan dukungan Varian 1-3 (ya, sebagian, tidak, di luar
   lingkup), dengan bukti yang dibaca dari tabel AN6, log skenario, dan kode kontrak.
3. Temuan berlabel, keterbatasan yang wajib dinyatakan, dan catatan rujukan proposal.
Keluaran: an8_kutipan.csv, an8_pasal.csv, an8_pemeriksaan.csv, an8_tabel.md.
"""
import csv
import hashlib
import io
import platform
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import an1  # noqa: E402

D = an1.DIR_KELUAR
LOG = "results/skenario/varian{v}/sepolia/skenario_varian{v}_sepolia_jalan1_log.txt"
SIDIK = {  # SHA-256 isi LF; semuanya berkas ter-commit
    f"{D}/an6_skenario.csv": "3e0922ad8cf4076dd60b56e58d5396725f7d29631637ff59456a5bef24b1dc76",
    f"{D}/an6_m7.csv": "c08f5a5ea46a2e73c584dd068d3cf9ef809a6d418e1b94b1a610f67b02825b0c",
    f"{D}/an3_selisih.csv": "f6c1829cb5c75841bfeeaf9aa6c75618e96405da84f40453a4f9ff8c6ca372aa",
    LOG.format(v=1): "f907fd5cac7305d8aa68a47d542db29e07bb3c6669349e617f0aa1953754460c",
    LOG.format(v=2): "3e75e2b07a33f045e1919aca5ccf0c82bc8b0244ab392db2527f2c4a258a5223",
    LOG.format(v=3): "64d70af0c52f33f2d1f466c44665d2861de03fbac4cd27fbf8e22af3647bc4d6",
    "blockchain/contracts/RekamMedisBase.sol": "92b2b1f53a25aaffce784f1b89682152e53fdc6eb3241bd9b8b0f691c1117df6",
    "blockchain/contracts/VarianStatis.sol": "9bfe159e90ebaec89d9b10405d7dbe3025819a00deb0648d48075d03cf30f71a",
    "blockchain/contracts/VarianRotasiKunci.sol": "a6fb664c273348487a0feb9fd54aed77616fdea31d273025166a57cc97740b0c",
    "blockchain/contracts/VarianPRE.sol": "ec2e3244c0ef40893135bcbb593491a1e103389ab02ebe4932d05a3ec916d630",
}
KONTRAK = {"1": "VarianStatis", "2": "VarianRotasiKunci", "3": "VarianPRE"}
UU = ("UU Nomor 27 Tahun 2022.pdf", "2.977.828", "50",
      "ed952dea04b87d14ecf037f9f324a65d50b396ddd34fc28ddf9ff014391971f6")

# (kode, ketentuan, halaman, bunyi menurut gambar halaman). Diketik Sistem D 1 Desember 2026 dari gambar
# halaman (150 dpi; bagian yang tidak terbaca di lapisan OCR diperiksa ulang pada 250 dpi).
KUTIPAN = (
    ("U1", "Pasal 4 ayat (2) huruf a", "5",
     "Data Pribadi yang bersifat spesifik sebagaimana dimaksud pada ayat (1) huruf a meliputi: a. data dan "
     "informasi kesehatan;"),
    ("U2", "Pasal 8", "6",
     "Subjek Data Pribadi berhak untuk mengakhiri pemrosesan, menghapus, dan/atau memusnahkan Data Pribadi "
     "tentang dirinya sesuai dengan ketentuan peraturan perundang-undangan."),
    ("U3", "Pasal 9", "6",
     "Subjek Data Pribadi berhak menarik kembali persetujuan pemrosesan Data Pribadi tentang dirinya yang telah "
     "diberikan kepada Pengendali Data Pribadi."),
    ("U4", "Pasal 11", "6",
     "Subjek Data Pribadi berhak menunda atau membatasi pemrosesan Data Pribadi secara proporsional sesuai "
     "dengan tujuan pemrosesan Data Pribadi."),
    ("U5", "Pasal 16 ayat (2), kalimat pembuka", "8",
     "Pemrosesan Data Pribadi sebagaimana dimaksud pada ayat (1) dilakukan sesuai dengan prinsip Pelindungan "
     "Data Pribadi meliputi:"),
    ("U6", "Pasal 16 ayat (2) huruf a", "8",
     "pengumpulan Data Pribadi dilakukan secara terbatas dan spesifik, sah secara hukum, dan transparan;"),
    ("U7", "Pasal 16 ayat (2) huruf c", "8",
     "pemrosesan Data Pribadi dilakukan dengan menjamin hak Subjek Data Pribadi;"),
    ("U8", "Pasal 16 ayat (2) huruf e", "9",
     "pemrosesan Data Pribadi dilakukan dengan melindungi keamanan Data Pribadi dari pengaksesan yang tidak sah, "
     "pengungkapan yang tidak sah, pengubahan yang tidak sah, penyalahgunaan, perusakan, dan/atau penghilangan "
     "Data Pribadi;"),
    ("U9", "Pasal 16 ayat (2) huruf h", "9",
     "pemrosesan Data Pribadi dilakukan secara bertanggung jawab dan dapat dibuktikan secara jelas."),
    ("U10", "Pasal 31", "14",
     "Pengendali Data Pribadi wajib melakukan perekaman terhadap seluruh kegiatan pemrosesan Data Pribadi."),
    ("U11", "Pasal 35, kalimat pembuka dan huruf a", "15–16",
     "Pengendali Data Pribadi wajib melindungi dan memastikan keamanan Data Pribadi yang diprosesnya, dengan "
     "melakukan: a. penyusunan dan penerapan langkah teknis operasional untuk melindungi Data Pribadi dari "
     "gangguan pemrosesan Data Pribadi yang bertentangan dengan ketentuan peraturan perundang-undangan; dan"),
    ("U12", "Pasal 39 ayat (1)", "16",
     "Pengendali Data Pribadi wajib mencegah Data Pribadi diakses secara tidak sah."),
    ("U13", "Pasal 39 ayat (2)", "16",
     "Pencegahan sebagaimana dimaksud pada ayat (1) dilakukan dengan menggunakan sistem keamanan terhadap Data "
     "Pribadi yang diproses dan/atau memproses Data Pribadi menggunakan sistem elektronik secara andal, aman, dan "
     "bertanggung jawab."),
    ("U14", "Pasal 40 ayat (1)", "17",
     "Pengendali Data Pribadi wajib menghentikan pemrosesan Data Pribadi dalam hal Subjek Data Pribadi menarik "
     "kembali persetujuan pemrosesan Data Pribadi."),
    ("U15", "Pasal 40 ayat (2)", "17",
     "Penghentian pemrosesan Data Pribadi sebagaimana dimaksud pada ayat (1) dilakukan paling lambat 3 x 24 "
     "(tiga kali dua puluh empat) jam terhitung sejak Pengendali Data Pribadi menerima permintaan penarikan "
     "kembali persetujuan pemrosesan Data Pribadi."),
    # U16-U21: K42 keputusan kedua; diketik dari gambar halaman 200 dpi, 2 Desember 2026
    ("U16", "Pasal 16 ayat (1)", "8",
     "Pemrosesan Data Pribadi meliputi: a. pemerolehan dan pengumpulan; b. pengolahan dan penganalisisan; c. "
     "penyimpanan; d. perbaikan dan pembaruan; e. penampilan, pengumuman, transfer, penyebarluasan, atau "
     "pengungkapan; dan/atau f. penghapusan atau pemusnahan."),
    ("U17", "Pasal 16 ayat (2) huruf g", "9",
     "Data Pribadi dimusnahkan dan/atau dihapus setelah masa retensi berakhir atau berdasarkan permintaan Subjek "
     "Data Pribadi, kecuali ditentukan lain oleh peraturan perundang-undangan; dan"),
    ("U18", "Pasal 27", "13",
     "Pengendali Data Pribadi wajib melakukan pemrosesan Data Pribadi secara terbatas dan spesifik, sah secara "
     "hukum, dan transparan."),
    ("U19", "Pasal 41 ayat (1)", "17",
     "Pengendali Data Pribadi wajib melakukan penundaan dan pembatasan pemrosesan Data Pribadi baik sebagian "
     "maupun seluruhnya paling lambat 3 x 24 (tiga kali dua puluh empat) jam terhitung sejak Pengendali Data "
     "Pribadi menerima permintaan penundaan dan pembatasan pemrosesan Data Pribadi."),
    ("U20", "Pasal 43 ayat (1)", "18",
     "Pengendali Data Pribadi wajib menghapus Data Pribadi dalam hal: a. Data Pribadi tidak lagi diperlukan untuk "
     "pencapaian tujuan pemrosesan Data Pribadi; b. Subjek Data Pribadi telah melakukan penarikan kembali "
     "persetujuan pemrosesan Data Pribadi; c. terdapat permintaan dari Subjek Data Pribadi; atau d. Data Pribadi "
     "diperoleh dan/atau diproses dengan cara melawan hukum."),
    ("U21", "Pasal 43 ayat (2)", "18",
     "Penghapusan Data Pribadi sebagaimana dimaksud pada ayat (1) dilakukan sesuai dengan ketentuan peraturan "
     "perundang-undangan."),
)
LABEL = ("ya", "sebagian", "tidak", "di luar lingkup")
VARIAN = ("1", "2", "3")


def gabung(xs):
    xs = list(xs)
    return xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + (", dan " if len(xs) > 2 else " dan ") + xs[-1]


def baca_teks(rel, p):
    b = an1.jalur(rel).read_bytes()
    p.wajib(f"sidik:{rel}", "isi sama dengan berkas ter-commit", SIDIK[rel],
            hashlib.sha256(b.replace(b"\r\n", b"\n")).hexdigest())
    return b.decode("utf-8").replace("\r\n", "\n")


def bukti(t, p):
    """Fakta yang dipakai sebagai bukti, semuanya dibaca dari berkas masukan dan diperiksa."""
    sk = list(csv.DictReader(io.StringIO(t[f"{D}/an6_skenario.csv"], newline="")))
    h = {(r["varian"], r["skenario"]): r["hasil"] for r in sk}
    r_s3 = {r["varian"]: r["rincian"] for r in sk if r["skenario"] == "S3"}
    p.wajib("an6:sesuai", "seluruh baris an6_skenario sesuai ekspektasi", "ya",
            "ya" if all(r["sesuai"] == "ya" for r in sk) else "tidak")
    m7 = {v: sum(int(r["terkonfirmasi"]) for r in csv.DictReader(io.StringIO(t[f"{D}/an6_m7.csv"], newline=""))
                 if r["varian"] == v and r["perangkat"] == "jumlah") for v in VARIAN}
    s3 = {(r["kode_metrik"], r["sel"], r["pasangan"], r["basis"]): r
          for r in csv.DictReader(io.StringIO(t[f"{D}/an3_selisih.csv"], newline=""))}
    d3 = {"1": s3[("D3", "d1:10KB:r0", "V2-V1", "seluruh ulangan")]["rerata_a"],
          "2": s3[("D3", "d1:10KB:r0", "V2-V1", "seluruh ulangan")]["rerata_b"],
          "3": s3[("D3", "d1:10KB:r0", "V3-V1", "seluruh ulangan")]["rerata_b"]}
    d3 = {v: int(float(x)) for v, x in d3.items()}
    log = {v: t[LOG.format(v=v)] for v in VARIAN}
    ev = re.findall(r"^\s*event (\w+)\(", t["blockchain/contracts/RekamMedisBase.sol"], re.M)
    ev3 = re.findall(r"^\s*event (\w+)\(", t["blockchain/contracts/VarianPRE.sol"], re.M)
    e = {"h": h, "m7": m7, "d3": d3, "ev": ev, "ev3": ev3}
    jaga = {
        "S1a dan S1b berhasil pada ketiga varian (tataran ketiga)":
            all(h[(v, s)] == "berhasil" for v in VARIAN for s in ("S1a", "S1b")),
        "S3 berhasil pada ketiga varian: tambahVersi mendahului cabutIzin di blok yang sama":
            all(h[(v, "S3")] == "berhasil" and r_s3[v].startswith("`tambahVersi` indeks 0, `cabutIzin` indeks 1")
                for v in VARIAN),
        "S4 dan S5 gagal pada ketiga varian": all(h[(v, s)] == "gagal" for v in VARIAN for s in ("S4", "S5")),
        "M7 terkonfirmasi 0 pada ketiga varian": all(m7[v] == 0 for v in VARIAN),
        "D3 pada r = 0 lebih dari 0 bita pada ketiga varian (bahan kunci di rantai)": all(d3[v] > 0 for v in VARIAN),
        "pencabutan masuk 1 blok sesudah dikirim pada ketiga log":
            all(re.search(r"masuk: Pasien cabutIzin .*\(1 blok sesudah dikirim\)", log[v]) for v in VARIAN),
        "Varian 1 dan 2: pencabutan tercatat sebagai penanda saja, tanpa tindakan kriptografis":
            all("dicabut pada blok" in log[v] and "(penanda saja, tanpa tindakan kriptografis)" in log[v]
                for v in ("1", "2")),
        "Varian 3: kfrag pihak yang dicabut dihapus proxy (jumlah 2 → 1; event IzinDicabut)":
            "jumlah kfrag di proxy 2 → 1" in log["3"] and "dihapus (event IzinDicabut)" in log["3"]
            and "kfrag Dokter dihapus proxy" in log["3"],
        "Varian 3: permintaan transformasi tampil di log layanan proxy":
            '"POST /transformasi HTTP/1.1"' in log["3"],
        "lima event di RekamMedisBase.sol": ev == ["KunciPublikDidaftarkan", "IzinDiberikan", "IzinDicabut",
                                                  "BerkasDidaftarkan", "VersiDitambahkan"],
        "satu event tambahan di VarianPRE.sol": ev3 == ["KunciVerifikasiDidaftarkan"],
        "kontrak ketiga varian mewarisi RekamMedisBase; Varian 1 dan 2 tanpa event sendiri":
            all(re.search(rf"^contract {KONTRAK[v]} is RekamMedisBase \{{", t[f"blockchain/contracts/{KONTRAK[v]}.sol"],
                          re.M) for v in VARIAN)
            and not any(re.search(r"^\s*event \w+\(", t[f"blockchain/contracts/{KONTRAK[v]}.sol"], re.M)
                        for v in ("1", "2")),
    }
    for uraian, ok in jaga.items():
        p.wajib(f"bukti:{uraian}", uraian, "ya", "ya" if ok else "tidak")
    return e


def label_cabut(e, v):
    """Label penegakan pencabutan atas data sesudah pencabutan, dari hasil S2 (dan S2-sub, S2-proxy pada V3)."""
    sk = ("S2", "S2-sub", "S2-proxy") if v == "3" else ("S2",)
    return "ya" if all(e["h"][(v, s)] == "gagal" for s in sk) else "sebagian"


def hasil_s(e, v, daftar):
    """Teks hasil skenario, dikelompokkan menurut hasilnya, langsung dari an6_skenario."""
    out = []
    for hs in ("berhasil", "gagal"):
        xs = [s for s in daftar if (v, s) in e["h"] and e["h"][(v, s)] == hs]
        if xs:
            out.append(f"{gabung(xs)} {hs}")
    return "; ".join(out)


def baris_pasal(e):
    """Enam belas baris pemetaan untuk empat belas ketentuan (Pasal 16 ayat (2) huruf c, e, h dipisah).

    Baris P16g, P27, P41, dan P43 ditambahkan menurut K42 keputusan kedua.
    """
    s2 = {"1": ("S2",), "2": ("S2",), "3": ("S2", "S2-sub", "S2-proxy")}
    aman = {v: s2[v] + ("S4", "S5") for v in VARIAN}
    m7 = {v: f"M7 terkonfirmasi {e['m7'][v]}" for v in VARIAN}
    ev = gabung(f"`{x}`" for x in e["ev"])
    cabut = {
        "1": "pencabutan hanya penanda di kontrak (log: “penanda saja, tanpa tindakan kriptografis”); "
             + hasil_s(e, "1", s2["1"]),
        "2": hasil_s(e, "2", s2["2"]) + "; pencabutan juga hanya penanda di kontrak (log), tetapi versi baru "
             "tertutup karena penulis membuat kunci baru yang tidak dibungkus bagi pihak yang dicabut (K2), dengan "
             "jeda satu sampai dua blok (K7 batas tataran kedua)",
        "3": hasil_s(e, "3", s2["3"]) + "; *kfrag* pihak yang dicabut dihapus *proxy* (log: jumlah *kfrag* 2 → 1, "
             "“dihapus (event IzinDicabut)”)",
    }
    terbatas = ("akses terbatas pada penerima yang diberi izin, tetapi tidak dapat dibatasi pada berkas tertentu "
                "(izin per pasien; K17 keputusan kelima); unsur sah secara hukum dan transparan di luar lingkup")
    permanen = {v: f"catatan di rantai (CID, *hash*, bahan kunci {e['d3'][v]} bita pada *r* = 0, dan *event*) tidak "
                   "dapat dihapus; penghapusan berkas di IPFS tidak diuji" for v in VARIAN}
    B = []

    def tambah(kode, ketentuan, kutipan, kedudukan, dipetakan, kebutuhan, sel):
        B.append({"kode": kode, "ketentuan": ketentuan, "kutipan": kutipan, "kedudukan": kedudukan,
                  "dipetakan": dipetakan, "kebutuhan": kebutuhan, "sel": sel})

    tambah("P4", "Pasal 4 ayat (2) huruf a", ("U1",), "justifikasi", "Justifikasi",
           "Rekam medis adalah data dan informasi kesehatan, sehingga termasuk Data Pribadi spesifik; berkas uji "
           "sistem berupa FHIR R4 *Bundle* (K30)",
           {v: ("—", "baris justifikasi, tidak dinilai per varian") for v in VARIAN})
    tambah("P8", "Pasal 8", ("U2",), "keterbatasan", "Keterbatasan: catatan di rantai permanen (proposal hal. 46)",
           "Data dapat dihapus atau dimusnahkan atas permintaan subjek",
           {v: ("tidak", permanen[v]) for v in VARIAN})
    tambah("P9", "Pasal 9", ("U3",), "kemampuan", "Pencabutan izin; M1 dan M8 S1–S2",
           "Penarikan persetujuan menghentikan akses pihak yang dicabut atas data sesudahnya, bukan sekadar "
           "tercatat sebagai perubahan status (proposal hal. 46)",
           {v: (label_cabut(e, v), cabut[v]) for v in VARIAN})
    tambah("P11", "Pasal 11", ("U4",), "keterbatasan", "Keterbatasan izin per pasien (K41 keputusan ketiga)",
           "Pembatasan pemrosesan yang proporsional, termasuk atas sebagian berkas",
           {v: ("sebagian", "pembatasan hanya menyeluruh, lewat pencabutan izin atas seluruh berkas pasien; "
                            "pembatasan atas sebagian berkas tidak tersedia karena izin berlaku per pasien (K17 "
                            "keputusan kelima)" + ("; pada Varian 1 pencabutan pun tidak menutup versi baru ("
                                                    + hasil_s(e, "1", ("S2",)) + ")" if v == "1" else ""))
            for v in VARIAN})
    tambah("P16a", "Pasal 16 ayat (2) huruf a", ("U5", "U6"), "keterbatasan",
           "Keterbatasan izin per pasien (K41 keputusan ketiga)",
           "Penerima hanya memperoleh data yang terbatas dan spesifik sesuai keperluannya",
           {v: ("sebagian", terbatas) for v in VARIAN})
    tambah("P16c", "Pasal 16 ayat (2) huruf c", ("U5", "U7"), "kemampuan", "M1, M8",
           "Hak subjek, terutama menarik kembali persetujuan (Pasal 9), dapat dijalankan lewat sistem",
           {v: (label_cabut(e, v), "sama dengan Pasal 9 (" + hasil_s(e, v, s2[v]) + "); pembatasan atas sebagian "
                                   "berkas lihat Pasal 11") for v in VARIAN})
    tambah("P16e", "Pasal 16 ayat (2) huruf e", ("U5", "U8"), "kemampuan", "M1, M8, M7",
           "Data terlindung dari pengaksesan dan pengungkapan yang tidak sah, termasuk oleh pihak yang izinnya "
           "sudah dicabut",
           {v: (label_cabut(e, v), hasil_s(e, v, aman[v]) + f"; {m7[v]}") for v in VARIAN})
    tambah("P16g", "Pasal 16 ayat (2) huruf g", ("U5", "U17"), "keterbatasan",
           "Keterbatasan: catatan di rantai permanen (proposal hal. 46; K42 keputusan kedua)",
           "Data dimusnahkan atau dihapus setelah masa retensi berakhir atau atas permintaan subjek",
           {v: ("tidak", "seperti Pasal 8: " + permanen[v] + "; frasa “kecuali ditentukan lain oleh peraturan "
                         "perundang-undangan”, termasuk retensi rekam medis di peraturan lain, tidak dianalisis "
                         "(batasan masalah 7, proposal hal. 12)") for v in VARIAN})
    tambah("P16h", "Pasal 16 ayat (2) huruf h", ("U5", "U9"), "kemampuan", "Jejak *event*",
           "Perubahan izin dan berkas tercatat sehingga pemrosesan dapat dibuktikan",
           {v: ("sebagian", "pemberian izin, pencabutan, pendaftaran berkas, dan versi tercatat sebagai *event* "
                            "beserta *hash* berkas; pembacaan dan dekripsi oleh penerima tidak tercatat di rantai")
            for v in VARIAN})
    tambah("P27", "Pasal 27", ("U18", "U16"), "keterbatasan",
           "Keterbatasan izin per pasien (K41 keputusan ketiga; K42 keputusan kedua)",
           "Pemrosesan, termasuk pemberian akses kepada penerima, terbatas dan spesifik sesuai keperluannya",
           {v: ("sebagian", terbatas) for v in VARIAN})
    tambah("P31", "Pasal 31", ("U10",), "kemampuan", "*Event* izin dan berkas di rantai",
           "Seluruh kegiatan pemrosesan terekam",
           {v: ("sebagian", f"*event* di rantai: {ev}" + (f", ditambah `{e['ev3'][0]}`" if v == "3" else "") +
                            "; pembacaan oleh penerima tidak tercatat di rantai" +
                            ("; permintaan transformasi tampil di log layanan *proxy*, tanpa stempel waktu"
                             if v == "3" else "")) for v in VARIAN})
    langkah = {"1": "AES-256-GCM, pembungkusan kunci ECIES, dan kendali izin di kontrak",
               "2": "seperti Varian 1, ditambah kunci baru per versi (K2)",
               "3": "AES-256-GCM, PRE Umbral, kendali izin di kontrak, dan pemeriksaan izin oleh *proxy* (K6)"}
    tambah("P35", "Pasal 35 huruf a", ("U11",), "kemampuan", "Enkripsi, kendali izin, *proxy*",
           "Langkah teknis operasional melindungi data dari pemrosesan yang tidak sah",
           {v: (label_cabut(e, v), langkah[v] + "; " + hasil_s(e, v, s2[v])) for v in VARIAN})
    tambah("P39", "Pasal 39 ayat (1)–(2)", ("U12", "U13"), "kemampuan", "M1, M8, M7",
           "Akses tidak sah dicegah dengan sistem keamanan yang andal",
           {v: (label_cabut(e, v), hasil_s(e, v, aman[v]) + f"; {m7[v]}") for v in VARIAN})
    tambah("P40", "Pasal 40 ayat (1)–(2)", ("U14", "U15"), "kemampuan",
           "Daya paksa pencabutan per varian; penghapusan *kfrag* pada Varian 3",
           "Pemrosesan bagi pihak yang dicabut berhenti sesudah persetujuan ditarik, dalam batas 3 x 24 jam",
           {v: (label_cabut(e, v), "pencabutan masuk 1 blok sesudah dikirim; " + cabut[v]) for v in VARIAN})
    tambah("P41", "Pasal 41 ayat (1)", ("U19",), "keterbatasan",
           "Keterbatasan izin per pasien (K41 keputusan ketiga; K42 keputusan kedua)",
           "Penundaan dan pembatasan pemrosesan, baik sebagian maupun seluruhnya, atas permintaan subjek",
           {v: ("sebagian", "pembatasan seluruhnya tersedia lewat pencabutan izin; pembatasan sebagian tidak tersedia "
                            "karena izin berlaku per pasien (K17 keputusan kelima)"
                            + ("; pada Varian 1 pencabutan pun tidak menutup versi baru (" + hasil_s(e, "1", ("S2",))
                               + ")" if v == "1" else "")
                            + "; batas 3 x 24 jam kewajiban pengendali, di luar lingkup seperti Pasal 40 ayat (2)")
            for v in VARIAN})
    tambah("P43", "Pasal 43 ayat (1)", ("U20", "U21"), "keterbatasan",
           "Keterbatasan: catatan di rantai permanen (proposal hal. 46; K42 keputusan kedua)",
           "Data Pribadi dihapus bila subjek menarik kembali persetujuan atau memintanya",
           {v: ("tidak", "pencabutan izin tidak memicu penghapusan: " + permanen[v]
                         + ("; yang dihapus *proxy* saat pencabutan hanya *kfrag* pihak yang dicabut, yaitu bahan "
                            "kunci, bukan data rekam medis" if v == "3" else "")) for v in VARIAN})
    return B


def kalimat(e):
    """Catatan, temuan, keterbatasan, dan catatan rujukan; klaimnya dijaga di bukti() dan baris_pasal()."""
    h = e["h"]
    catatan = [
        f"- [HASIL] S3 {h[('1', 'S3')]} pada ketiga varian: `tambahVersi` yang mendahului `cabutIzin` di blok yang "
        "sama tetap diterima (AN6). Menurut K7 (batas tataran kedua), dampak jeda penulis Varian 2 setara besarnya "
        "dengan S3.",
        "- [KESIMPULAN] Batas 3 x 24 jam pada Pasal 40 ayat (2) dan Pasal 41 ayat (1) adalah kewajiban pengendali. "
        "Di sistem, pencabutan berlaku sejak transaksinya masuk blok; aspek organisasinya di luar lingkup.",
        "- [FAKTA] Pasal 16 ayat (1) huruf e (U16) memasukkan transfer dan pengungkapan sebagai bentuk pemrosesan. "
        "[KESIMPULAN] Karena itu Pasal 27, yang mengatur pemrosesan, mencakup pemberian akses kepada penerima lebih "
        "langsung daripada Pasal 16 ayat (2) huruf a, yang menyebut pengumpulan (K42 keputusan kedua).",
        "- [FAKTA] Pasal 43 ayat (1) huruf b dan c (U20) mewajibkan pengendali menghapus Data Pribadi bila subjek "
        "menarik kembali persetujuan atau memintanya, dan ayat (2) (U21) menyerahkan pelaksanaannya pada ketentuan "
        "peraturan perundang-undangan. [KESIMPULAN] Seperti frasa pengecualian Pasal 16 ayat (2) huruf g, ketentuan "
        "peraturan lain itu tidak dianalisis (batasan masalah 7).",
    ]
    temuan = [
        "- [KESIMPULAN] Pada Varian 1, pencabutan hanya tercatat sebagai penanda, dan versi baru berkas lama tetap "
        f"terbuka bagi pihak yang dicabut (S2 {h[('1', 'S2')]}). Ini keadaan yang menurut proposal hal. 46 perlu "
        "dihindari: penarikan persetujuan yang sekadar tercatat sebagai perubahan status.",
        f"- [KESIMPULAN] Varian 2 dan 3 menegakkan pencabutan atas versi yang ditulis sesudahnya (S2 {h[('2', 'S2')]} "
        "pada keduanya). Pada Varian 2 penegakannya bertumpu pada penulis yang membuat kunci baru, dengan jeda satu "
        "sampai dua blok (K7). Pada Varian 3 penegakannya bertumpu pada *proxy* yang menghapus *kfrag* dan memeriksa "
        "izin pada setiap transformasi (K6), tanpa jeda itu.",
        f"- [KESIMPULAN] Ketiga varian sama-sama tidak dapat menarik kembali bahan yang diperoleh sebelum pencabutan "
        f"(S1a dan S1b {h[('1', 'S1a')]} pada ketiga varian), sesuai keterbatasan yang disebut proposal hal. 80.",
        "- [KESIMPULAN] Karena izin berlaku per pasien, pembatasan hanya dapat menyeluruh, sehingga Pasal 11, "
        "Pasal 16 ayat (2) huruf a, Pasal 27, dan Pasal 41 ayat (1) hanya didukung sebagian (K41 keputusan ketiga; "
        "K42 keputusan kedua).",
        "- [KESIMPULAN] Catatan di rantai tidak dapat dihapus (Pasal 8, Pasal 16 ayat (2) huruf g, dan Pasal 43 "
        "ayat (1)), dan pembacaan oleh penerima tidak terekam di rantai (Pasal 31; Pasal 16 ayat (2) huruf h). Hal "
        "ini sama pada ketiga varian.",
    ]
    batas = [
        "1. Izin berlaku per pasien, sehingga pasien tidak dapat membagikan sebagian berkasnya saja (K17 keputusan "
        "kelima); dipetakan ke Pasal 11, Pasal 16 ayat (2) huruf a, Pasal 27, dan Pasal 41 ayat (1) (K41 keputusan "
        "ketiga; K42 keputusan kedua).",
        "2. Bahan yang sudah diperoleh sebelum pencabutan tidak dapat ditarik kembali, karena sudah berada di luar "
        "kendali sistem (K7 tataran ketiga; proposal hal. 74–75 dan 80).",
        "3. *Proxy* Varian 3 terpusat dan dipercaya sebagian. Kepercayaannya dalam pencabutan bersifat sekali, yaitu "
        "menghapus *kfrag* saat pencabutan (K6).",
        "4. Catatan di rantai bersifat permanen; dipetakan ke Pasal 8, Pasal 16 ayat (2) huruf g, dan Pasal 43 "
        "ayat (1) (K42 keputusan kedua).",
        "5. Peran pengendali dan prosesor Data Pribadi tidak dipetakan secara hukum.",
        "6. Penilaian ini bukan kajian hukum formal (proposal hal. 12, batasan masalah 7).",
    ]
    rujukan = [
        "- [FAKTA] Proposal hal. 45–46 menyebut hak memperoleh informasi, memperbaiki data, menarik persetujuan, dan "
        "meminta penghapusan dengan rujukan “Pasal 6–13”. Menurut gambar halaman UU, hak itu berada di Pasal 5 "
        "(hal. 5), Pasal 6 (hal. 5), Pasal 9 (hal. 6), dan Pasal 8 (hal. 6).",
        "- [KESIMPULAN] Rentang “Pasal 6–13” tidak mencakup Pasal 5. Rujukan ini sudah dicatat untuk revisi naskah "
        "(K41 keputusan ketiga) dan ditetapkan sebagai R37 (K42 keputusan kelima (c)).",
        "- [FAKTA] Proposal hal. 46 menyatakan bahwa rantai hanya menyimpan penunjuk berkas dan nilai *hash* "
        "verifikasi.",
        f"- [HASIL] Pada sistem yang dibangun, rantai juga menyimpan bahan kunci, yaitu bungkusan pada Varian 1 dan "
        f"2 serta *capsule* pada Varian 3 (D3 pada *r* = 0: {e['d3']['1']}, {e['d3']['2']}, dan {e['d3']['3']} bita; "
        "AN3), dan *event* yang memuat alamat pasien dan penerima.",
        "- [KESIMPULAN] Kalimat proposal hal. 46 itu perlu diselaraskan dengan rancangan akhir di naskah (R36, K42 "
        "keputusan kelima (b)). Karena "
        "itu, frasa “hanya penunjuk dan *hash* di rantai” pada pemetaan Pasal 8 di Rancangan AN8 tidak dipakai; "
        "baris Pasal 8 di atas menyebut isi rantai menurut sistem yang dibangun.",
    ]
    return catatan, temuan, batas, rujukan


def tabel_md(B, e):
    L = ["# AN8 — kesesuaian dengan UU No. 27 Tahun 2022 (tataran konseptual)", "",
         "Dihasilkan `analisis/an8.py` (Tahap 7, K41 AN8). Penilaian ini berada pada tataran kesesuaian konseptual "
         "(proposal hal. 80). Menurut batasan masalah 7, UU No. 27 Tahun 2022 dibahas “sebagai landasan justifikasi "
         "dan analisis kesesuaian, bukan sebagai kajian hukum formal” (proposal hal. 12).", "",
         f"[FAKTA] Kutipan dibaca dari gambar halaman berkas `{UU[0]}` ({UU[1]} bita, {UU[2]} halaman, SHA-256 "
         f"`{UU[3]}`), bukan dari lapisan teks OCR-nya (K41 tambahan versi 61). U16–U21 dibaca dengan cara yang "
         "sama pada 2 Desember 2026 (K42 keputusan kedua). Nomor halaman PDF sama dengan nomor cetak. Bukti dibaca dari tabel AN6 dan AN3 terperiksa, log skenario Sepolia jalan 1, dan kode "
         "kontrak, yang sidiknya dicocokkan.", "",
         "[FAKTA] Label dukungan (disetujui peneliti 1 Desember 2026): **ya** = kebutuhan teknis ditegakkan sistem "
         "dan, bila dapat diuji, terbukti oleh skenario; **sebagian** = hanya sebagian kebutuhan yang ditegakkan; "
         "**tidak** = tidak ditegakkan; **di luar lingkup** = kewajiban organisasi atau hukum yang tidak dapat "
         "dinilai dari sistem. Label menyatakan dukungan teknis, bukan kepatuhan hukum. Penegakan pencabutan dinilai "
         "atas data yang ditulis sesudah pencabutan; bahan yang diperoleh sebelumnya dinyatakan sebagai keterbatasan "
         "yang tetap melekat pada ketiga varian (proposal hal. 80; K7 tataran ketiga).", "",
         "## 1. Kutipan pasal", "", "| Kode | Ketentuan | Hal. | Bunyi |", "|---|---|---|---|"]
    for k, ket, hal, bunyi in KUTIPAN:
        L.append(f"| {k} | {ket} | {hal} | “{bunyi}” |")
    L += ["", "## 2. Pemetaan ke kebutuhan teknis", "",
          "Kolom “Dipetakan ke” mengikuti Rancangan AN8 dan K41 keputusan ketiga, serta K42 keputusan kedua untuk "
          "Pasal 16 ayat (2) huruf g, Pasal 27, Pasal 41 ayat (1), dan Pasal 43 ayat (1). Kolom kebutuhan teknis "
          "adalah [KESIMPULAN] Sistem D.", "",
          "| Ketentuan | Kutipan | Kedudukan | Dipetakan ke | Kebutuhan teknis |", "|---|---|---|---|---|"]
    for b in B:
        L.append(f"| {b['ketentuan']} | {', '.join(b['kutipan'])} | {b['kedudukan']} | {b['dipetakan']} | "
                 f"{b['kebutuhan']} |")
    L += ["", "## 3. Dukungan per varian", "",
          "Isi sel: label, lalu bukti. Bukti hasil uji dibaca dari `an6_skenario.csv`, `an6_m7.csv`, dan log "
          "skenario; bukti rancangan merujuk Catatan Keputusan atau kode kontrak.", "",
          "| Ketentuan | Varian 1 | Varian 2 | Varian 3 |", "|---|---|---|---|"]
    for b in B:
        L.append(f"| {b['ketentuan']} | " + " | ".join(f"**{b['sel'][v][0]}**: {b['sel'][v][1]}" for v in VARIAN)
                 + " |")
    catatan, temuan, batas, rujukan = kalimat(e)
    L += [""] + catatan
    L += ["", "## 4. Temuan", "", "Label tidak dijumlahkan menjadi skor; temuan disusun secara deskriptif.", ""]
    L += temuan + ["", "## 5. Keterbatasan yang wajib dinyatakan [FAKTA]", ""] + batas
    L += ["", "## 6. Catatan rujukan proposal", ""] + rujukan
    return "\n".join(L) + "\n"


def tulis_csv(rel, kepala, isi):
    p = an1.jalur(rel)
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)  # akhir baris CRLF
        w.writerow(kepala)
        w.writerows(isi)
    return rel


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    print("AN8 Tahap 7 (K41): kesesuaian dengan UU No. 27 Tahun 2022, tataran konseptual")
    print(f"Python {platform.python_version()} ({sys.platform})")
    p = an1.Pemeriksaan()
    try:
        t = {rel: baca_teks(rel, p) for rel in SIDIK}
        e = bukti(t, p)
        B = baris_pasal(e)
        kode = [k[0] for k in KUTIPAN]
        p.wajib("kutipan:jumlah", "21 kutipan, kode U1-U21 berurutan", ",".join(f"U{i}" for i in range(1, 22)),
                ",".join(kode))
        p.wajib("kutipan:dipakai", "setiap kutipan dipakai oleh baris pemetaan", "ya",
                "ya" if {k for b in B for k in b["kutipan"]} == set(kode) else "tidak")
        p.wajib("baris:jumlah", "16 baris untuk 14 ketentuan", "16", str(len(B)))
        sel = {b["kode"]: b["sel"] for b in B}
        p.wajib("baris:k42", "K42 kedua: Pasal 16 ayat (2) huruf g dan 43 ayat (1) tidak; Pasal 27 dan 41 ayat (1) "
                "sebagian; Pasal 27 berbukti sama dengan Pasal 16 ayat (2) huruf a", "ya",
                "ya" if all(sel["P16g"][v][0] == "tidak" and sel["P43"][v][0] == "tidak" and
                            sel["P27"][v][0] == "sebagian" and sel["P41"][v][0] == "sebagian" and
                            sel["P27"][v] == sel["P16a"][v] for v in VARIAN) else "tidak")
        p.wajib("baris:label", "setiap label termasuk empat label yang disetujui (kecuali baris justifikasi)", "ya",
                "ya" if all(b["sel"][v][0] in LABEL or (b["kode"] == "P4" and b["sel"][v][0] == "—")
                            for b in B for v in VARIAN) else "tidak")
        p.wajib("baris:cabut", "label penegakan pencabutan: Varian 1 sebagian, Varian 2 dan 3 ya (dari S2)",
                "sebagian|ya|ya", "|".join(label_cabut(e, v) for v in VARIAN))
        md = tabel_md(B, e)
        p.wajib("md:pelindungan", "tidak ada kata “perlindungan” (instruksi Project)", "0",
                str(len(re.findall("perlindungan", md, re.I))))
    except an1.Berhenti as ex:
        for b in p.gagal():
            print(f"TIDAK SESUAI  {b[0]}  harapan={b[2]}  hasil={b[3]}")
        print(f"BERHENTI: {ex}. Keluaran tidak ditulis (kode keluar 1).")
        return 1
    keluaran = [
        tulis_csv(f"{D}/an8_kutipan.csv", ["kode", "ketentuan", "halaman", "bunyi"], [list(k) for k in KUTIPAN]),
        tulis_csv(f"{D}/an8_pasal.csv", ["kode", "ketentuan", "kutipan", "kedudukan", "dipetakan_ke",
                                         "kebutuhan_teknis"] + [f"{x}_v{v}" for v in VARIAN for x in ("label", "bukti")],
                  [[b["kode"], b["ketentuan"], " ".join(b["kutipan"]), b["kedudukan"], b["dipetakan"], b["kebutuhan"]]
                   + [b["sel"][v][i] for v in VARIAN for i in (0, 1)] for b in B]),
        tulis_csv(f"{D}/an8_pemeriksaan.csv", ["butir", "uraian", "harapan", "hasil", "status"],
                  [list(b) + ["sesuai" if b[2] == b[3] else "TIDAK SESUAI"] for b in p.butir]),
    ]
    with open(an1.jalur(f"{D}/an8_tabel.md"), "w", encoding="utf-8", newline="\r\n") as fh:
        fh.write(md)
    keluaran.append(f"{D}/an8_tabel.md")
    print(f"Pemeriksaan AN8: {len(p.butir)} butir, semuanya sesuai; masukan {len(SIDIK)} berkas terperiksa.")
    print(f"  Kutipan: {len(KUTIPAN)} bagian dari 14 ketentuan; baris pemetaan: {len(B)}")
    print("  Label pencabutan (Pasal 9): " + ", ".join(f"V{v} {label_cabut(e, v)}" for v in VARIAN))
    print("Keluaran (SHA-256 berkas):")
    for rel in keluaran:
        print(f"  {rel:<34} {hashlib.sha256(an1.jalur(rel).read_bytes()).hexdigest()}")
    print("SELESAI: kode keluar 0.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
