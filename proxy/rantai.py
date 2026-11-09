"""Akses rantai proxy Varian 3 lewat web3.py 8.0.0 (K36 II dan VII; paket usulan Varian 3 bagian 3.1–3.4).

Jumlah RPC (pilihan H): setiap permintaan JSON-RPC yang benar-benar dikirim ke simpul dihitung di `_make_request`,
sehingga permintaan tersembunyi pustaka ikut terhitung. eth_chainId disimpan dalam cache penyedia
(`cache_allowed_requests`), karena web3.py 8.0.0 tanpa cache mengirim eth_chainId dua kali untuk setiap eth_call;
chainId diperiksa sekali saat proxy menyala (penjaga kontrak tiruan). URL RPC tidak pernah dicetak, karena URL Sepolia
memuat kunci API (K31).
"""

import contextvars
import hashlib
from contextlib import contextmanager

import requests
from web3 import HTTPProvider, Web3
from web3.exceptions import ContractLogicError, ProviderConnectionError

URL_LOCALHOST = "http://127.0.0.1:8545"

# ABI minimal: hanya yang dibaca proxy. Kecocokannya dengan artefak VarianPRE diperiksa pengujian (uji 12).
ABI = [
    {"type": "function", "name": "izinAktif", "stateMutability": "view",
     "inputs": [{"name": "pasien", "type": "address"}, {"name": "pemegang", "type": "address"}],
     "outputs": [{"name": "", "type": "bool"}]},
    {"type": "function", "name": "kunciPublik", "stateMutability": "view",
     "inputs": [{"name": "", "type": "address"}], "outputs": [{"name": "", "type": "bytes"}]},
    {"type": "function", "name": "kunciVerifikasi", "stateMutability": "view",
     "inputs": [{"name": "", "type": "address"}], "outputs": [{"name": "", "type": "bytes"}]},
    {"type": "function", "name": "bahanKunci", "stateMutability": "view",
     "inputs": [{"name": "idBerkas", "type": "uint256"}, {"name": "versiKe", "type": "uint256"}],
     "outputs": [{"name": "pasien", "type": "address"}, {"name": "bahan", "type": "bytes"}]},
    {"type": "event", "name": "IzinDicabut", "anonymous": False,
     "inputs": [{"name": "pasien", "type": "address", "indexed": True},
                {"name": "penerima", "type": "address", "indexed": True}]},
]

PEMILIH_BERKAS_TIDAK_ADA = "0x" + Web3.keccak(text="BerkasTidakAda()").hex().removeprefix("0x")[:8]
PEMILIH_VERSI_TIDAK_ADA = "0x" + Web3.keccak(text="VersiTidakAda()").hex().removeprefix("0x")[:8]
GALAT_JARINGAN = (requests.exceptions.RequestException, ProviderConnectionError, ConnectionError, TimeoutError, OSError)

_hitungan = contextvars.ContextVar("hitungan_rpc", default=None)


class RantaiTidakTerjangkau(Exception):
    """Simpul RPC tidak terjangkau. Pesannya tidak pernah memuat URL."""


class BerkasTidakAda(Exception):
    pass


class VersiTidakAda(Exception):
    pass


class _PenyediaTerhitung(HTTPProvider):
    def _make_request(self, method, request_data):
        wadah = _hitungan.get()
        if wadah is not None:
            wadah[0] += 1
        return super()._make_request(method, request_data)


@contextmanager
def hitung_rpc():
    """Menghitung permintaan RPC yang dikirim di dalam blok ini, pada utas yang sama."""
    wadah = [0]
    token = _hitungan.set(wadah)
    try:
        yield wadah
    finally:
        _hitungan.reset(token)


def baca_env(jalur):
    """Pengurai kecil berkas .env (KUNCI=nilai) tanpa pustaka tambahan. Nilai tidak pernah dicetak."""
    nilai = {}
    for baris in jalur.read_text(encoding="utf-8").splitlines():
        baris = baris.strip()
        if not baris or baris.startswith("#") or "=" not in baris:
            continue
        kunci, isi = baris.split("=", 1)
        nilai[kunci.strip()] = isi.strip().strip('"').strip("'")
    return nilai


def url_rpc(jaringan, jalur_env):
    if jaringan == "localhost":
        return URL_LOCALHOST
    if jaringan == "sepolia":
        if not jalur_env.is_file():
            raise RuntimeError("proxy/.env tidak ada; SEPOLIA_RPC_URL diisi peneliti sendiri")
        url = baca_env(jalur_env).get("SEPOLIA_RPC_URL", "")
        if not url:
            raise RuntimeError("SEPOLIA_RPC_URL kosong di proxy/.env")
        return url
    raise RuntimeError("JARINGAN_PROXY harus localhost atau sepolia")


def _pemilih(galat):
    data = getattr(galat, "data", None)
    if isinstance(data, dict):
        data = data.get("data")
    return data[:10].lower() if isinstance(data, str) else None


class Rantai:
    """Satu sambungan RPC ke satu kontrak VarianPRE. Proxy memakai dua: untuk permintaan dan untuk pemantau."""

    def __init__(self, url, alamat_kontrak):
        penyedia = _PenyediaTerhitung(url, request_kwargs={"timeout": 15}, cache_allowed_requests=True)
        self.w3 = Web3(penyedia)
        self.alamat = Web3.to_checksum_address(alamat_kontrak)
        self.kontrak = self.w3.eth.contract(address=self.alamat, abi=ABI)

    def _jalankan(self, fungsi):
        try:
            return fungsi()
        except ContractLogicError:
            raise
        except GALAT_JARINGAN:
            raise RantaiTidakTerjangkau("simpul RPC tidak terjangkau") from None

    def chain_id(self):
        return self._jalankan(lambda: self.w3.eth.chain_id)

    def sidik_kode(self):
        kode = self._jalankan(lambda: self.w3.eth.get_code(self.alamat))
        return hashlib.sha256(bytes(kode)).hexdigest()

    def hash_blok0(self):
        blok = self._jalankan(lambda: self.w3.eth.get_block(0))
        return "0x" + bytes(blok["hash"]).hex()

    def blok_terbaru(self):
        return self._jalankan(lambda: self.w3.eth.block_number)

    def izin_aktif(self, pasien, penerima):
        fungsi = self.kontrak.functions.izinAktif(Web3.to_checksum_address(pasien), Web3.to_checksum_address(penerima))
        return bool(self._jalankan(fungsi.call))

    def kunci_publik(self, alamat):
        return bytes(self._jalankan(self.kontrak.functions.kunciPublik(Web3.to_checksum_address(alamat)).call))

    def kunci_verifikasi(self, alamat):
        return bytes(self._jalankan(self.kontrak.functions.kunciVerifikasi(Web3.to_checksum_address(alamat)).call))

    def bahan_kunci(self, id_berkas, versi_ke):
        try:
            pasien, bahan = self._jalankan(self.kontrak.functions.bahanKunci(id_berkas, versi_ke).call)
        except ContractLogicError as galat:
            pemilih = _pemilih(galat)
            if pemilih == PEMILIH_BERKAS_TIDAK_ADA:
                raise BerkasTidakAda() from None
            if pemilih == PEMILIH_VERSI_TIDAK_ADA:
                raise VersiTidakAda() from None
            raise
        return Web3.to_checksum_address(pasien), bytes(bahan)

    def izin_dicabut(self, dari_blok, sampai_blok):
        log = self._jalankan(
            lambda: self.kontrak.events.IzinDicabut.get_logs(from_block=dari_blok, to_block=sampai_blok)
        )
        return [(entri["args"]["pasien"], entri["args"]["penerima"]) for entri in log]
