// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "../../VarianStatis.sol";

/// @notice KHUSUS PENGUJIAN (langkah 3.9, K26). Aktor memanggil VarianStatis atas namanya sendiri, sehingga
/// msg.sender di kontrak adalah alamat aktor. Bukan varian penelitian; dikecualikan dari Slither dan Mythril.
contract Aktor {
    VarianStatis public immutable k;

    constructor(VarianStatis k_) {
        k = k_;
    }

    function daftarkanKunci(bytes calldata kunci) external {
        k.daftarkanKunciPublik(kunci);
    }

    function daftarBerkas(address pasien, bytes32 hashBerkas, address[] calldata penerima, bytes[] calldata bungkusan)
        external
        returns (uint256)
    {
        return k.daftarBerkas(pasien, "cid", hashBerkas, hex"01", penerima, bungkusan);
    }

    function tambahVersi(uint256 idBerkas, bytes32 hashBerkas) external {
        k.tambahVersi(idBerkas, "cid", hashBerkas);
    }

    function berikanIzin(address penerima, bool hakTulis, uint256[] calldata idBerkas, bytes[] calldata bungkusan)
        external
    {
        k.berikanIzin(penerima, hakTulis, idBerkas, bungkusan);
    }

    function cabutIzin(address penerima) external {
        k.cabutIzin(penerima);
    }

    /// Sidik satu versi (CID, hash, waktu), dibaca lewat jalur resmi atas nama aktor ini
    function sidikVersi(uint256 idBerkas, uint256 versiKe) external view returns (bytes32) {
        (string memory cid, bytes32 h, uint64 waktu) = k.ambilVersi(idBerkas, versiKe);
        return keccak256(abi.encode(cid, h, waktu));
    }

    /// Apakah ambilVersi menerima aktor ini sebagai pemanggil
    function bisaAmbil(uint256 idBerkas) external view returns (bool) {
        try k.ambilVersi(idBerkas, 0) returns (string memory, bytes32, uint64) {
            return true;
        } catch {
            return false;
        }
    }
}

