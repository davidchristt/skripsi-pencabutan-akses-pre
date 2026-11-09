"""Layanan pembantu klien-umbral untuk Varian 3 (K35; K36 VI; paket usulan Varian 3 bagian 2).

Menjalankan operasi Umbral sisi klien (pyUmbral 0.3.0) bagi antarmuka dan skrip
skenario di laptop yang sama. Layanan ini tidak membaca rantai dan tidak pernah
mengembalikan kunci privat. Seluruh bita ditulis heksadesimal berawalan 0x.

Menjalankan, dari folder sistem\\klien-umbral:
    .venv\\Scripts\\python -m uvicorn layanan:app --host 127.0.0.1 --port 8602
"""

import platform
import re
import time
from importlib.metadata import version

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict
from umbral import Capsule, CapsuleFrag, PublicKey, decrypt_original, decrypt_reencrypted, encrypt, generate_kfrags
from umbral.errors import VerificationError
from umbral.openssl import ErrorInvalidPointEncoding

import kunci

ASAL_ANTARMUKA = "http://localhost:5173"
PORT = 8602
HOST_SAH = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}

PANJANG_KUNCI_PUBLIK = 33
PANJANG_KUNCI_AES = 32
PANJANG_CAPSULE = 98
PANJANG_CIPHERTEXT_KUNCI = 72
PANJANG_CFRAG = 359
POLA_ALAMAT = re.compile(r"0x[0-9a-fA-F]{40}")
GALAT_URAI = (ErrorInvalidPointEncoding, ValueError)


class GalatLayanan(Exception):
    def __init__(self, status, galat, pesan):
        super().__init__(galat)
        self.status = status
        self.galat = galat
        self.pesan = pesan


