"""Layanan proxy Varian 3 (K13; K36 I–IV dan VII; paket usulan Varian 3 bagian 3).

Proxy menyimpan kfrag pasien per penerima dan mentransformasi capsule yang tercatat di kontrak bagi penerima yang
izinnya masih aktif. Data yang ada di rantai (pasien pemilik berkas, capsule, izin, kunci publik, kunci verifikasi)
selalu dibaca dari kontrak, tidak pernah dari permintaan. kfrag dihapus oleh empat pemicu: event IzinDicabut,
pemeriksaan pada setiap transformasi, POST /pencabutan, dan rekonsiliasi saat menyala.

Menjalankan, dari folder sistem\\proxy (jaringan bawaan: localhost):
    set JARINGAN_PROXY=localhost
    .venv\\Scripts\\python -m uvicorn layanan:app --host 127.0.0.1 --port 8601
PROXY_KONFIGURASI, PROXY_DATA, PROXY_ENV, dan PROXY_SELANG_PEMANTAU hanya dipakai pengujian.
"""

import hashlib
import json
import logging
import os
import re
import threading
import time
from contextlib import asynccontextmanager, contextmanager
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from umbral import Capsule, KeyFrag, PublicKey, VerifiedKeyFrag, reencrypt
from umbral.errors import VerificationError
from umbral.openssl import ErrorInvalidPointEncoding
from web3 import Web3

import penyimpanan
import rantai as modul_rantai

FOLDER = Path(__file__).resolve().parent
ASAL_ANTARMUKA = "http://localhost:5173"
PORT = 8601
HOST_SAH = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
PANJANG_KFRAG = 260
PANJANG_CAPSULE = 98
SELANG_PEMANTAU = {"localhost": 1.0, "sepolia": 12.0}
RENTANG_LOG = 10  # batas eth_getLogs Alchemy paket Free (Setup bagian 6 butir 43)
POLA_ALAMAT = re.compile(r"0x[0-9a-fA-F]{40}")
GALAT_URAI = (ErrorInvalidPointEncoding, ValueError)

log = logging.getLogger("uvicorn.error")


def _singkat(alamat):
    return alamat[:7] + "…"


class GalatLayanan(Exception):
    def __init__(self, status, galat, pesan):
        super().__init__(galat)
        self.status = status
        self.galat = galat
        self.pesan = pesan


class PenjagaAsal:
    """Pilihan G: 403 AsalDitolak untuk Origin selain antarmuka atau Host selain layanan ini (sama dengan klien-umbral)."""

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


class Pemantau(threading.Thread):
    """Pemicu utama: membaca IzinDicabut per rentang 10 blok. Proses latar, bukan jalur akses sah (tidak masuk rpc M4)."""

    def __init__(self, rantai, simpanan, selang):
        super().__init__(name="pemantau-izin-dicabut", daemon=True)
        self.rantai = rantai
        self.simpanan = simpanan
        self.selang = selang
        self._berhenti = threading.Event()

    def run(self):
        while not self._berhenti.wait(self.selang):
            try:
                self.sekali()
            except Exception as galat:  # pemantau tidak boleh mati; URL tidak pernah dicetak
                log.warning("proxy: pemantau gagal satu putaran (%s)", type(galat).__name__)

    def sekali(self):
        terbaru = self.rantai.blok_terbaru()
        terakhir = self.simpanan.blok_terakhir()
        dari = (terbaru if terakhir is None else terakhir) + 1
        while dari <= terbaru:
            sampai = min(dari + RENTANG_LOG - 1, terbaru)
            for pasien, penerima in self.rantai.izin_dicabut(dari, sampai):
                # Pilihan I: event memicu pemeriksaan ulang; kfrag dihapus bila izin memang tidak aktif di blok terbaru.
                with self.simpanan.kunci:
                    if self.simpanan.ada(pasien, penerima) and not self.rantai.izin_aktif(pasien, penerima):
                        self.simpanan.hapus(pasien, penerima)
                        log.info("proxy: kfrag %s/%s dihapus (event IzinDicabut)", _singkat(pasien), _singkat(penerima))
            self.simpanan.set_blok_terakhir(sampai)
            dari = sampai + 1

    def hentikan(self):
        self._berhenti.set()
        if self.is_alive():
            self.join(timeout=5)


class KeadaanProxy:
    def __init__(self, konfigurasi, rantai, simpanan, pemantau):
        self.konfigurasi = konfigurasi
        self.rantai = rantai
        self.simpanan = simpanan
        self.pemantau = pemantau


