// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "./RekamMedisBase.sol";

/// @title Varian 2 — ECIES rotasi kunci (K2, K3, K11, K14)
/// @notice Setiap versi berkas memakai kunci AES baru yang dibungkus hanya untuk pasien dan penerima yang masih
/// berizin. Pencabutan tetap penanda dari induk; yang menutup S2 adalah kunci baru pada versi berikutnya.
/// Tanpa pemanggilan eksternal, payable, fallback/receive, dan fungsi bertanda tangan (K34 ketiga).
contract VarianRotasiKunci is RekamMedisBase {
    /// idBerkas => versiKe => pemegang => bungkusan ECIES 129 bita (K9, K15, K18).
    /// Terbaca publik seperti Varian 1 (K23 ketiga); jalur baca sah tanpa pencarian event (K33).
    mapping(uint256 => mapping(uint256 => mapping(address => bytes))) public bungkusan;

    error PanjangTidakSama();
    error BukanPasien();

    /// Berkas baru (versi 0): bungkusan untuk pasien dan untuk setiap penerima yang dikirim penulis.
    /// Penerima tidak diperiksa di kontrak (K23 pertama, K34 kedua).
    function daftarBerkas(
        address pasien,
        string calldata cid,
        bytes32 hashBerkas,
        bytes calldata bungkusanPasien,
        address[] calldata penerima,
        bytes[] calldata bungkusanPenerima
    ) external returns (uint256 idBerkas) {
        if (penerima.length != bungkusanPenerima.length) revert PanjangTidakSama();
        idBerkas = _daftarBerkas(pasien, cid, hashBerkas);
        bungkusan[idBerkas][0][pasien] = bungkusanPasien;
        for (uint256 i; i < penerima.length; ++i) {
            bungkusan[idBerkas][0][penerima[i]] = bungkusanPenerima[i];
        }
    }

    /// Versi baru dengan kunci AES baru (K2): bungkusan baru untuk pasien dan penerima yang masih berizin.
    /// Penerima tidak diperiksa di kontrak (K23 pertama, K34 kedua).
    function tambahVersi(
        uint256 idBerkas,
        string calldata cid,
        bytes32 hashBerkas,
        bytes calldata bungkusanPasien,
        address[] calldata penerima,
        bytes[] calldata bungkusanPenerima
    ) external returns (uint256 versiKe) {
        if (penerima.length != bungkusanPenerima.length) revert PanjangTidakSama();
        // Alamat pasien dibaca lebih dahulu dan bungkusan versi ini ditulis lewat satu penunjuk: tanpa keduanya,
        // kompilasi gagal "Stack too deep" (enam parameter calldata). viaIR tidak dipakai karena setelan kompilasi
        // terkunci (K20). Bila berkas tidak ada, _tambahVersi menolak dengan BerkasTidakAda.
        address pasien = berkas[idBerkas].pasien;
        versiKe = _tambahVersi(idBerkas, cid, hashBerkas);
        mapping(address => bytes) storage bv = bungkusan[idBerkas][versiKe];
        bv[pasien] = bungkusanPasien;
        for (uint256 i; i < penerima.length; ++i) {
            bv[penerima[i]] = bungkusanPenerima[i];
        }
    }

    /// Izin per pasien dalam satu transaksi: satu bungkusan untuk setiap versi setiap berkas pasien
    /// (K17 kelima dan keenam). Larik sejajar seperti Varian 1, ditambah versiKe. Kelengkapan dan
    /// keberadaan versi tidak diperiksa di kontrak; dijamin prosedur (K23 kedua).
    function berikanIzin(
        address penerima,
        bool hakTulis,
        uint256[] calldata idBerkas,
        uint256[] calldata versiKe,
        bytes[] calldata bungkusanPenerima
    ) external {
        if (idBerkas.length != versiKe.length || idBerkas.length != bungkusanPenerima.length) {
            revert PanjangTidakSama();
        }
        _berikanIzin(penerima, hakTulis);
        for (uint256 i; i < idBerkas.length; ++i) {
            if (_berkasAda(idBerkas[i]).pasien != msg.sender) revert BukanPasien();
            bungkusan[idBerkas[i]][versiKe[i]][penerima] = bungkusanPenerima[i];
        }
    }
}
