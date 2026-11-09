const { expect } = require("chai");
const { ethers } = require("hardhat");

const H = ethers.keccak256(ethers.toUtf8Bytes("isi")); // pengganti hash 32 bita
const bita = (hex) => (hex.length - 2) / 2;
const ISI = new TextEncoder().encode("rekam medis versi baru"); // isi uji, bukan berkas FHIR

async function siapkan() {
  const ecies = await import("../../shared/ecies.js");
  const { buatKunci, enkripsi, dekripsi } = await import("../../shared/enkripsi.js");
  const [pasien, dokter, rs, lain] = await ethers.getSigners();
  const kunci = {
    pasien: ecies.buatPasanganKunci(), dokter: ecies.buatPasanganKunci(),
    rs: ecies.buatPasanganKunci(), lain: ecies.buatPasanganKunci(),
  };
  const k = await ethers.deployContract("VarianRotasiKunci");
  await k.connect(dokter).daftarkanKunciPublik(kunci.dokter.kunciPublik);
  await k.connect(rs).daftarkanKunciPublik(kunci.rs.kunciPublik);
  return { k, pasien, dokter, rs, lain, kunci, ...ecies, buatKunci, enkripsi, dekripsi };
}

/** Bahan pemberian izin Varian 2: pasien membuka bungkusannya untuk setiap versi setiap berkas, lalu membungkus ulang. */
async function bahanIzin(k, pasien, kunciPasien, kunciPublikPenerima, bungkus, buka) {
  const id = [], versi = [], b = [];
  for (const i of await k.daftarBerkasPasien(pasien.address)) {
    const n = await k.jumlahVersi(i);
    for (let v = 0n; v < n; v++) {
      const aes = await buka(kunciPasien.kunciPrivat, ethers.getBytes(await k.bungkusan(i, v, pasien.address)));
      id.push(i); versi.push(v); b.push(await bungkus(kunciPublikPenerima, aes));
    }
  }
  return { id, versi, b };
}

