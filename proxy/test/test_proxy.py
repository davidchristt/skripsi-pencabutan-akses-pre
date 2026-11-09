"""Pengujian proxy Varian 3 (5.5). Uji 01–09 sesuai paket usulan Varian 3 bagian 3.5; uji 07d dan 10–13 tambahan
(pilihan I, penjaga Origin dan Host, jumlah RPC dan kode galat, permukaan, URL Sepolia tidak bocor).

Butuh simpul Hardhat yang menyala dan artefak kompilasi VarianPRE:
    (jendela lain, dari sistem\\blockchain) npx hardhat node
    (dari sistem\\proxy) .venv\\Scripts\\python -m unittest discover -s test -v
Setiap uji memasang kontrak VarianPRE baru dari akun Hardhat nomor 10, 12, dan 13, sehingga akun Pasien, Rumah Sakit,
dan Dokter di MetaMask tidak tersentuh. Konfigurasi dan data kfrag uji ditulis ke folder sementara, bukan ke data/.
Pesan kegagalan sengaja tidak mencetak isi kfrag.
"""

import hashlib
import json
import os
import secrets
import shutil
import sys
import tempfile
import time
import traceback
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402
from umbral import CapsuleFrag, Capsule, SecretKey, Signer, decrypt_reencrypted, encrypt, generate_kfrags  # noqa: E402
from web3 import HTTPProvider, Web3  # noqa: E402

import layanan  # noqa: E402
import rantai as modul_rantai  # noqa: E402

ARTEFAK = Path(__file__).resolve().parents[2] / "blockchain" / "artifacts" / "contracts" / "VarianPRE.sol" / "VarianPRE.json"
ASAL = "http://localhost:5173"
VARIABEL = ("JARINGAN_PROXY", "PROXY_KONFIGURASI", "PROXY_DATA", "PROXY_ENV", "PROXY_SELANG_PEMANTAU")
w3 = None
ART = None


def setUpModule():
    global w3, ART
    w3 = Web3(HTTPProvider(modul_rantai.URL_LOCALHOST))
    if not w3.is_connected():
        raise RuntimeError("Simpul Hardhat tidak terjangkau di 127.0.0.1:8545; jalankan npx hardhat node dari sistem\\blockchain")
    if w3.eth.chain_id != 31337:
        raise RuntimeError("Uji hanya boleh berjalan di simpul Hardhat lokal (chainId 31337)")
    if not ARTEFAK.is_file():
        raise RuntimeError("Artefak VarianPRE tidak ada; jalankan npx hardhat compile dari sistem\\blockchain")
    ART = json.loads(ARTEFAK.read_text(encoding="utf-8"))


def _h(data):
    return "0x" + data.hex()


def _sidik_artefak():
    return hashlib.sha256(bytes.fromhex(ART["deployedBytecode"][2:])).hexdigest()


