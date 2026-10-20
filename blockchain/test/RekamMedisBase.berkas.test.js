const { expect } = require("chai");
const { ethers } = require("hardhat");

const KUNCI = "0x02" + "11".repeat(32);
const H1 = ethers.keccak256(ethers.toUtf8Bytes("v1")); // pengganti hash 32 bita
const H2 = ethers.keccak256(ethers.toUtf8Bytes("v2"));

async function siapkan() {
  const [pasien, dokter, rs] = await ethers.getSigners();
  const k = await ethers.deployContract("RekamMedisBaseUji");
  await k.connect(dokter).daftarkanKunciPublik(KUNCI);
  await k.connect(rs).daftarkanKunciPublik(KUNCI);
  return { k, pasien, dokter, rs };
}

describe("RekamMedisBase — berkas dan riwayat versi", function () {
  it("hanya pasien atau pemegang hak tulis aktif yang dapat menulis (K17 kesatu)", async function () {
    const { k, pasien, rs } = await siapkan();
    await expect(k.connect(rs).daftarBerkas(pasien.address, "cidA", H1))
      .to.be.revertedWithCustomError(k, "BukanPenulis");

    await k.connect(pasien).berikanIzin(rs.address, false); // izin baca saja
    await expect(k.connect(rs).daftarBerkas(pasien.address, "cidA", H1))
      .to.be.revertedWithCustomError(k, "BukanPenulis");

    await k.connect(pasien).berikanIzin(rs.address, true); // dengan hak tulis
    await expect(k.connect(rs).daftarBerkas(pasien.address, "cidA", H1))
      .to.emit(k, "BerkasDidaftarkan").withArgs(1n, pasien.address, rs.address);

    await k.connect(pasien).cabutIzin(rs.address);
    await expect(k.connect(rs).daftarBerkas(pasien.address, "cidB", H1))
      .to.be.revertedWithCustomError(k, "BukanPenulis");
  });

  it("versi baru ditambahkan tanpa menimpa versi lama (K17 ketiga)", async function () {
    const { k, pasien } = await siapkan();
    await k.connect(pasien).daftarBerkas(pasien.address, "cidV1", H1);
    await k.connect(pasien).tambahVersi(1, "cidV2", H2);

    expect(await k.jumlahVersi(1)).to.equal(2n);
    const v0 = await k.connect(pasien).ambilVersi(1, 0);
    const v1 = await k.connect(pasien).ambilVersi(1, 1);
    expect([v0.cid, v0.hashBerkas]).to.deep.equal(["cidV1", H1]);
    expect([v1.cid, v1.hashBerkas]).to.deep.equal(["cidV2", H2]);
    expect(await k.daftarBerkasPasien(pasien.address)).to.deep.equal([1n]);
  });

  it("ambilVersi menolak pihak yang izinnya dicabut (replikasi Romel)", async function () {
    const { k, pasien, dokter } = await siapkan();
    await k.connect(pasien).daftarBerkas(pasien.address, "cidV1", H1);
    await k.connect(pasien).berikanIzin(dokter.address, false);
    expect((await k.connect(dokter).ambilVersi(1, 0)).cid).to.equal("cidV1");

    await k.connect(pasien).cabutIzin(dokter.address);
    await expect(k.connect(dokter).ambilVersi(1, 0))
      .to.be.revertedWithCustomError(k, "AksesDitolak");
  });
});