// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "../RekamMedisBase.sol";

/// @notice Kontrak bantu KHUSUS PENGUJIAN. Membuka fungsi internal kontrak induk
/// agar dapat diuji. Bukan varian penelitian; tidak diaudit dan tidak diukur.
contract RekamMedisBaseUji is RekamMedisBase {
    function berikanIzin(address penerima, bool hakTulis) external {
        _berikanIzin(penerima, hakTulis);
    }

    function daftarBerkas(address pasien, string calldata cid, bytes32 hashBerkas)
        external
        returns (uint256)
    {
        return _daftarBerkas(pasien, cid, hashBerkas);
    }

    function tambahVersi(uint256 idBerkas, string calldata cid, bytes32 hashBerkas)
        external
        returns (uint256)
    {
        return _tambahVersi(idBerkas, cid, hashBerkas);
    }
}