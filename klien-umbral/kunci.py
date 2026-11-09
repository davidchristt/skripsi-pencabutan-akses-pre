"""Penyimpanan kunci Umbral per alamat peserta untuk layanan klien-umbral (K35; K36 I dan VIII).

Setiap alamat memiliki satu berkas kunci/<alamat huruf kecil>.json berisi dua kunci
rahasia 32 bita: kunci Umbral dan kunci tanda tangan kfrag. Berkas hanya ditulis bila
belum ada, lewat berkas sementara lalu os.replace, sehingga tidak pernah setengah
tertulis. Kunci yang dibangkitkan di sini adalah kunci uji prototipe (K35, K18).
"""

import json
import os
import re
import tempfile
import threading
import time
from pathlib import Path

from umbral import SecretKey, Signer

POLA_BERKAS = re.compile(r"0x[0-9a-f]{40}\.json")
_kunci_tulis = threading.Lock()


class KunciTidakAda(Exception):
    """Alamat belum memiliki berkas kunci."""


class KunciPemilik:
    """Kunci satu peserta dalam bentuk objek pyUmbral. Tidak pernah diserialkan keluar."""

    __slots__ = ("rahasia", "penanda", "publik", "verifikasi")

    def __init__(self, rahasia_umbral, rahasia_penanda):
        self.rahasia = rahasia_umbral
        self.penanda = Signer(rahasia_penanda)
        self.publik = rahasia_umbral.public_key()
        self.verifikasi = self.penanda.verifying_key()

    def __repr__(self):
        return "KunciPemilik(...)"


def direktori():
    """Folder kunci. KLIEN_UMBRAL_KUNCI hanya dipakai pengujian (folder sementara)."""
    lain = os.environ.get("KLIEN_UMBRAL_KUNCI")
    return Path(lain) if lain else Path(__file__).resolve().parent / "kunci"


def _jalur(alamat):
    # Alamat harus sudah dinormalkan pemanggil; pola ini juga menutup penelusuran jalur.
    if not POLA_BERKAS.fullmatch(alamat + ".json"):
        raise ValueError("alamat belum dinormalkan")
    return direktori() / (alamat + ".json")


def muat(alamat):
    """Mengembalikan (KunciPemilik, durasi_ns panggilan pyUmbral)."""
    jalur = _jalur(alamat)
    if not jalur.is_file():
        raise KunciTidakAda()
    with open(jalur, "r", encoding="ascii") as berkas:
        isi = json.load(berkas)
    umbral_b = bytes.fromhex(isi["rahasiaUmbral"][2:])
    penanda_b = bytes.fromhex(isi["rahasiaPenanda"][2:])
    t0 = time.perf_counter_ns()
    kunci = KunciPemilik(SecretKey.from_bytes(umbral_b), SecretKey.from_bytes(penanda_b))
    return kunci, time.perf_counter_ns() - t0


def buat_atau_muat(alamat):
    """Mengembalikan (KunciPemilik, baru, durasi_ns). Kunci yang sudah ada tidak pernah ditimpa."""
    jalur = _jalur(alamat)
    with _kunci_tulis:
        if jalur.is_file():
            kunci, durasi = muat(alamat)
            return kunci, False, durasi
        t0 = time.perf_counter_ns()
        rahasia_umbral = SecretKey.random()
        rahasia_penanda = SecretKey.random()
        kunci = KunciPemilik(rahasia_umbral, rahasia_penanda)
        umbral_b = rahasia_umbral.to_secret_bytes()
        penanda_b = rahasia_penanda.to_secret_bytes()
        durasi = time.perf_counter_ns() - t0
        _tulis_baru(jalur, umbral_b, penanda_b)
        return kunci, True, durasi


def _tulis_baru(jalur, umbral_b, penanda_b):
    jalur.parent.mkdir(parents=True, exist_ok=True)
    isi = json.dumps({"rahasiaUmbral": "0x" + umbral_b.hex(), "rahasiaPenanda": "0x" + penanda_b.hex()})
    fd, sementara = tempfile.mkstemp(dir=jalur.parent, prefix=".sementara-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="ascii") as berkas:
            berkas.write(isi)
            berkas.flush()
            os.fsync(berkas.fileno())
        os.replace(sementara, jalur)
    except BaseException:
        try:
            os.unlink(sementara)
        except FileNotFoundError:
            pass
        raise


def daftar_pemilik():
    """Alamat yang memiliki berkas kunci, tanpa isi kunci."""
    folder = direktori()
    if not folder.is_dir():
        return []
    return sorted(p.name[:-5] for p in folder.iterdir() if p.is_file() and POLA_BERKAS.fullmatch(p.name))