describe("VarianRotasiKunci — Varian 2", function () {
  it("bungkusan 129 bita per versi untuk pasien dan penerima aktif; tiap versi berkunci sendiri (K2, K9)", async function () {
    const { k, pasien, dokter, kunci, bungkus, buka, buatKunci } = await siapkan();
    await k.connect(pasien).berikanIzin(dokter.address, false, [], [], []);
    const aes = [buatKunci(), buatKunci()];
    await k.connect(pasien).daftarBerkas(pasien.address, "cidV0", H, await bungkus(kunci.pasien.kunciPublik, aes[0]),
      [dokter.address], [await bungkus(kunci.dokter.kunciPublik, aes[0])]);
    await k.connect(pasien).tambahVersi(1, "cidV1", H, await bungkus(kunci.pasien.kunciPublik, aes[1]),
      [dokter.address], [await bungkus(kunci.dokter.kunciPublik, aes[1])]);

    for (const v of [0, 1]) {
      const bp = await k.bungkusan(1, v, pasien.address);
      const bd = await k.bungkusan(1, v, dokter.address);
      expect([bita(bp), bita(bd)]).to.deep.equal([129, 129]);
      expect(await buka(kunci.pasien.kunciPrivat, ethers.getBytes(bp))).to.deep.equal(aes[v]);
      expect(await buka(kunci.dokter.kunciPrivat, ethers.getBytes(bd))).to.deep.equal(aes[v]);
    }
    expect(aes[0]).to.not.deep.equal(aes[1]);
  });

  it("pihak yang dicabut tidak mendapat bungkusan versi baru dan gagal membukanya; bungkusan lamanya tetap (S2, S1b)", async function () {
    const { k, pasien, dokter, rs, kunci, bungkus, buka, buatKunci, enkripsi, dekripsi } = await siapkan();
    await k.connect(pasien).berikanIzin(rs.address, true, [], [], []);
    await k.connect(pasien).berikanIzin(dokter.address, false, [], [], []);
    const aes0 = buatKunci(); // dibangkitkan rumah sakit untuk berkas baru
    await k.connect(rs).daftarBerkas(pasien.address, "cidV0", H, await bungkus(kunci.pasien.kunciPublik, aes0),
      [rs.address, dokter.address], [await bungkus(kunci.rs.kunciPublik, aes0), await bungkus(kunci.dokter.kunciPublik, aes0)]);
    const lama = await k.bungkusan(1, 0, dokter.address);

    await k.connect(pasien).cabutIzin(dokter.address);
    // Penulis membungkus kunci baru hanya untuk penerima yang izinnya masih aktif (K6 asumsi 1 Varian 2)
    const aktif = [];
    for (const p of [rs.address, dokter.address]) if (await k.izinAktif(pasien.address, p)) aktif.push(p);
    expect(aktif).to.deep.equal([rs.address]);
    const aes1 = buatKunci(); // kunci baru untuk versi baru (K2)
    const objekV1 = await enkripsi(aes1, ISI);
    await k.connect(rs).tambahVersi(1, "cidV1", H, await bungkus(kunci.pasien.kunciPublik, aes1),
      aktif, [await bungkus(kunci.rs.kunciPublik, aes1)]);

    expect(await k.jumlahVersi(1)).to.equal(2n);
    expect(await k.bungkusan(1, 1, dokter.address)).to.equal("0x");
    expect(await k.bungkusan(1, 0, dokter.address)).to.equal(lama);
    const kunciLama = await buka(kunci.dokter.kunciPrivat, ethers.getBytes(lama));
    expect(kunciLama).to.deep.equal(aes0); // bahan lama tetap terbuka (S1b)
    expect(await dekripsi(kunciLama, objekV1).then(() => "terbuka", () => "gagal")).to.equal("gagal"); // S2 tertutup
    const kunciRs = await buka(kunci.rs.kunciPrivat, ethers.getBytes(await k.bungkusan(1, 1, rs.address)));
    expect(await dekripsi(kunciRs, objekV1)).to.deep.equal(ISI); // penerima aktif tetap membaca
  });

  it("pemberian izin membungkus kunci setiap versi setiap berkas; penerima baru membuka semuanya (K17 keenam)", async function () {
    const { k, pasien, dokter, kunci, bungkus, buka, buatKunci } = await siapkan();
    const asli = new Map(); // "id:versi" => kunci AES
    const kp = kunci.pasien.kunciPublik;
    for (const [id, n] of [[1, 3], [2, 1]]) { // berkas 1 tiga versi, berkas 2 satu versi
      for (let v = 0; v < n; v++) {
        const aes = buatKunci();
        asli.set(`${id}:${v}`, aes);
        if (v === 0) await k.connect(pasien).daftarBerkas(pasien.address, "cid", H, await bungkus(kp, aes), [], []);
        else await k.connect(pasien).tambahVersi(id, "cid", H, await bungkus(kp, aes), [], []);
      }
    }

    const { id, versi, b } = await bahanIzin(k, pasien, kunci.pasien, kunci.dokter.kunciPublik, bungkus, buka);
    expect(b.length).to.equal(asli.size); // pemeriksaan sebelum kirim: jumlah bungkusan = jumlah seluruh versi (K23 kedua)
    await expect(k.connect(pasien).berikanIzin(dokter.address, false, id, versi, b))
      .to.emit(k, "IzinDiberikan").withArgs(pasien.address, dokter.address, false);
    for (const [kunciMap, aes] of asli) {
      const [i, v] = kunciMap.split(":");
      const bd = await k.bungkusan(i, v, dokter.address);
      expect(await buka(kunci.dokter.kunciPrivat, ethers.getBytes(bd))).to.deep.equal(aes);
    }
  });

  it("pemberian izin dengan daftar kosong diterima, sama dengan Varian 1 (K34 kesatu)", async function () {
    const { k, pasien, dokter } = await siapkan();
    await k.connect(pasien).berikanIzin(dokter.address, false, [], [], []);
    expect(await k.izinAktif(pasien.address, dokter.address)).to.equal(true);
  });

  it("penolakan: BukanPasien, PanjangTidakSama, BukanPenulis, BerkasTidakAda", async function () {
    const { k, pasien, dokter, rs, lain, kunci, bungkus, buatKunci } = await siapkan();
    const b = await bungkus(kunci.pasien.kunciPublik, buatKunci());
    await k.connect(pasien).daftarBerkas(pasien.address, "cid", H, b, [], []);

    await expect(k.connect(rs).berikanIzin(dokter.address, false, [1], [0], [b]))
      .to.be.revertedWithCustomError(k, "BukanPasien");
    await expect(k.connect(pasien).berikanIzin(dokter.address, false, [1], [0, 1], [b]))
      .to.be.revertedWithCustomError(k, "PanjangTidakSama");
    await expect(k.connect(pasien).berikanIzin(dokter.address, false, [1], [0], []))
      .to.be.revertedWithCustomError(k, "PanjangTidakSama");
    await expect(k.connect(pasien).daftarBerkas(pasien.address, "cid", H, b, [dokter.address], []))
      .to.be.revertedWithCustomError(k, "PanjangTidakSama");
    await expect(k.connect(pasien).tambahVersi(1, "cid", H, b, [dokter.address], []))
      .to.be.revertedWithCustomError(k, "PanjangTidakSama");
    await expect(k.connect(lain).tambahVersi(1, "cid", H, b, [], []))
      .to.be.revertedWithCustomError(k, "BukanPenulis");
    await expect(k.connect(pasien).tambahVersi(9, "cid", H, b, [], []))
      .to.be.revertedWithCustomError(k, "BerkasTidakAda");
  });

  it("kontrak tidak memeriksa penerima pada daftarBerkas dan tambahVersi (pengamatan K34 kedua; asumsi penulis K6)", async function () {
    const { k, pasien, rs, lain, kunci, bungkus, buka, buatKunci } = await siapkan();
    await k.connect(pasien).berikanIzin(rs.address, true, [], [], []);
    const aes = [buatKunci(), buatKunci()];
    await k.connect(rs).daftarBerkas(pasien.address, "cidV0", H, await bungkus(kunci.pasien.kunciPublik, aes[0]),
      [lain.address], [await bungkus(kunci.lain.kunciPublik, aes[0])]);
    await k.connect(rs).tambahVersi(1, "cidV1", H, await bungkus(kunci.pasien.kunciPublik, aes[1]),
      [lain.address], [await bungkus(kunci.lain.kunciPublik, aes[1])]);

    expect(await k.izinAktif(pasien.address, lain.address)).to.equal(false);
    for (const v of [0, 1]) {
      const bl = await k.bungkusan(1, v, lain.address);
      expect(await buka(kunci.lain.kunciPrivat, ethers.getBytes(bl))).to.deep.equal(aes[v]);
    }
  });
});
