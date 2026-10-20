// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @title Kontrak induk abstrak bagi ketiga varian (K14, K17)
/// @notice Tidak diterapkan sendiri. Turunan menambahkan penyimpanan bahan kunci.
abstract contract RekamMedisBase {
    /// Izin berlaku per pasangan pasien dan pemegang (K17 kelima)
    struct Izin {
        bool diberikan;
        bool hakTulis; // K17 kesatu
        bool dicabut;
    }

    /// Satu versi berkas (K17 ketiga)
    struct Versi {
        string cid;
        bytes32 hashBerkas; // SHA-256 berkas asli
        uint64 waktu;
    }

    struct Berkas {
        address pasien;
        Versi[] versi; // riwayat versi, tidak ditimpa
    }

    mapping(address => mapping(address => Izin)) internal izin; // pasien => pemegang
    mapping(address => bytes) public kunciPublik; // K17 keempat, 33 bita
    mapping(uint256 => Berkas) internal berkas; // id mulai dari 1
    mapping(address => uint256[]) internal berkasPasien;
    uint256 public jumlahBerkas;

    event KunciPublikDidaftarkan(address indexed peserta, bytes kunciPublik);
    event IzinDiberikan(address indexed pasien, address indexed penerima, bool hakTulis);
    event IzinDicabut(address indexed pasien, address indexed penerima);
    event BerkasDidaftarkan(uint256 indexed idBerkas, address indexed pasien, address indexed penulis);
    event VersiDitambahkan(uint256 indexed idBerkas, uint256 versiKe, string cid, bytes32 hashBerkas, address indexed penulis);

    error KunciPublikTidakSah();
    error KunciPublikBelumTerdaftar(address penerima);
    error PenerimaTidakSah();
    error IzinTidakAktif();
    error BukanPenulis();
    error BerkasTidakAda();
    error VersiTidakAda();
    error AksesDitolak();

    
    /// Peserta mendaftarkan kunci publik enkripsinya sendiri (K17 keempat, K18)
    function daftarkanKunciPublik(bytes calldata kunci) external {
        if (kunci.length != 33) revert KunciPublikTidakSah();
        kunciPublik[msg.sender] = kunci;
        emit KunciPublikDidaftarkan(msg.sender, kunci);
    }

    /// Pasien mencabut izin. Hanya menyetel penanda, tanpa tindakan kriptografis
    function cabutIzin(address penerima) external virtual {
        Izin storage i = izin[msg.sender][penerima];
        if (!i.diberikan || i.dicabut) revert IzinTidakAktif();
        i.dicabut = true;
        emit IzinDicabut(msg.sender, penerima);
    }

    function izinAktif(address pasien, address pemegang) public view returns (bool) {
        Izin storage i = izin[pasien][pemegang];
        return i.diberikan && !i.dicabut;
    }

    function hakTulisAktif(address pasien, address pemegang) public view returns (bool) {
        Izin storage i = izin[pasien][pemegang];
        return i.diberikan && !i.dicabut && i.hakTulis;
    }

    /// Replikasi pemeriksaan izin getRecordMetadata pada Romel (Workflow 4)
    function ambilVersi(uint256 idBerkas, uint256 versiKe)
        external
        view
        returns (string memory cid, bytes32 hashBerkas, uint64 waktu)
    {
        Berkas storage b = _berkasAda(idBerkas);
        if (msg.sender != b.pasien && !izinAktif(b.pasien, msg.sender)) revert AksesDitolak();
        if (versiKe >= b.versi.length) revert VersiTidakAda();
        Versi storage v = b.versi[versiKe];
        return (v.cid, v.hashBerkas, v.waktu);
    }

    function jumlahVersi(uint256 idBerkas) external view returns (uint256) {
        return _berkasAda(idBerkas).versi.length;
    }

    function pasienBerkas(uint256 idBerkas) external view returns (address) {
        return _berkasAda(idBerkas).pasien;
    }

    function daftarBerkasPasien(address pasien) external view returns (uint256[] memory) {
        return berkasPasien[pasien];
    }

    /// Penulis = pasien sendiri, atau pemegang izin aktif dengan hak tulis (K17 kesatu)
    function _wajibPenulis(address pasien) internal view {
        if (msg.sender != pasien && !hakTulisAktif(pasien, msg.sender)) revert BukanPenulis();
    }

    function _berkasAda(uint256 idBerkas) internal view returns (Berkas storage b) {
        b = berkas[idBerkas];
        if (b.pasien == address(0)) revert BerkasTidakAda();
    }

    
    /// Pemberian izin dan pemberian ulang setelah dicabut (K17 kelima, konsekuensi 6)
    function _berikanIzin(address penerima, bool hakTulis) internal {
        if (penerima == msg.sender || penerima == address(0)) revert PenerimaTidakSah();
        if (kunciPublik[penerima].length == 0) revert KunciPublikBelumTerdaftar(penerima);
        izin[msg.sender][penerima] = Izin({diberikan: true, hakTulis: hakTulis, dicabut: false});
        emit IzinDiberikan(msg.sender, penerima, hakTulis);
    }

    function _daftarBerkas(address pasien, string calldata cid, bytes32 hashBerkas)
        internal
        returns (uint256 idBerkas)
    {
        _wajibPenulis(pasien);
        idBerkas = ++jumlahBerkas;
        Berkas storage b = berkas[idBerkas];
        b.pasien = pasien;
        b.versi.push(Versi(cid, hashBerkas, uint64(block.timestamp)));
        berkasPasien[pasien].push(idBerkas);
        emit BerkasDidaftarkan(idBerkas, pasien, msg.sender);
        emit VersiDitambahkan(idBerkas, 0, cid, hashBerkas, msg.sender);
    }

    function _tambahVersi(uint256 idBerkas, string calldata cid, bytes32 hashBerkas)
        internal
        returns (uint256 versiKe)
    {
        Berkas storage b = _berkasAda(idBerkas);
        _wajibPenulis(b.pasien);
        versiKe = b.versi.length;
        b.versi.push(Versi(cid, hashBerkas, uint64(block.timestamp)));
        emit VersiDitambahkan(idBerkas, versiKe, cid, hashBerkas, msg.sender);
    }
}