def _nyalakan():
    jaringan = os.environ.get("JARINGAN_PROXY") or "localhost"
    jalur_konfigurasi = Path(os.environ.get("PROXY_KONFIGURASI") or FOLDER / "konfigurasi" / f"{jaringan}.json")
    if not jalur_konfigurasi.is_file():
        raise RuntimeError(f"konfigurasi {jalur_konfigurasi.name} tidak ada; ditulis skrip pemasangan VarianPRE")
    konfigurasi = json.loads(jalur_konfigurasi.read_text(encoding="utf-8"))
    if konfigurasi.get("jaringan") != jaringan:
        raise RuntimeError("konfigurasi bukan untuk jaringan ini")
    url = modul_rantai.url_rpc(jaringan, Path(os.environ.get("PROXY_ENV") or FOLDER / ".env"))
    rantai = modul_rantai.Rantai(url, konfigurasi["alamatKontrak"])
    try:
        # (1) Penjaga kontrak tiruan (K6 asumsi 6, K34 keempat)
        if rantai.chain_id() != int(konfigurasi["chainId"]):
            raise RuntimeError("chainId dari RPC berbeda dengan konfigurasi; proxy tidak menyala")
        if rantai.sidik_kode() != konfigurasi["sidikKode"].lower().removeprefix("0x"):
            raise RuntimeError("kode di alamat kontrak berbeda dengan sidikKode konfigurasi; proxy tidak menyala")
        # (2) Ruang nama dan hash blok 0
        simpanan = penyimpanan.Simpanan(
            Path(os.environ.get("PROXY_DATA") or FOLDER / "data"), konfigurasi["chainId"], rantai.alamat
        )
        dikosongkan = simpanan.siapkan(rantai.hash_blok0())
        # (3) Rekonsiliasi: setiap kfrag tersimpan diperiksa izinnya di blok terbaru
        terbaru = rantai.blok_terbaru()
        direkonsiliasi = 0
        with simpanan.kunci:
            for pasien, penerima in simpanan.pasangan():
                if not rantai.izin_aktif(pasien, penerima):
                    simpanan.hapus(pasien, penerima)
                    direkonsiliasi += 1
        simpanan.set_blok_terakhir(terbaru)
    except modul_rantai.RantaiTidakTerjangkau:
        raise RuntimeError("simpul RPC tidak terjangkau; proxy tidak menyala") from None
    # (4) Pemantau event dimulai dari blok terbaru
    selang = float(os.environ.get("PROXY_SELANG_PEMANTAU") or SELANG_PEMANTAU[jaringan])
    pemantau = Pemantau(modul_rantai.Rantai(url, konfigurasi["alamatKontrak"]), simpanan, selang)
    pemantau.start()
    log.info(
        "proxy: jaringan %s, kontrak %s, kfrag tersimpan %d (dikosongkan karena rantai baru %d, dihapus rekonsiliasi %d)",
        jaringan, _singkat(rantai.alamat), simpanan.jumlah(), dikosongkan, direkonsiliasi,
    )
    return KeadaanProxy(konfigurasi, rantai, simpanan, pemantau)


@asynccontextmanager
async def _siklus(app):
    keadaan = _nyalakan()
    app.state.proxy = keadaan
    try:
        yield
    finally:
        keadaan.pemantau.hentikan()


app = FastAPI(
    title="proxy",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    lifespan=_siklus,
    # Telemetri bawaan FastAPI dimatikan, sama dengan klien-umbral.
    telemetry={"tracing": False, "metrics": False, "logs": False, "operation_spans": False, "auto_configure": False},
)
app.add_middleware(CORSMiddleware, allow_origins=[ASAL_ANTARMUKA], allow_methods=["GET", "POST"], allow_headers=["Content-Type"])
app.add_middleware(PenjagaAsal)  # ditambahkan terakhir, sehingga berjalan paling awal


@app.exception_handler(GalatLayanan)
async def _tangani_galat(_permintaan, galat):
    return JSONResponse({"galat": galat.galat, "pesan": galat.pesan}, status_code=galat.status)


