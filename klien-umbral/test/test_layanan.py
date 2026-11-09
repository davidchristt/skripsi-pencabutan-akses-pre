"""Pengujian layanan klien-umbral (5.6b). Uji 01-08 sesuai paket usulan Varian 3 bagian 2.6;
uji 09-10 tambahan untuk kode galat dan permukaan titik akhir.

Dari folder sistem\\klien-umbral:
    .venv\\Scripts\\python -m unittest discover -s test -v

Kunci uji ditulis ke folder sementara lewat KLIEN_UMBRAL_KUNCI, tidak ke kunci/.
Pesan kegagalan sengaja tidak mencetak isi kunci rahasia.
"""

import json
import os
import secrets
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402
from umbral import Capsule, KeyFrag, PublicKey, reencrypt  # noqa: E402

import layanan  # noqa: E402

PASIEN = "0xAAAAaaaaAAAAaaaaAAAAaaaaAAAAaaaaAAAAaaaa"  # huruf campuran, untuk uji normalisasi
PENERIMA = "0x" + "b" * 40
PENERIMA_LAIN = "0x" + "c" * 40
ASAL = "http://localhost:5173"
JAHAT = "http://jahat.contoh"


def _b(heks):
    return bytes.fromhex(heks[2:])


def _h(data):
    return "0x" + data.hex()


def _aes():
    return _h(secrets.token_bytes(32))


