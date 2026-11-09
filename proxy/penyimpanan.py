"""Penyimpanan kfrag proxy Varian 3 (K36 IV; paket usulan Varian 3 bagian 3.3).

Satu ruang nama per rantai dan kontrak: data/<chainId>-<alamat kontrak huruf kecil>/. Setiap kfrag disimpan sebagai
<pasien>_<penerima>.kfrag (260 bita mentah, alamat huruf kecil), ditulis lewat berkas sementara lalu os.replace.
keadaan.json menyimpan hash blok 0 dan blok terakhir yang dipantau. Penghapusan adalah penghapusan berkas biasa
(K36 IV, tambahan chat utama). Isi kfrag tidak pernah dicetak; yang keluar dari modul ini hanya jumlah dan pasangan.
"""

import json
import os
import re
import tempfile
import threading
from pathlib import Path

POLA_ALAMAT = re.compile(r"0x[0-9a-f]{40}")
POLA_BERKAS = re.compile(r"(0x[0-9a-f]{40})_(0x[0-9a-f]{40})\.kfrag")
PANJANG_KFRAG = 260


def _tulis_atomik(jalur, data):
    fd, sementara = tempfile.mkstemp(dir=jalur.parent, prefix=".sementara-", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as berkas:
            berkas.write(data)
            berkas.flush()
            os.fsync(berkas.fileno())
        os.replace(sementara, jalur)
    except BaseException:
        try:
            os.unlink(sementara)
        except FileNotFoundError:
            pass
        raise


class Simpanan:
    """kfrag satu kontrak. `kunci` dipegang selama keputusan simpan atau hapus diambil bersama pemeriksaan rantai."""

    def __init__(self, folder_data, chain_id, alamat_kontrak):
        self.folder = Path(folder_data) / f"{int(chain_id)}-{alamat_kontrak.lower()}"
        self.kunci = threading.RLock()

    def _jalur(self, pasien, penerima):
        p, q = pasien.lower(), penerima.lower()
        if not (POLA_ALAMAT.fullmatch(p) and POLA_ALAMAT.fullmatch(q)):
            raise ValueError("alamat tidak sah")
        return self.folder / f"{p}_{q}.kfrag"

    def _baca_keadaan(self):
        jalur = self.folder / "keadaan.json"
        if not jalur.is_file():
            return None
        return json.loads(jalur.read_text(encoding="ascii"))

    def _tulis_keadaan(self, keadaan):
        _tulis_atomik(self.folder / "keadaan.json", json.dumps(keadaan).encode("ascii"))

    def siapkan(self, hash_blok0):
        """Membuat ruang nama. Bila hash blok 0 berbeda (rantai baru), seluruh kfrag dihapus; mengembalikan jumlahnya."""
        with self.kunci:
            self.folder.mkdir(parents=True, exist_ok=True)
            keadaan = self._baca_keadaan()
            dihapus = 0
            if keadaan is not None and keadaan.get("hashBlok0") != hash_blok0:
                for pasien, penerima in self.pasangan():
                    if self.hapus(pasien, penerima):
                        dihapus += 1
                keadaan = None
            if keadaan is None:
                self._tulis_keadaan({"hashBlok0": hash_blok0, "blokTerakhirDipantau": None})
            return dihapus

    def blok_terakhir(self):
        # Dibaca di bawah kunci: di Windows, os.replace gagal bila berkas sedang terbuka oleh pembaca lain.
        with self.kunci:
            keadaan = self._baca_keadaan()
        return None if keadaan is None else keadaan.get("blokTerakhirDipantau")

    def set_blok_terakhir(self, nomor):
        with self.kunci:
            keadaan = self._baca_keadaan() or {}
            if keadaan.get("blokTerakhirDipantau") != nomor:
                keadaan["blokTerakhirDipantau"] = nomor
                self._tulis_keadaan(keadaan)

    def simpan(self, pasien, penerima, kfrag):
        if len(kfrag) != PANJANG_KFRAG:
            raise ValueError("panjang kfrag salah")
        with self.kunci:
            _tulis_atomik(self._jalur(pasien, penerima), kfrag)

    def ambil(self, pasien, penerima):
        jalur = self._jalur(pasien, penerima)
        try:
            return jalur.read_bytes()
        except FileNotFoundError:
            return None

    def ada(self, pasien, penerima):
        return self._jalur(pasien, penerima).is_file()

    def hapus(self, pasien, penerima):
        with self.kunci:
            try:
                os.remove(self._jalur(pasien, penerima))
                return True
            except FileNotFoundError:
                return False

    def pasangan(self):
        if not self.folder.is_dir():
            return []
        hasil = []
        for berkas in sorted(self.folder.iterdir()):
            cocok = POLA_BERKAS.fullmatch(berkas.name)
            if cocok and berkas.is_file():
                hasil.append((cocok.group(1), cocok.group(2)))
        return hasil

    def jumlah(self):
        return len(self.pasangan())
