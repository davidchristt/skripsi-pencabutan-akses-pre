// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "./RekamMedisBase.sol";

/// @title Varian 3 — Proxy Re-Encryption dengan Umbral (K4, K5, K14, K36)
/// @notice Setiap versi berkas membawa bahan kunci untuk pasien saja: capsule Umbral (98 bita) disambung ciphertext
/// kunci AES (72 bita), 170 bita per versi (K9). Penerima tidak mendapat bahan di rantai; proxy mentransformasi
/// capsule dengan kfrag yang disimpan di luar rantai, sehingga pemberian izin hanya mencatat izin (K36 ketiga).
/// Tanpa pemanggilan eksternal, payable, fallback/receive, dan fungsi bertanda tangan (K34 ketiga).
contract VarianPRE is RekamMedisBase {
    /// idBerkas => versiKe => bahan kunci untuk pasien (capsule disambung ciphertext kunci). Satu bytes, seperti
    /// bungkusan ECIES Varian 1 dan 2. Panjang tidak diperiksa, sejajar dengan Varian 2. Capsule yang sama dengan
    /// versi lain tidak ditolak (K34 kesembilan); kunci AES dan capsule baru dijamin kode klien (jebakan pertama).
    mapping(uint256 => mapping(uint256 => bytes)) internal bahanVersi;

    /// Kunci verifikasi tanda tangan kfrag, 33 bita, didaftarkan pasien sendiri (K36 pertama). Proxy dan penerima
    /// selalu membacanya dari rantai, tidak pernah dari permintaan.
    mapping(address => bytes) public kunciVerifikasi;

    event KunciVerifikasiDidaftarkan(address indexed peserta, bytes kunciVerifikasi);

    error KunciVerifikasiTidakSah();

    /// Meniru pola dan pemeriksaan daftarkanKunciPublik (K36 pertama). Sekali per pasien; di luar M2, M3, D1, D2.
    function daftarkanKunciVerifikasi(bytes calldata kunci) external {
        if (kunci.length != 33) revert KunciVerifikasiTidakSah();
        kunciVerifikasi[msg.sender] = kunci;
        emit KunciVerifikasiDidaftarkan(msg.sender, kunci);
    }

    /// Berkas baru (versi 0) dengan bahan kunci untuk pasien (K14). Tanpa daftar penerima.
    function daftarBerkas(address pasien, string calldata cid, bytes32 hashBerkas, bytes calldata bahanPasien)
        external
        returns (uint256 idBerkas)
    {
        idBerkas = _daftarBerkas(pasien, cid, hashBerkas);
        bahanVersi[idBerkas][0] = bahanPasien;
    }

    /// Versi baru dengan bahan kunci baru untuk pasien (K2). Bila berkas tidak ada, _tambahVersi menolak.
    function tambahVersi(uint256 idBerkas, string calldata cid, bytes32 hashBerkas, bytes calldata bahanPasien)
        external
        returns (uint256 versiKe)
    {
        versiKe = _tambahVersi(idBerkas, cid, hashBerkas);
        bahanVersi[idBerkas][versiKe] = bahanPasien;
    }

    /// Izin per pasien (K17 kelima) tanpa bahan kunci; tidak ada data kfrag di rantai (K36 ketiga). Kunci verifikasi
    /// pasien tidak diperiksa di sini, agar M2 tidak memuat pemeriksaan di luar mekanisme (K23 kedua); proxy menolak
    /// kfrag bila kunci itu belum terdaftar.
    function berikanIzin(address penerima, bool hakTulis) external {
        _berikanIzin(penerima, hakTulis);
    }

    /// Jalur baca sah tanpa pencarian event (K33): alamat pasien dan bahan kunci sekaligus, sehingga proxy cukup dua
    /// permintaan RPC per transformasi (K36 kedua). Terbaca publik seperti bungkusan Varian 1 dan 2 (K23 ketiga).
    /// Berkas atau versi yang tidak ada ditolak, agar capsule kosong tidak pernah ditransformasi.
    function bahanKunci(uint256 idBerkas, uint256 versiKe) external view returns (address pasien, bytes memory bahan) {
        Berkas storage b = _berkasAda(idBerkas);
        if (versiKe >= b.versi.length) revert VersiTidakAda();
        return (b.pasien, bahanVersi[idBerkas][versiKe]);
    }
}