class UjiKlienUmbral(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp(prefix="kunci-uji-")
        self.env_lama = os.environ.get("KLIEN_UMBRAL_KUNCI")
        os.environ["KLIEN_UMBRAL_KUNCI"] = self.folder
        self.klien = TestClient(layanan.app, base_url="http://127.0.0.1:8602")
        self.tanggapan = []

    def tearDown(self):
        self.klien.close()
        if self.env_lama is None:
            os.environ.pop("KLIEN_UMBRAL_KUNCI", None)
        else:
            os.environ["KLIEN_UMBRAL_KUNCI"] = self.env_lama
        shutil.rmtree(self.folder, ignore_errors=True)

    # ---- pembantu ----

    def get(self, jalur, **opsi):
        tanggapan = self.klien.get(jalur, **opsi)
        self.tanggapan.append(tanggapan)
        return tanggapan

    def post(self, jalur, badan, **opsi):
        tanggapan = self.klien.post(jalur, json=badan, **opsi)
        self.tanggapan.append(tanggapan)
        return tanggapan

    def options(self, jalur, **opsi):
        tanggapan = self.klien.options(jalur, **opsi)
        self.tanggapan.append(tanggapan)
        return tanggapan

    def sukses(self, jalur, badan):
        tanggapan = self.post(jalur, badan)
        self.assertEqual(tanggapan.status_code, 200, tanggapan.text)
        return tanggapan.json()

    def galat(self, tanggapan, status, kode):
        self.assertEqual(tanggapan.status_code, status, tanggapan.text)
        self.assertEqual(tanggapan.json()["galat"], kode)

    def kunci(self, alamat):
        return self.sukses("/kunci", {"pemilik": alamat})

    def proxy(self, capsule, kfrag, pasien, kunci_publik_penerima):
        """Meniru proxy: verifikasi kfrag dengan kunci pasien dan penerima, lalu reencrypt."""
        terverifikasi = KeyFrag.from_bytes(_b(kfrag)).verify(
            PublicKey.from_bytes(_b(pasien["kunciVerifikasi"])),
            delegating_pk=PublicKey.from_bytes(_b(pasien["kunciPublik"])),
            receiving_pk=PublicKey.from_bytes(_b(kunci_publik_penerima)),
        )
        return _h(bytes(reencrypt(capsule=Capsule.from_bytes(_b(capsule)), kfrag=terverifikasi)))

    def badan_transformasi(self, pemilik, pasien, versi, cfrag):
        return {
            "pemilik": pemilik,
            "kunciPublikPasien": pasien["kunciPublik"],
            "kunciVerifikasiPasien": pasien["kunciVerifikasi"],
            "capsule": versi["capsule"],
            "ciphertextKunci": versi["ciphertextKunci"],
            "cfrag": cfrag,
        }

    def alur_lengkap(self):
        pasien = self.kunci(PASIEN)
        penerima = self.kunci(PENERIMA)
        aes = _aes()
        versi = self.sukses("/enkripsi", {"kunciPublikPasien": pasien["kunciPublik"], "kunciAes": aes})
        dibuka_pasien = self.sukses(
            "/buka", {"pemilik": PASIEN, "capsule": versi["capsule"], "ciphertextKunci": versi["ciphertextKunci"]}
        )
        kfrag = self.sukses("/kfrag", {"pemilik": PASIEN, "kunciPublikPenerima": penerima["kunciPublik"]})
        cfrag = self.proxy(versi["capsule"], kfrag["kfrag"], pasien, penerima["kunciPublik"])
        dibuka_penerima = self.sukses("/buka-transformasi", self.badan_transformasi(PENERIMA, pasien, versi, cfrag))
        return {
            "pasien": pasien,
            "penerima": penerima,
            "aes": aes,
            "versi": versi,
            "dibuka_pasien": dibuka_pasien,
            "kfrag": kfrag,
            "cfrag": cfrag,
            "dibuka_penerima": dibuka_penerima,
        }

    # ---- uji ----

    def test_01_kunci_dibuat_sekali_dan_dipakai_ulang(self):
        kosong = {"pemilik": PASIEN, "capsule": "0x" + "00" * 98, "ciphertextKunci": "0x" + "00" * 72}
        self.galat(self.post("/buka", kosong), 404, "KunciTidakAda")
        pertama = self.kunci(PASIEN)
        self.assertTrue(pertama["baru"])
        self.assertEqual(len(_b(pertama["kunciPublik"])), 33)
        self.assertEqual(len(_b(pertama["kunciVerifikasi"])), 33)
        self.assertNotEqual(pertama["kunciPublik"], pertama["kunciVerifikasi"])
        self.assertGreaterEqual(pertama["durasiMs"], 0)
        berkas = Path(self.folder) / (PASIEN.lower() + ".json")
        self.assertTrue(berkas.is_file())
        isi_awal = berkas.read_bytes()
        isi = json.loads(isi_awal)
        self.assertEqual(sorted(isi), ["rahasiaPenanda", "rahasiaUmbral"])
        self.assertTrue(all(len(_b(nilai)) == 32 for nilai in isi.values()))
        kedua = self.kunci(PASIEN.lower())
        self.assertFalse(kedua["baru"])
        self.assertEqual(
            (kedua["kunciPublik"], kedua["kunciVerifikasi"]), (pertama["kunciPublik"], pertama["kunciVerifikasi"])
        )
        self.assertTrue(berkas.read_bytes() == isi_awal, "berkas kunci berubah pada pemanggilan kedua")
        lain = self.kunci(PENERIMA)
        self.assertTrue(lain["baru"])
        self.assertNotEqual(lain["kunciPublik"], pertama["kunciPublik"])
        self.assertEqual(self.get("/status").json()["pemilikKunci"], sorted([PASIEN.lower(), PENERIMA]))

    def test_02_tidak_ada_tanggapan_memuat_kunci_rahasia(self):
        hasil = self.alur_lengkap()
        self.kunci(PENERIMA_LAIN)
        self.get("/status")
        self.post("/buka-transformasi", self.badan_transformasi(PENERIMA_LAIN, hasil["pasien"], hasil["versi"], hasil["cfrag"]))
        self.post("/buka", {"pemilik": PENERIMA, "capsule": hasil["versi"]["capsule"], "ciphertextKunci": hasil["versi"]["ciphertextKunci"]})
        self.post("/kfrag", {"pemilik": "0x" + "d" * 40, "kunciPublikPenerima": hasil["penerima"]["kunciPublik"]})
        self.post("/kunci", {"pemilik": PASIEN, "lain": 1})
        self.get("/status", headers={"origin": JAHAT})
        rahasia = []
        for berkas in Path(self.folder).glob("*.json"):
            rahasia += [nilai[2:].lower() for nilai in json.loads(berkas.read_text(encoding="ascii")).values()]
        self.assertEqual(len(rahasia), 6)
        self.assertEqual(len(self.tanggapan), 13)
        self.assertEqual(sorted({t.status_code for t in self.tanggapan}), [200, 400, 403, 404, 422])
        for tanggapan in self.tanggapan:
            teks = (tanggapan.text + " " + " ".join(f"{k}:{v}" for k, v in tanggapan.headers.items())).lower()
            tempat = f"{tanggapan.request.method} {tanggapan.request.url.path} ({tanggapan.status_code})"
            self.assertFalse("rahasia" in teks, f"nama medan berkas kunci muncul pada {tempat}")
            for nilai in rahasia:
                self.assertFalse(nilai in teks, f"kunci rahasia muncul pada {tempat}")

    def test_03_dua_enkripsi_menghasilkan_capsule_berbeda(self):
        pasien = self.kunci(PASIEN)
        aes = _aes()
        badan = {"kunciPublikPasien": pasien["kunciPublik"], "kunciAes": aes}
        pertama = self.sukses("/enkripsi", badan)
        kedua = self.sukses("/enkripsi", badan)
        for hasil in (pertama, kedua):
            self.assertEqual(len(_b(hasil["capsule"])), 98)
            self.assertEqual(len(_b(hasil["ciphertextKunci"])), 72)
        self.assertNotEqual(pertama["capsule"], kedua["capsule"])
        self.assertNotEqual(pertama["ciphertextKunci"], kedua["ciphertextKunci"])
        for hasil in (pertama, kedua):
            dibuka = self.sukses("/buka", {"pemilik": PASIEN, "capsule": hasil["capsule"], "ciphertextKunci": hasil["ciphertextKunci"]})
            self.assertEqual(dibuka["kunciAes"], aes)

    def test_04_alur_lengkap_memberi_kunci_aes_sama(self):
        hasil = self.alur_lengkap()
        self.assertEqual(hasil["dibuka_pasien"]["kunciAes"], hasil["aes"])
        self.assertEqual(hasil["dibuka_penerima"]["kunciAes"], hasil["aes"])
        self.assertEqual(len(_b(hasil["kfrag"]["kfrag"])), 260)
        self.assertEqual(len(_b(hasil["cfrag"])), 359)
        for nama in ("versi", "dibuka_pasien", "kfrag", "dibuka_penerima"):
            self.assertGreater(hasil[nama]["durasiMs"], 0, nama)
        rincian = hasil["dibuka_penerima"]["rincianMs"]
        self.assertEqual(sorted(rincian), ["dekripsi", "verifikasiCfrag"])
        self.assertAlmostEqual(rincian["verifikasiCfrag"] + rincian["dekripsi"], hasil["dibuka_penerima"]["durasiMs"], places=6)

    def test_05_cfrag_lama_ditolak_pada_capsule_baru(self):
        hasil = self.alur_lengkap()
        aes_baru = _aes()
        versi_baru = self.sukses("/enkripsi", {"kunciPublikPasien": hasil["pasien"]["kunciPublik"], "kunciAes": aes_baru})
        tanggapan = self.post("/buka-transformasi", self.badan_transformasi(PENERIMA, hasil["pasien"], versi_baru, hasil["cfrag"]))
        self.galat(tanggapan, 422, "VerifikasiCfragGagal")
        self.assertFalse(aes_baru[2:] in tanggapan.text)
        # Pembanding: cfrag baru dari kfrag yang sama (izin belum dicabut) membuka versi baru.
        cfrag_baru = self.proxy(versi_baru["capsule"], hasil["kfrag"]["kfrag"], hasil["pasien"], hasil["penerima"]["kunciPublik"])
        dibuka = self.sukses("/buka-transformasi", self.badan_transformasi(PENERIMA, hasil["pasien"], versi_baru, cfrag_baru))
        self.assertEqual(dibuka["kunciAes"], aes_baru)

    def test_06_cfrag_untuk_penerima_lain_ditolak(self):
        hasil = self.alur_lengkap()
        self.kunci(PENERIMA_LAIN)
        tanggapan = self.post("/buka-transformasi", self.badan_transformasi(PENERIMA_LAIN, hasil["pasien"], hasil["versi"], hasil["cfrag"]))
        self.galat(tanggapan, 422, "VerifikasiCfragGagal")
        self.assertFalse(hasil["aes"][2:] in tanggapan.text)
        with self.subTest("kunci verifikasi bukan milik pasien"):
            badan = self.badan_transformasi(PENERIMA, hasil["pasien"], hasil["versi"], hasil["cfrag"])
            badan["kunciVerifikasiPasien"] = hasil["penerima"]["kunciVerifikasi"]
            self.galat(self.post("/buka-transformasi", badan), 422, "VerifikasiCfragGagal")

    def test_07_penjaga_origin_dan_host(self):
        for asal in (JAHAT, "null", "http://127.0.0.1:5173", "http://localhost:5174"):
            with self.subTest(origin=asal):
                self.galat(self.get("/status", headers={"origin": asal}), 403, "AsalDitolak")
                self.galat(self.post("/kunci", {"pemilik": PASIEN}, headers={"origin": asal}), 403, "AsalDitolak")
        self.assertEqual(list(Path(self.folder).glob("*.json")), [], "permintaan yang ditolak ternyata diproses")
        sah = self.get("/status", headers={"origin": ASAL})
        self.assertEqual(sah.status_code, 200)
        self.assertEqual(sah.headers.get("access-control-allow-origin"), ASAL)
        self.assertEqual(self.get("/status").status_code, 200)
        for host in ("jahat.contoh:8602", "127.0.0.1:8603", "localhost", "127.0.0.1"):
            with self.subTest(host=host):
                self.galat(self.get("/status", headers={"host": host}), 403, "AsalDitolak")
        for host in ("localhost:8602", "127.0.0.1:8602"):
            self.assertEqual(self.get("/status", headers={"host": host}).status_code, 200)
        pra = {"origin": ASAL, "access-control-request-method": "POST", "access-control-request-headers": "content-type"}
        pra_sah = self.options("/kunci", headers=pra)
        self.assertEqual(pra_sah.status_code, 200)
        self.assertEqual(pra_sah.headers.get("access-control-allow-origin"), ASAL)
        self.galat(self.options("/kunci", headers={**pra, "origin": JAHAT}), 403, "AsalDitolak")

    def test_08_masukan_berukuran_salah_ditolak(self):
        pasien = self.kunci(PASIEN)
        publik = pasien["kunciPublik"]
        aes = _aes()
        nol_capsule = "0x" + "00" * 98
        nol_ciphertext = "0x" + "00" * 72
        transformasi = {
            "pemilik": PENERIMA,
            "kunciPublikPasien": publik,
            "kunciVerifikasiPasien": pasien["kunciVerifikasi"],
            "capsule": nol_capsule,
            "ciphertextKunci": nol_ciphertext,
            "cfrag": "0x" + "00" * 358,
        }
        kasus = [
            ("/enkripsi", {"kunciPublikPasien": publik, "kunciAes": _h(secrets.token_bytes(31))}),
            ("/enkripsi", {"kunciPublikPasien": publik, "kunciAes": _h(secrets.token_bytes(33))}),
            ("/enkripsi", {"kunciPublikPasien": publik[:-2], "kunciAes": aes}),
            ("/enkripsi", {"kunciPublikPasien": publik[2:], "kunciAes": aes}),
            ("/enkripsi", {"kunciPublikPasien": publik, "kunciAes": "0x" + "zz" * 32}),
            ("/kfrag", {"pemilik": PASIEN, "kunciPublikPenerima": publik + "00"}),
            ("/kfrag", {"pemilik": PASIEN[:-1], "kunciPublikPenerima": publik}),
            ("/buka", {"pemilik": PASIEN, "capsule": "0x" + "00" * 97, "ciphertextKunci": nol_ciphertext}),
            ("/buka", {"pemilik": PASIEN, "capsule": nol_capsule, "ciphertextKunci": "0x" + "00" * 71}),
            ("/buka-transformasi", transformasi),
            ("/kunci", {"pemilik": "0x" + "a" * 39}),
            ("/kunci", {}),
            ("/kunci", {"pemilik": PASIEN, "lain": 1}),
            ("/kunci", {"pemilik": 12345}),
        ]
        for jalur, badan in kasus:
            with self.subTest(jalur=jalur, medan=sorted(badan)):
                tanggapan = self.post(jalur, badan)
                self.galat(tanggapan, 400, "MasukanTidakSah")
                for nilai in badan.values():
                    if isinstance(nilai, str) and len(nilai) > 12:
                        self.assertFalse(nilai.lower().removeprefix("0x") in tanggapan.text.lower(), "nilai masukan disalin ke tanggapan")
        with self.subTest("badan bukan JSON"):
            tanggapan = self.klien.post("/kunci", content=b"bukan json", headers={"content-type": "application/json"})
            self.tanggapan.append(tanggapan)
            self.galat(tanggapan, 400, "MasukanTidakSah")

    def test_09_masukan_rusak_berukuran_benar(self):
        hasil = self.alur_lengkap()
        pasien = hasil["pasien"]
        versi = hasil["versi"]
        bukan_titik = "0x02" + "ff" * 32
        with self.subTest("kunci publik bukan titik kurva"):
            self.galat(self.post("/enkripsi", {"kunciPublikPasien": bukan_titik, "kunciAes": hasil["aes"]}), 400, "MasukanTidakSah")
            self.galat(self.post("/kfrag", {"pemilik": PASIEN, "kunciPublikPenerima": bukan_titik}), 400, "MasukanTidakSah")
        with self.subTest("capsule rusak"):
            versi_lain = self.sukses("/enkripsi", {"kunciPublikPasien": pasien["kunciPublik"], "kunciAes": _aes()})
            sambungan = _h(_b(versi["capsule"])[:33] + _b(versi_lain["capsule"])[33:])
            for capsule in ("0x" + "00" * 98, sambungan):
                badan = {"pemilik": PASIEN, "capsule": capsule, "ciphertextKunci": versi["ciphertextKunci"]}
                self.galat(self.post("/buka", badan), 422, "CapsuleTidakSah")
        with self.subTest("ciphertext kunci diubah"):
            rusak = bytearray(_b(versi["ciphertextKunci"]))
            rusak[-1] ^= 1
            badan = {"pemilik": PASIEN, "capsule": versi["capsule"], "ciphertextKunci": _h(bytes(rusak))}
            self.galat(self.post("/buka", badan), 422, "DekripsiGagal")
            badan = self.badan_transformasi(PENERIMA, pasien, versi, hasil["cfrag"])
            badan["ciphertextKunci"] = _h(bytes(rusak))
            self.galat(self.post("/buka-transformasi", badan), 422, "DekripsiGagal")
        with self.subTest("cfrag tidak dapat diurai"):
            badan = self.badan_transformasi(PENERIMA, pasien, versi, "0x" + "00" * 359)
            self.galat(self.post("/buka-transformasi", badan), 422, "VerifikasiCfragGagal")
        with self.subTest("capsule asli hanya dibuka pasien"):
            badan = {"pemilik": PENERIMA, "capsule": versi["capsule"], "ciphertextKunci": versi["ciphertextKunci"]}
            self.galat(self.post("/buka", badan), 422, "DekripsiGagal")

    def test_10_hanya_titik_akhir_rancangan(self):
        rute = sorted((r.path, tuple(sorted(r.methods))) for r in layanan.app.routes if getattr(r, "methods", None))
        self.assertEqual(
            rute,
            sorted(
                [
                    ("/status", ("GET",)),
                    ("/kunci", ("POST",)),
                    ("/enkripsi", ("POST",)),
                    ("/kfrag", ("POST",)),
                    ("/buka", ("POST",)),
                    ("/buka-transformasi", ("POST",)),
                ]
            ),
        )
        for jalur in ("/docs", "/redoc", "/openapi.json"):
            self.assertEqual(self.get(jalur).status_code, 404, jalur)


if __name__ == "__main__":
    unittest.main()