class Dunia:
    """Satu kontrak VarianPRE baru; pasien, penerima, dan penerima lain sudah mendaftarkan kunci uji."""

    def __init__(self, daftar_verifikasi=True):
        akun = w3.eth.accounts
        self.pasien, self.penerima, self.lain = akun[10], akun[12], akun[13]
        tx = w3.eth.contract(abi=ART["abi"], bytecode=ART["bytecode"]).constructor().transact({"from": self.pasien})
        penerimaan = w3.eth.wait_for_transaction_receipt(tx)
        self.alamat = penerimaan.contractAddress
        self.blok = penerimaan.blockNumber
        self.k = w3.eth.contract(address=self.alamat, abi=ART["abi"])
        self.sk = {x: SecretKey.random() for x in (self.pasien, self.penerima, self.lain)}
        self.penanda = SecretKey.random()
        self.kirim(self.pasien, "daftarkanKunciPublik", bytes(self.sk[self.pasien].public_key()))
        if daftar_verifikasi:
            self.kirim(self.pasien, "daftarkanKunciVerifikasi", bytes(self.penanda.public_key()))
        for x in (self.penerima, self.lain):
            self.kirim(x, "daftarkanKunciPublik", bytes(self.sk[x].public_key()))

    def kirim(self, dari, fungsi, *argumen):
        tx = getattr(self.k.functions, fungsi)(*argumen).transact({"from": dari})
        penerimaan = w3.eth.wait_for_transaction_receipt(tx)
        assert penerimaan.status == 1, fungsi
        return penerimaan

    def berkas_baru(self):
        aes = secrets.token_bytes(32)
        capsule, ct = encrypt(self.sk[self.pasien].public_key(), aes)
        self.kirim(self.pasien, "daftarBerkas", self.pasien, "Qm" + "a" * 44, secrets.token_bytes(32), bytes(capsule) + ct)
        return self.k.functions.jumlahBerkas().call(), aes

    def versi_baru(self, id_berkas):
        aes = secrets.token_bytes(32)
        capsule, ct = encrypt(self.sk[self.pasien].public_key(), aes)
        self.kirim(self.pasien, "tambahVersi", id_berkas, "Qm" + "b" * 44, secrets.token_bytes(32), bytes(capsule) + ct)
        return self.k.functions.jumlahVersi(id_berkas).call() - 1, aes

    def beri(self, penerima):
        self.kirim(self.pasien, "berikanIzin", penerima, False)

    def cabut(self, penerima):
        self.kirim(self.pasien, "cabutIzin", penerima)

    def kfrag(self, penerima, penanda=None):
        kfrags = generate_kfrags(
            delegating_sk=self.sk[self.pasien], receiving_pk=self.sk[penerima].public_key(),
            signer=Signer(penanda or self.penanda), threshold=1, shares=1,
        )
        return bytes(kfrags[0])

    def buka(self, id_berkas, versi_ke, cfrag_h, penerima):
        _, bahan = self.k.functions.bahanKunci(id_berkas, versi_ke).call()
        capsule = Capsule.from_bytes(bytes(bahan)[:98])
        cfrag = CapsuleFrag.from_bytes(bytes.fromhex(cfrag_h[2:])).verify(
            capsule, verifying_pk=self.penanda.public_key(),
            delegating_pk=self.sk[self.pasien].public_key(), receiving_pk=self.sk[penerima].public_key(),
        )
        return decrypt_reencrypted(
            receiving_sk=self.sk[penerima], delegating_pk=self.sk[self.pasien].public_key(),
            capsule=capsule, verified_cfrags=[cfrag], ciphertext=bytes(bahan)[98:],
        )

    def konfigurasi(self, folder, **ubah):
        isi = {"jaringan": "localhost", "chainId": 31337, "alamatKontrak": self.alamat,
               "blokPemasangan": self.blok, "sidikKode": _sidik_artefak()}
        isi.update(ubah)
        jalur = Path(folder) / f"konfigurasi-{secrets.token_hex(4)}.json"
        jalur.write_text(json.dumps(isi), encoding="utf-8")
        return jalur