@app.exception_handler(RequestValidationError)
async def _tangani_validasi(_permintaan, galat):
    # Medan tambahan, termasuk alamat kontrak, ditolak 422 (jebakan kedua); galat lain 400. Nilai masukan tidak disalin.
    butir = galat.errors()
    if any(b.get("type") == "extra_forbidden" for b in butir):
        return JSONResponse({"galat": "MedanTambahan", "pesan": "Permintaan memuat medan di luar rancangan."}, status_code=422)
    medan = sorted({"badan bukan JSON" if b.get("type") == "json_invalid"
                    else (".".join(str(x) for x in b.get("loc", ()) if x != "body") or "badan") for b in butir})
    return JSONResponse({"galat": "MasukanTidakSah", "pesan": "Masukan tidak sah: " + ", ".join(medan) + "."}, status_code=400)


class _Masukan(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MasukanKfrag(_Masukan):
    pasien: str
    penerima: str
    kfrag: str


class MasukanTransformasi(_Masukan):
    idBerkas: Annotated[int, Field(strict=True, ge=1)]
    versiKe: Annotated[int, Field(strict=True, ge=0)]
    penerima: str


class MasukanPencabutan(_Masukan):
    pasien: str
    penerima: str


def _keadaan():
    return app.state.proxy


def _alamat(nilai, nama):
    if not POLA_ALAMAT.fullmatch(nilai):
        raise GalatLayanan(400, "MasukanTidakSah", f"{nama} harus alamat 20 bita heksadesimal berawalan 0x.")
    return Web3.to_checksum_address(nilai)


def _bita(nilai, panjang, nama):
    if not re.fullmatch(r"0x[0-9a-fA-F]{%d}" % (2 * panjang), nilai):
        raise GalatLayanan(400, "MasukanTidakSah", f"{nama} harus {panjang} bita heksadesimal berawalan 0x.")
    return bytes.fromhex(nilai[2:])


def _ms(durasi_ns):
    return durasi_ns / 1_000_000


@contextmanager
def _rantai_terjaga():
    try:
        yield
    except modul_rantai.RantaiTidakTerjangkau:
        raise GalatLayanan(503, "RantaiTidakTerjangkau", "Simpul RPC tidak terjangkau.") from None


def _kunci_publik(data, pesan):
    if len(data) == 0:
        raise GalatLayanan(409, "KunciBelumTerdaftar", pesan + " belum terdaftar di kontrak.")
    try:
        return PublicKey.from_bytes(data)
    except GALAT_URAI:
        raise GalatLayanan(409, "KunciBelumTerdaftar", pesan + " di kontrak bukan titik kurva yang sah.") from None


@app.get("/status")
def status():
    keadaan = _keadaan()
    return {
        "jaringan": keadaan.konfigurasi["jaringan"],
        "chainId": int(keadaan.konfigurasi["chainId"]),
        "alamatKontrak": keadaan.rantai.alamat,
        "sidikKodeCocok": True,  # proxy tidak menyala bila sidik kode tidak cocok
        "blokTerakhirDipantau": keadaan.simpanan.blok_terakhir(),
        "jumlahKfrag": keadaan.simpanan.jumlah(),
    }


@app.post("/kfrag")
def daftarkan_kfrag(masukan: MasukanKfrag):
    keadaan = _keadaan()
    pasien = _alamat(masukan.pasien, "pasien")
    penerima = _alamat(masukan.penerima, "penerima")
    kfrag_b = _bita(masukan.kfrag, PANJANG_KFRAG, "kfrag")
    # rpc: permintaan RPC selama pemeriksaan, definisi sama dengan /transformasi (bahan D7 Varian 3; rincian RP9, Tahap 6)
    with modul_rantai.hitung_rpc() as hitungan, keadaan.simpanan.kunci, _rantai_terjaga():
        # (1) kfrag hanya diterima sesudah pemberian izin terkonfirmasi di blok terbaru
        if not keadaan.rantai.izin_aktif(pasien, penerima):
            raise GalatLayanan(403, "IzinTidakAktif", "Izin pasien untuk penerima ini tidak aktif.")
        # (2) Kunci dibaca dari kontrak, tidak pernah dari permintaan (K36 pertama)
        publik_pasien = _kunci_publik(keadaan.rantai.kunci_publik(pasien), "Kunci publik pasien")
        publik_penerima = _kunci_publik(keadaan.rantai.kunci_publik(penerima), "Kunci publik penerima")
        verifikasi_pasien = _kunci_publik(keadaan.rantai.kunci_verifikasi(pasien), "Kunci verifikasi pasien")
        # (3) Verifikasi tanda tangan kfrag
        t0 = time.perf_counter_ns()
        try:
            KeyFrag.from_bytes(kfrag_b).verify(verifikasi_pasien, delegating_pk=publik_pasien, receiving_pk=publik_penerima)
        except (VerificationError, *GALAT_URAI):
            raise GalatLayanan(422, "KfragTidakSah", "kfrag tidak lolos verifikasi untuk pasien dan penerima ini.") from None
        durasi = time.perf_counter_ns() - t0
        # (4) Disimpan; kfrag lama pasangan itu diganti (pemberian izin ulang)
        keadaan.simpanan.simpan(pasien, penerima, kfrag_b)
    sidik = hashlib.sha256(kfrag_b).hexdigest()[:16]
    log.info("proxy: kfrag %s/%s disimpan, sidik %s", _singkat(pasien), _singkat(penerima), sidik)
    return {"disimpan": True, "sidik": sidik, "durasiVerifikasiMs": _ms(durasi), "rpc": hitungan[0]}


@app.post("/transformasi")
def transformasi(masukan: MasukanTransformasi):
    keadaan = _keadaan()
    penerima = _alamat(masukan.penerima, "penerima")
    with modul_rantai.hitung_rpc() as hitungan, keadaan.simpanan.kunci, _rantai_terjaga():
        # (1) Pasien pemilik berkas dan bahan kunci dibaca sekaligus dari kontrak (K36 kedua)
        try:
            pasien, bahan = keadaan.rantai.bahan_kunci(masukan.idBerkas, masukan.versiKe)
        except modul_rantai.BerkasTidakAda:
            raise GalatLayanan(404, "BerkasTidakAda", "Berkas tidak tercatat di kontrak.") from None
        except modul_rantai.VersiTidakAda:
            raise GalatLayanan(404, "VersiTidakAda", "Versi tidak tercatat di kontrak.") from None
        # (2) Izin diperiksa di blok terbaru; bila tidak aktif, kfrag pasangan itu dihapus (pemicu kedua)
        if not keadaan.rantai.izin_aktif(pasien, penerima):
            if keadaan.simpanan.hapus(pasien, penerima):
                log.info("proxy: kfrag %s/%s dihapus (transformasi ditolak)", _singkat(pasien), _singkat(penerima))
            raise GalatLayanan(403, "IzinTidakAktif", "Izin pasien untuk penerima ini tidak aktif.")
        # (3) kfrag pasangan itu ada
        kfrag_b = keadaan.simpanan.ambil(pasien, penerima)
        if kfrag_b is None:
            raise GalatLayanan(404, "KfragTidakAda", "Proxy belum menerima kfrag untuk pasangan ini.")
        # (4) Capsule dari bahan kunci yang tercatat (98 bita pertama, pilihan A)
        try:
            if len(bahan) < PANJANG_CAPSULE:
                raise ValueError("bahan terlalu pendek")
            capsule = Capsule.from_bytes(bahan[:PANJANG_CAPSULE])
        except GALAT_URAI:
            raise GalatLayanan(422, "CapsuleTidakSah", "Bahan kunci di kontrak tidak memuat capsule yang sah.") from None
        # kfrag di penyimpanan proxy sudah diverifikasi saat diterima (POST /kfrag)
        kfrag = VerifiedKeyFrag.from_verified_bytes(kfrag_b)
        # (5) Transformasi; durasiMs hanya mencakup reencrypt (bahan M6, K36 kedua)
        t0 = time.perf_counter_ns()
        cfrag = reencrypt(capsule=capsule, kfrag=kfrag)
        durasi = time.perf_counter_ns() - t0
    return {"cfrag": "0x" + bytes(cfrag).hex(), "durasiMs": _ms(durasi), "rpc": hitungan[0]}


@app.post("/pencabutan")
def pencabutan(masukan: MasukanPencabutan):
    keadaan = _keadaan()
    pasien = _alamat(masukan.pasien, "pasien")
    penerima = _alamat(masukan.penerima, "penerima")
    # Pemicu ketiga: hanya memicu pemeriksaan ulang ke rantai, tanpa memercayai pemanggil (K34 kesembilan)
    with keadaan.simpanan.kunci, _rantai_terjaga():
        aktif = keadaan.rantai.izin_aktif(pasien, penerima)
        dihapus = False if aktif else keadaan.simpanan.hapus(pasien, penerima)
    if dihapus:
        log.info("proxy: kfrag %s/%s dihapus (POST /pencabutan)", _singkat(pasien), _singkat(penerima))
    return {"dihapus": dihapus, "izinAktif": aktif}