/// @notice Harness Echidna untuk invarian I1–I5 (K26) atas VarianStatis. Tiga aktor dapat berperan sebagai pasien,
/// penerima, atau pihak luar; Echidna memilih aktor dan urutan aksinya secara acak. Model izin bayangan hanya
/// diperbarui ketika pemilik catatan sendiri berhasil memberi atau mencabut izin.
/// Setiap properti yang dilanggar dicatat sebagai temuan Tinggi (K19 keputusan kedelapan).
contract UjiInvarianVarianStatis {
    uint256 internal constant N = 3;

    struct Model {
        bool diberikan;
        bool hakTulis;
        bool dicabut;
    }

    VarianStatis public immutable k;
    Aktor[N] internal aktor;
    mapping(address => uint256) internal indeks; // alamat aktor => indeks + 1

    mapping(address => mapping(address => Model)) internal model; // pasien => pemegang
    bool internal pelanggaranI2;
    bool internal pelanggaranI3;

    uint256[] internal idTercatat;
    mapping(uint256 => bytes32[]) internal sidik; // idBerkas => sidik setiap versi saat tercatat

    constructor() {
        k = new VarianStatis();
        for (uint256 i; i < N; ++i) {
            aktor[i] = new Aktor(k);
            indeks[address(aktor[i])] = i + 1;
            aktor[i].daftarkanKunci(abi.encodePacked(bytes1(0x02), bytes32(i + 1))); // 33 bita
        }
    }

    // ---------------- Aksi yang dipanggil Echidna ----------------

    function daftarBerkas(uint8 penulis, uint8 pasien, uint8 penerima, bool sertakanPenerima, bytes32 h) public {
        Aktor w = _aktor(penulis);
        address p = address(_aktor(pasien));
        bool boleh = address(w) == p || k.hakTulisAktif(p, address(w));
        address[] memory pen = new address[](sertakanPenerima ? 1 : 0);
        bytes[] memory bun = new bytes[](pen.length);
        if (sertakanPenerima) {
            pen[0] = address(_aktor(penerima));
            bun[0] = hex"02";
        }
        try w.daftarBerkas(p, h, pen, bun) returns (uint256 id) {
            if (!boleh) pelanggaranI3 = true;
            idTercatat.push(id);
            _catatSidik(id);
        } catch {}
    }

    function tambahVersi(uint8 penulis, uint256 pilih, bytes32 h) public {
        if (idTercatat.length == 0) return;
        uint256 id = idTercatat[pilih % idTercatat.length];
        Aktor w = _aktor(penulis);
        address p = k.pasienBerkas(id);
        bool boleh = address(w) == p || k.hakTulisAktif(p, address(w));
        uint256 sebelum = k.jumlahVersi(id);
        try w.tambahVersi(id, h) {} catch {}
        if (k.jumlahVersi(id) != sebelum) {
            if (!boleh) pelanggaranI3 = true;
            _catatSidik(id);
        }
    }

    /// mode 0: seluruh berkas milik pemanggil (jalur sah); 1: satu berkas tercatat mana pun; 2: daftar kosong
    function berikanIzin(uint8 pemanggil, uint8 penerima, bool hakTulis, uint8 mode, uint256 pilih) public {
        Aktor c = _aktor(pemanggil);
        address r = address(_aktor(penerima));
        uint256[] memory ids;
        if (mode % 3 == 0) {
            ids = k.daftarBerkasPasien(address(c));
        } else if (mode % 3 == 1 && idTercatat.length > 0) {
            ids = new uint256[](1);
            ids[0] = idTercatat[pilih % idTercatat.length];
        }
        bytes[] memory bun = new bytes[](ids.length);
        for (uint256 i; i < ids.length; ++i) bun[i] = hex"03";
        try c.berikanIzin(r, hakTulis, ids, bun) {
            model[address(c)][r] = Model(true, hakTulis, false);
            if (!k.izinAktif(address(c), r) || k.hakTulisAktif(address(c), r) != hakTulis) pelanggaranI2 = true;
        } catch {}
    }

    function cabutIzin(uint8 pemanggil, uint8 penerima) public {
        Aktor c = _aktor(pemanggil);
        address r = address(_aktor(penerima));
        bool aktifSebelum = k.izinAktif(address(c), r);
        try c.cabutIzin(r) {
            if (!aktifSebelum) pelanggaranI2 = true; // izin yang tidak aktif seharusnya tidak dapat dicabut
            model[address(c)][r].dicabut = true;
            if (k.izinAktif(address(c), r) || k.hakTulisAktif(address(c), r)) pelanggaranI2 = true;
        } catch {
            if (aktifSebelum) pelanggaranI2 = true; // pasien selalu dapat mencabut izin aktif miliknya
        }
    }

    // ---------------- Invarian I1–I5 (K26) ----------------

    /// I1: hanya pasien yang dapat memberi dan mencabut izin. Catatan izin setiap pasangan sama dengan model,
    /// yang hanya berubah bila pemilik catatan itu sendiri berhasil memberi atau mencabut.
    function echidna_I1_izin_hanya_diubah_pasien() public view returns (bool) {
        for (uint256 i; i < N; ++i) {
            for (uint256 j; j < N; ++j) {
                address a = address(aktor[i]);
                address b = address(aktor[j]);
                Model memory m = model[a][b];
                bool aktif = m.diberikan && !m.dicabut;
                if (k.izinAktif(a, b) != aktif || k.hakTulisAktif(a, b) != (aktif && m.hakTulis)) return false;
            }
        }
        return true;
    }

    /// I2: peralihan diberi → dicabut → diberi kembali konsisten (diperiksa di setiap aksi izin)
    function echidna_I2_peralihan_izin_konsisten() public view returns (bool) {
        return !pelanggaranI2;
    }

    /// I3: hanya pasien atau pemegang hak tulis aktif yang dapat menulis berkas (diperiksa di setiap aksi tulis)
    function echidna_I3_hanya_penulis_sah() public view returns (bool) {
        return !pelanggaranI3;
    }

    /// I4: riwayat versi tidak pernah berubah: jumlahnya tidak berkurang dan setiap versi tetap sama
    function echidna_I4_riwayat_versi_tetap() public view returns (bool) {
        for (uint256 i; i < idTercatat.length; ++i) {
            uint256 id = idTercatat[i];
            bytes32[] storage s = sidik[id];
            if (k.jumlahVersi(id) < s.length) return false;
            Aktor p = _aktorAlamat(k.pasienBerkas(id));
            for (uint256 v; v < s.length; ++v) {
                if (p.sidikVersi(id, v) != s[v]) return false;
            }
        }
        return true;
    }

    /// I5: ambilVersi menolak pihak tanpa izin aktif (logika kontrak atas msg.sender, bukan jaminan kerahasiaan; K28)
    function echidna_I5_ambilVersi_menolak_tanpa_izin() public view returns (bool) {
        for (uint256 i; i < idTercatat.length; ++i) {
            uint256 id = idTercatat[i];
            address p = k.pasienBerkas(id);
            for (uint256 j; j < N; ++j) {
                address x = address(aktor[j]);
                if (x != p && !k.izinAktif(p, x) && aktor[j].bisaAmbil(id)) return false;
            }
        }
        return true;
    }

    // ---------------- Bantuan ----------------

    function _aktor(uint8 i) internal view returns (Aktor) {
        return aktor[i % N];
    }

    function _aktorAlamat(address a) internal view returns (Aktor) {
        return aktor[indeks[a] - 1];
    }

    function _catatSidik(uint256 id) internal {
        Aktor p = _aktorAlamat(k.pasienBerkas(id));
        uint256 n = k.jumlahVersi(id);
        for (uint256 v = sidik[id].length; v < n; ++v) {
            sidik[id].push(p.sidikVersi(id, v));
        }
    }
}
