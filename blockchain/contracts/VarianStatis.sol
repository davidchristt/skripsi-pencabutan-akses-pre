// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "./RekamMedisBase.sol";

/// @title Varian 1 — ECIES kunci statis (K2, K11, K14)
/// @notice Kunci AES dibungkus sekali per berkas dan dipakai ulang di semua versinya.
/// Pencabutan hanya penanda, diwarisi dari induk (Romel Workflow 4). Sengaja tidak diperkuat.
contract VarianStatis is RekamMedisBase {
    /// idBerkas => pemegang => bungkusan ECIES 129 bita (K9, K15, K18).
    /// Terbaca publik, seperti `permissions` Romel yang memuat `wrappedKey`.
    mapping(uint256 => mapping(address => bytes)) public bungkusan;

    error PanjangTidakSama();
    error BukanPasien();

    /// Berkas baru: bungkusan untuk pasien dan untuk setiap penerima berizin (K9, K17 kelima)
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
        bungkusan[idBerkas][pasien] = bungkusanPasien;
        for (uint256 i; i < penerima.length; ++i) {
            bungkusan[idBerkas][penerima[i]] = bungkusanPenerima[i];
        }
    }

    /// Versi baru memakai kunci lama (K2), sehingga tidak ada bungkusan baru
    function tambahVersi(uint256 idBerkas, string calldata cid, bytes32 hashBerkas)
        external
        returns (uint256)
    {
        return _tambahVersi(idBerkas, cid, hashBerkas);
    }

    /// Izin per pasien dalam satu transaksi: satu bungkusan per berkas pasien (K17 kelima, konsekuensi 1)
    function berikanIzin(
        address penerima,
        bool hakTulis,
        uint256[] calldata idBerkas,
        bytes[] calldata bungkusanPenerima
    ) external {
        if (idBerkas.length != bungkusanPenerima.length) revert PanjangTidakSama();
        _berikanIzin(penerima, hakTulis);
        for (uint256 i; i < idBerkas.length; ++i) {
            if (_berkasAda(idBerkas[i]).pasien != msg.sender) revert BukanPasien();
            bungkusan[idBerkas[i]][penerima] = bungkusanPenerima[i];
        }
    }
}