class PenjagaAsal:
    """Menolak dengan 403 AsalDitolak: Origin selain antarmuka, atau Host selain layanan ini.

    CORS hanya mencegah halaman situs lain membaca tanggapan; penjaga ini mencegah
    permintaannya diproses. Penjaga Host menutup serangan DNS rebinding. Permintaan
    tanpa Origin (skrip Node, curl) tetap diterima.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            asal = [nilai for nama, nilai in scope["headers"] if nama == b"origin"]
            host = [nilai for nama, nilai in scope["headers"] if nama == b"host"]
            pesan = None
            if len(host) != 1 or host[0].decode("latin-1").lower() not in HOST_SAH:
                pesan = "Header Host di luar yang diizinkan."
            elif len(asal) > 1 or (asal and asal[0].decode("latin-1") != ASAL_ANTARMUKA):
                pesan = "Header Origin di luar yang diizinkan."
            if pesan:
                await JSONResponse({"galat": "AsalDitolak", "pesan": pesan}, status_code=403)(scope, receive, send)
                return
        await self.app(scope, receive, send)


app = FastAPI(
    title="klien-umbral",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    # Telemetri bawaan FastAPI dimatikan: layanan ini menerima kunci AES di badan permintaan.
    telemetry={"tracing": False, "metrics": False, "logs": False, "operation_spans": False, "auto_configure": False},
)
app.add_middleware(CORSMiddleware, allow_origins=[ASAL_ANTARMUKA], allow_methods=["GET", "POST"], allow_headers=["Content-Type"])
app.add_middleware(PenjagaAsal)  # ditambahkan terakhir, sehingga berjalan paling awal


@app.exception_handler(GalatLayanan)
async def _tangani_galat(_permintaan, galat):
    return JSONResponse({"galat": galat.galat, "pesan": galat.pesan}, status_code=galat.status)


@app.exception_handler(RequestValidationError)
async def _tangani_validasi(_permintaan, galat):
    # Bawaan FastAPI (422) menyalin nilai masukan ke tanggapan; di sini hanya nama medan.
    medan = set()
    for butir in galat.errors():
        if butir.get("type") == "extra_forbidden":
            medan.add("medan tambahan")
        elif butir.get("type") == "json_invalid":
            medan.add("badan bukan JSON")
        else:
            medan.add(".".join(str(x) for x in butir.get("loc", ()) if x != "body") or "badan")
    return JSONResponse({"galat": "MasukanTidakSah", "pesan": "Masukan tidak sah: " + ", ".join(sorted(medan)) + "."}, status_code=400)


class _Masukan(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MasukanKunci(_Masukan):
    pemilik: str


class MasukanEnkripsi(_Masukan):
    kunciPublikPasien: str
    kunciAes: str


class MasukanKfrag(_Masukan):
    pemilik: str
    kunciPublikPenerima: str


class MasukanBuka(_Masukan):
    pemilik: str
    capsule: str
    ciphertextKunci: str


class MasukanBukaTransformasi(_Masukan):
    pemilik: str
    kunciPublikPasien: str
    kunciVerifikasiPasien: str
    capsule: str
    ciphertextKunci: str
    cfrag: str


def _alamat(nilai):
    if not POLA_ALAMAT.fullmatch(nilai):
        raise GalatLayanan(400, "MasukanTidakSah", "pemilik harus alamat 20 bita heksadesimal berawalan 0x.")
    return nilai.lower()


def _bita(nilai, panjang, nama):
    if not re.fullmatch(r"0x[0-9a-fA-F]{%d}" % (2 * panjang), nilai):
        raise GalatLayanan(400, "MasukanTidakSah", f"{nama} harus {panjang} bita heksadesimal berawalan 0x.")
    return bytes.fromhex(nilai[2:])


def _heks(data):
    return "0x" + data.hex()


def _ms(durasi_ns):
    return durasi_ns / 1_000_000


def _muat(alamat):
    try:
        pemilik, _ = kunci.muat(alamat)
    except kunci.KunciTidakAda:
        raise GalatLayanan(404, "KunciTidakAda", "Alamat ini belum memiliki kunci; panggil POST /kunci lebih dahulu.") from None
    return pemilik


def _kunci_publik(data, nama):
    try:
        return PublicKey.from_bytes(data)
    except GALAT_URAI:
        raise GalatLayanan(400, "MasukanTidakSah", f"{nama} bukan titik kurva yang sah.") from None


def _capsule(data):
    try:
        return Capsule.from_bytes(data)
    except GALAT_URAI:
        raise GalatLayanan(422, "CapsuleTidakSah", "capsule ditolak Capsule.from_bytes.") from None


def _galat_dekripsi():
    return GalatLayanan(422, "DekripsiGagal", "ciphertextKunci tidak cocok dengan capsule atau kunci.")


# Pengukuran (paket bagian 2.5): durasiMs mencakup panggilan pyUmbral endpoint itu, termasuk
# penguraian masukan dan penyerialan keluaran. Pembacaan berkas kunci dan pemulihan kunci pemilik
# berada di luar selang. Endpoint ditulis async agar operasi tidak berjalan bersamaan.


@app.get("/status")
async def status():
    return {
        "layanan": "klien-umbral",
        "versi": {
            "python": platform.python_version(),
            "umbral": version("umbral"),
            "cryptography": version("cryptography"),
            "fastapi": version("fastapi"),
            "uvicorn": version("uvicorn"),
        },
        "pemilikKunci": kunci.daftar_pemilik(),
    }


@app.post("/kunci")
async def buat_kunci(masukan: MasukanKunci):
    alamat = _alamat(masukan.pemilik)
    pemilik, baru, durasi = kunci.buat_atau_muat(alamat)
    return {
        "kunciPublik": _heks(bytes(pemilik.publik)),
        "kunciVerifikasi": _heks(bytes(pemilik.verifikasi)),
        "baru": baru,
        "durasiMs": _ms(durasi),
    }


@app.post("/enkripsi")
async def enkripsi(masukan: MasukanEnkripsi):
    publik_b = _bita(masukan.kunciPublikPasien, PANJANG_KUNCI_PUBLIK, "kunciPublikPasien")
    kunci_aes = _bita(masukan.kunciAes, PANJANG_KUNCI_AES, "kunciAes")
    t0 = time.perf_counter_ns()
    publik = _kunci_publik(publik_b, "kunciPublikPasien")
    capsule, ciphertext = encrypt(publik, kunci_aes)
    capsule_b = bytes(capsule)
    durasi = time.perf_counter_ns() - t0
    return {"capsule": _heks(capsule_b), "ciphertextKunci": _heks(ciphertext), "durasiMs": _ms(durasi)}


@app.post("/kfrag")
async def kfrag(masukan: MasukanKfrag):
    alamat = _alamat(masukan.pemilik)
    penerima_b = _bita(masukan.kunciPublikPenerima, PANJANG_KUNCI_PUBLIK, "kunciPublikPenerima")
    pemilik = _muat(alamat)
    t0 = time.perf_counter_ns()
    penerima = _kunci_publik(penerima_b, "kunciPublikPenerima")
    kfrags = generate_kfrags(delegating_sk=pemilik.rahasia, receiving_pk=penerima, signer=pemilik.penanda, threshold=1, shares=1)
    kfrag_b = bytes(kfrags[0])
    durasi = time.perf_counter_ns() - t0
    return {"kfrag": _heks(kfrag_b), "durasiMs": _ms(durasi)}


@app.post("/buka")
async def buka(masukan: MasukanBuka):
    alamat = _alamat(masukan.pemilik)
    capsule_b = _bita(masukan.capsule, PANJANG_CAPSULE, "capsule")
    ciphertext = _bita(masukan.ciphertextKunci, PANJANG_CIPHERTEXT_KUNCI, "ciphertextKunci")
    pemilik = _muat(alamat)
    t0 = time.perf_counter_ns()
    capsule = _capsule(capsule_b)
    try:
        kunci_aes = decrypt_original(pemilik.rahasia, capsule, ciphertext)
    except ValueError:
        raise _galat_dekripsi() from None
    durasi = time.perf_counter_ns() - t0
    return {"kunciAes": _heks(kunci_aes), "durasiMs": _ms(durasi)}


@app.post("/buka-transformasi")
async def buka_transformasi(masukan: MasukanBukaTransformasi):
    alamat = _alamat(masukan.pemilik)
    publik_pasien_b = _bita(masukan.kunciPublikPasien, PANJANG_KUNCI_PUBLIK, "kunciPublikPasien")
    verifikasi_pasien_b = _bita(masukan.kunciVerifikasiPasien, PANJANG_KUNCI_PUBLIK, "kunciVerifikasiPasien")
    capsule_b = _bita(masukan.capsule, PANJANG_CAPSULE, "capsule")
    ciphertext = _bita(masukan.ciphertextKunci, PANJANG_CIPHERTEXT_KUNCI, "ciphertextKunci")
    cfrag_b = _bita(masukan.cfrag, PANJANG_CFRAG, "cfrag")
    penerima = _muat(alamat)
    t0 = time.perf_counter_ns()
    publik_pasien = _kunci_publik(publik_pasien_b, "kunciPublikPasien")
    verifikasi_pasien = _kunci_publik(verifikasi_pasien_b, "kunciVerifikasiPasien")
    capsule = _capsule(capsule_b)
    try:
        # Verifikasi cfrag lebih dahulu (Catatan Kriptografi 6.14).
        cfrag = CapsuleFrag.from_bytes(cfrag_b).verify(
            capsule, verifying_pk=verifikasi_pasien, delegating_pk=publik_pasien, receiving_pk=penerima.publik
        )
    except (VerificationError, *GALAT_URAI):
        raise GalatLayanan(422, "VerifikasiCfragGagal", "cfrag tidak lolos verifikasi untuk capsule, pasien, dan penerima ini.") from None
    t1 = time.perf_counter_ns()
    try:
        kunci_aes = decrypt_reencrypted(
            receiving_sk=penerima.rahasia, delegating_pk=publik_pasien, capsule=capsule, verified_cfrags=[cfrag], ciphertext=ciphertext
        )
    except ValueError:
        raise _galat_dekripsi() from None
    t2 = time.perf_counter_ns()
    return {"kunciAes": _heks(kunci_aes), "durasiMs": _ms(t2 - t0), "rincianMs": {"verifikasiCfrag": _ms(t1 - t0), "dekripsi": _ms(t2 - t1)}}