class UjiProxy(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp(prefix="proxy-uji-")
        self.env_lama = {k: os.environ.get(k) for k in VARIABEL}
        self.dunia = Dunia()
        self.atur(selang="3600")
        self.tanggapan = []

    def tearDown(self):
        for kunci, nilai in self.env_lama.items():
            if nilai is None:
                os.environ.pop(kunci, None)
            else:
                os.environ[kunci] = nilai
        shutil.rmtree(self.folder, ignore_errors=True)

    def atur(self, dunia=None, selang=None, **ubah):
        dunia = dunia or self.dunia
        os.environ["JARINGAN_PROXY"] = "localhost"
        os.environ["PROXY_KONFIGURASI"] = str(dunia.konfigurasi(self.folder, **ubah))
        os.environ["PROXY_DATA"] = str(Path(self.folder) / "data")
        os.environ.pop("PROXY_ENV", None)
        if selang is not None:
            os.environ["PROXY_SELANG_PEMANTAU"] = selang

    def proxy(self):
        return TestClient(layanan.app, base_url="http://127.0.0.1:8601")

    def post(self, klien, jalur, badan, **opsi):
        tanggapan = klien.post(jalur, json=badan, **opsi)
        self.tanggapan.append(tanggapan)
        return tanggapan

    def galat(self, tanggapan, status, kode):
        self.assertEqual(tanggapan.status_code, status, tanggapan.text)
        self.assertEqual(tanggapan.json()["galat"], kode)

    def kirim_kfrag(self, klien, kfrag, penerima=None):
        return self.post(klien, "/kfrag", {"pasien": self.dunia.pasien, "penerima": penerima or self.dunia.penerima, "kfrag": _h(kfrag)})

    def jumlah(self, klien):
        return klien.get("/status").json()["jumlahKfrag"]

    def berkas_kfrag(self):
        folder = Path(self.folder) / "data" / f"31337-{self.dunia.alamat.lower()}"
        return folder / f"{self.dunia.pasien.lower()}_{self.dunia.penerima.lower()}.kfrag"

    # ---- uji paket bagian 3.5 ----

    def test_01_penjaga_chainid_dan_sidik_kode(self):
        self.assertEqual(hashlib.sha256(bytes(w3.eth.get_code(self.dunia.alamat))).hexdigest(), _sidik_artefak())
        kasus = [({"chainId": 1}, "chainId"), ({"sidikKode": "00" * 32}, "kode"), ({"alamatKontrak": self.dunia.lain}, "kode")]
        for ubah, kata in kasus:
            with self.subTest(ubah=sorted(ubah)):
                self.atur(**ubah)
                with self.assertRaises(RuntimeError) as konteks:
                    with self.proxy():
                        pass
                self.assertIn(kata, str(konteks.exception))
        self.atur()
        with self.proxy() as klien:
            status = klien.get("/status").json()
        self.assertTrue(status["sidikKodeCocok"])
        self.assertEqual(status["alamatKontrak"], self.dunia.alamat)

    def test_02_alamat_kontrak_dalam_permintaan_ditolak(self):
        id_berkas, _ = self.dunia.berkas_baru()
        self.dunia.beri(self.dunia.penerima)
        tiruan = self.dunia.lain
        with self.proxy() as klien:
            kasus = [
                ("/transformasi", {"idBerkas": id_berkas, "versiKe": 0, "penerima": self.dunia.penerima, "alamatKontrak": tiruan}),
                ("/kfrag", {"pasien": self.dunia.pasien, "penerima": self.dunia.penerima,
                            "kfrag": _h(self.dunia.kfrag(self.dunia.penerima)), "kontrak": tiruan}),
                ("/pencabutan", {"pasien": self.dunia.pasien, "penerima": self.dunia.penerima, "alamatKontrak": tiruan}),
            ]
            for jalur, badan in kasus:
                with self.subTest(jalur=jalur):
                    self.galat(self.post(klien, jalur, badan), 422, "MedanTambahan")
            self.assertEqual(self.jumlah(klien), 0)

    def test_03_kfrag_sebelum_izin_ditolak(self):
        kfrag = self.dunia.kfrag(self.dunia.penerima)
        with self.proxy() as klien:
            self.galat(self.kirim_kfrag(klien, kfrag), 403, "IzinTidakAktif")
            self.assertEqual(self.jumlah(klien), 0)
            self.dunia.beri(self.dunia.penerima)
            tanggapan = self.kirim_kfrag(klien, kfrag)
            self.assertEqual(tanggapan.status_code, 200, tanggapan.text)
            self.assertTrue(tanggapan.json()["disimpan"])
            self.assertEqual(self.jumlah(klien), 1)

    def test_04_kfrag_tidak_sah_ditolak(self):
        self.dunia.beri(self.dunia.penerima)
        with self.proxy() as klien:
            with self.subTest("kunci tanda tangan bukan milik pasien"):
                self.galat(self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.penerima, penanda=SecretKey.random())), 422, "KfragTidakSah")
            with self.subTest("kfrag untuk penerima lain"):
                self.galat(self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.lain)), 422, "KfragTidakSah")
            with self.subTest("ukuran salah"):
                self.galat(self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.penerima)[:-1]), 400, "MasukanTidakSah")
            self.assertEqual(self.jumlah(klien), 0)
        with self.subTest("kunci verifikasi pasien belum terdaftar"):
            dunia = Dunia(daftar_verifikasi=False)
            dunia.beri(dunia.penerima)
            self.atur(dunia=dunia)
            with self.proxy() as klien:
                badan = {"pasien": dunia.pasien, "penerima": dunia.penerima, "kfrag": _h(dunia.kfrag(dunia.penerima))}
                self.galat(self.post(klien, "/kfrag", badan), 409, "KunciBelumTerdaftar")

    def test_05_transformasi_berhasil_untuk_penerima_aktif(self):
        id_berkas, aes = self.dunia.berkas_baru()
        self.dunia.beri(self.dunia.penerima)
        with self.proxy() as klien:
            self.assertEqual(self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.penerima)).status_code, 200)
            hasil = self.post(klien, "/transformasi", {"idBerkas": id_berkas, "versiKe": 0, "penerima": self.dunia.penerima})
            self.assertEqual(hasil.status_code, 200, hasil.text)
            badan = hasil.json()
            self.assertEqual(len(bytes.fromhex(badan["cfrag"][2:])), 359)
            self.assertGreater(badan["durasiMs"], 0)
            self.assertEqual(badan["rpc"], 2)
            self.assertEqual(self.dunia.buka(id_berkas, 0, badan["cfrag"], self.dunia.penerima), aes)
            # Versi baru sesudah kfrag dibuat tetap terbuka dengan kfrag yang sama (kfrag tidak terikat berkas, U1)
            versi, aes_baru = self.dunia.versi_baru(id_berkas)
            hasil = self.post(klien, "/transformasi", {"idBerkas": id_berkas, "versiKe": versi, "penerima": self.dunia.penerima})
            self.assertEqual(self.dunia.buka(id_berkas, versi, hasil.json()["cfrag"], self.dunia.penerima), aes_baru)

    def test_06_s2_proxy_penerima_dicabut_ditolak_dan_kfrag_terhapus(self):
        id_berkas, _ = self.dunia.berkas_baru()
        self.dunia.beri(self.dunia.penerima)
        with self.proxy() as klien:
            self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.penerima))
            self.dunia.cabut(self.dunia.penerima)
            versi, _ = self.dunia.versi_baru(id_berkas)
            self.assertEqual(self.jumlah(klien), 1)  # pemantau tidak berjalan pada uji ini
            badan = {"idBerkas": id_berkas, "versiKe": versi, "penerima": self.dunia.penerima}
            self.galat(self.post(klien, "/transformasi", badan), 403, "IzinTidakAktif")
            self.assertEqual(self.jumlah(klien), 0)
            badan["versiKe"] = 0
            self.galat(self.post(klien, "/transformasi", badan), 403, "IzinTidakAktif")

    def test_07a_hapus_lewat_event_pemantau(self):
        self.atur(selang="0.2")
        self.dunia.beri(self.dunia.penerima)
        with self.proxy() as klien:
            self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.penerima))
            self.assertEqual(self.jumlah(klien), 1)
            self.dunia.cabut(self.dunia.penerima)
            batas = time.monotonic() + 10
            while self.jumlah(klien) and time.monotonic() < batas:
                time.sleep(0.1)
            self.assertEqual(self.jumlah(klien), 0, "pemantau tidak menghapus kfrag dalam 10 detik")

    def test_07b_hapus_lewat_post_pencabutan(self):
        self.dunia.beri(self.dunia.penerima)
        badan = {"pasien": self.dunia.pasien, "penerima": self.dunia.penerima}
        with self.proxy() as klien:
            self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.penerima))
            self.assertEqual(self.post(klien, "/pencabutan", badan).json(), {"dihapus": False, "izinAktif": True})
            self.assertEqual(self.jumlah(klien), 1)
            self.dunia.cabut(self.dunia.penerima)
            self.assertEqual(self.post(klien, "/pencabutan", badan).json(), {"dihapus": True, "izinAktif": False})
            self.assertEqual(self.jumlah(klien), 0)
            self.assertEqual(self.post(klien, "/pencabutan", badan).json(), {"dihapus": False, "izinAktif": False})

    def test_07c_hapus_lewat_rekonsiliasi_saat_menyala(self):
        self.dunia.beri(self.dunia.penerima)
        with self.proxy() as klien:
            self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.penerima))
            self.assertEqual(self.jumlah(klien), 1)
        self.dunia.cabut(self.dunia.penerima)  # proxy mati: event ini tidak terpantau
        with self.proxy() as klien:
            self.assertEqual(self.jumlah(klien), 0)

    def test_07d_event_lama_tidak_menghapus_kfrag_izin_ulang(self):
        self.dunia.beri(self.dunia.penerima)
        with self.proxy() as klien:
            pemantau = layanan.app.state.proxy.pemantau
            self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.penerima))
            self.dunia.cabut(self.dunia.penerima)
            self.dunia.beri(self.dunia.penerima)  # pemberian izin ulang sebelum event pencabutan diproses
            kfrag_baru = self.dunia.kfrag(self.dunia.penerima)
            self.assertEqual(self.kirim_kfrag(klien, kfrag_baru).status_code, 200)
            pemantau.sekali()
            self.assertEqual(self.jumlah(klien), 1)
            self.assertTrue(self.berkas_kfrag().read_bytes() == kfrag_baru, "kfrag izin ulang terhapus atau tertukar")
            self.dunia.cabut(self.dunia.penerima)
            pemantau.sekali()
            self.assertEqual(self.jumlah(klien), 0)

    def test_08_rantai_baru_mengosongkan_ruang_nama(self):
        self.dunia.beri(self.dunia.penerima)
        with self.proxy() as klien:
            self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.penerima))
            self.assertEqual(self.jumlah(klien), 1)
        jalur = self.berkas_kfrag().parent / "keadaan.json"
        keadaan = json.loads(jalur.read_text(encoding="ascii"))
        hash_asli = keadaan["hashBlok0"]
        keadaan["hashBlok0"] = "0x" + "11" * 32  # seolah simpul dinyalakan ulang: chainId dan alamat sama, rantai baru
        jalur.write_text(json.dumps(keadaan), encoding="ascii")
        with self.proxy() as klien:
            self.assertEqual(self.jumlah(klien), 0)
        self.assertEqual(json.loads(jalur.read_text(encoding="ascii"))["hashBlok0"], hash_asli)

    def test_09_pemberian_izin_ulang_mengganti_kfrag(self):
        self.dunia.beri(self.dunia.penerima)
        with self.proxy() as klien:
            kfrag1, kfrag2 = self.dunia.kfrag(self.dunia.penerima), self.dunia.kfrag(self.dunia.penerima)
            sidik1 = self.kirim_kfrag(klien, kfrag1).json()["sidik"]
            sidik2 = self.kirim_kfrag(klien, kfrag2).json()["sidik"]
            self.assertNotEqual(sidik1, sidik2)
            self.assertEqual(self.jumlah(klien), 1)
            self.assertEqual(hashlib.sha256(self.berkas_kfrag().read_bytes()).hexdigest()[:16], sidik2)
            self.dunia.cabut(self.dunia.penerima)
            self.post(klien, "/pencabutan", {"pasien": self.dunia.pasien, "penerima": self.dunia.penerima})
            self.dunia.beri(self.dunia.penerima)  # K17 kelima: pemberian ulang sesudah dicabut
            kfrag3 = self.dunia.kfrag(self.dunia.penerima)
            sidik3 = self.kirim_kfrag(klien, kfrag3).json()["sidik"]
            self.assertEqual(hashlib.sha256(self.berkas_kfrag().read_bytes()).hexdigest()[:16], sidik3)

    # ---- uji tambahan ----

    def test_10_penjaga_origin_dan_host(self):
        with self.proxy() as klien:
            for asal in ("http://jahat.contoh", "null", "http://127.0.0.1:5173"):
                with self.subTest(origin=asal):
                    self.galat(klien.get("/status", headers={"origin": asal}), 403, "AsalDitolak")
                    badan = {"pasien": self.dunia.pasien, "penerima": self.dunia.penerima}
                    self.galat(klien.post("/pencabutan", json=badan, headers={"origin": asal}), 403, "AsalDitolak")
            for host in ("jahat.contoh:8601", "127.0.0.1:8602", "localhost"):
                with self.subTest(host=host):
                    self.galat(klien.get("/status", headers={"host": host}), 403, "AsalDitolak")
            sah = klien.get("/status", headers={"origin": ASAL})
            self.assertEqual(sah.status_code, 200)
            self.assertEqual(sah.headers.get("access-control-allow-origin"), ASAL)
            self.assertEqual(klien.get("/status", headers={"host": "localhost:8601"}).status_code, 200)

    def test_11_jumlah_rpc_dan_kode_galat(self):
        id_berkas, _ = self.dunia.berkas_baru()
        self.dunia.beri(self.dunia.penerima)
        with self.proxy() as klien:
            badan = {"idBerkas": id_berkas, "versiKe": 0, "penerima": self.dunia.penerima}
            self.galat(self.post(klien, "/transformasi", badan), 404, "KfragTidakAda")
            self.kirim_kfrag(klien, self.dunia.kfrag(self.dunia.penerima))
            for _ in range(3):
                self.assertEqual(self.post(klien, "/transformasi", badan).json()["rpc"], 2)
            self.galat(self.post(klien, "/transformasi", dict(badan, idBerkas=99)), 404, "BerkasTidakAda")
            self.galat(self.post(klien, "/transformasi", dict(badan, versiKe=5)), 404, "VersiTidakAda")
            for salah in (dict(badan, penerima="0x123"), dict(badan, idBerkas=0), dict(badan, versiKe="0"), dict(badan, idBerkas=True)):
                with self.subTest(salah=sorted(salah.items())):
                    self.galat(self.post(klien, "/transformasi", salah), 400, "MasukanTidakSah")
            keadaan = layanan.app.state.proxy

            def putus(*_argumen):
                raise modul_rantai.RantaiTidakTerjangkau("simpul RPC tidak terjangkau")

            asli = keadaan.rantai.izin_aktif
            keadaan.rantai.izin_aktif = putus
            try:
                badan_cabut = {"pasien": self.dunia.pasien, "penerima": self.dunia.penerima}
                self.galat(self.post(klien, "/pencabutan", badan_cabut), 503, "RantaiTidakTerjangkau")
            finally:
                keadaan.rantai.izin_aktif = asli

    def test_12_status_dan_permukaan(self):
        id_berkas, _ = self.dunia.berkas_baru()
        self.dunia.beri(self.dunia.penerima)
        kfrag = self.dunia.kfrag(self.dunia.penerima)
        with self.proxy() as klien:
            self.kirim_kfrag(klien, kfrag)
            self.post(klien, "/transformasi", {"idBerkas": id_berkas, "versiKe": 0, "penerima": self.dunia.penerima})
            status = klien.get("/status")
            self.tanggapan.append(status)
            self.assertEqual(sorted(status.json()), ["alamatKontrak", "blokTerakhirDipantau", "chainId", "jaringan", "jumlahKfrag", "sidikKodeCocok"])
            for tanggapan in self.tanggapan:
                self.assertFalse(kfrag.hex() in tanggapan.text.lower(), f"isi kfrag muncul pada {tanggapan.request.url.path}")
            rute = sorted((r.path, tuple(sorted(r.methods))) for r in layanan.app.routes if getattr(r, "methods", None))
            self.assertEqual(rute, [("/kfrag", ("POST",)), ("/pencabutan", ("POST",)), ("/status", ("GET",)), ("/transformasi", ("POST",))])
            for jalur in ("/docs", "/redoc", "/openapi.json"):
                self.assertEqual(klien.get(jalur).status_code, 404, jalur)
        artefak = {(e.get("type"), e.get("name")): e for e in ART["abi"]}
        for entri in modul_rantai.ABI:
            with self.subTest(abi=entri["name"]):
                asli = artefak[(entri["type"], entri["name"])]
                self.assertEqual([i["type"] for i in entri["inputs"]], [i["type"] for i in asli["inputs"]])
                if entri["type"] == "function":
                    self.assertEqual([o["type"] for o in entri["outputs"]], [o["type"] for o in asli["outputs"]])
                else:
                    self.assertEqual([i["indexed"] for i in entri["inputs"]], [i["indexed"] for i in asli["inputs"]])

    def test_13_url_sepolia_tidak_bocor(self):
        rahasia = "kunci-rahasia-uji-" + secrets.token_hex(4)
        env = Path(self.folder) / ".env"
        env.write_text(f"# templat\nSEPOLIA_RPC_URL=http://127.0.0.1:1/v2/{rahasia}\n", encoding="utf-8")
        self.assertTrue(modul_rantai.baca_env(env)["SEPOLIA_RPC_URL"].endswith(rahasia))
        with self.assertRaises(modul_rantai.RantaiTidakTerjangkau) as konteks:
            modul_rantai.Rantai(f"http://127.0.0.1:1/v2/{rahasia}", self.dunia.alamat).blok_terbaru()
        teks = "".join(traceback.format_exception(konteks.exception))
        self.assertFalse(rahasia in teks, "URL RPC tercetak pada galat")
        self.atur(jaringan="sepolia", chainId=11155111)
        os.environ["JARINGAN_PROXY"] = "sepolia"
        os.environ["PROXY_ENV"] = str(env)
        with self.assertRaises(RuntimeError) as konteks:
            with self.proxy():
                pass
        teks = "".join(traceback.format_exception(konteks.exception))
        self.assertIn("tidak terjangkau", str(konteks.exception))
        self.assertFalse(rahasia in teks, "URL RPC tercetak saat proxy gagal menyala")


if __name__ == "__main__":
    unittest.main()
