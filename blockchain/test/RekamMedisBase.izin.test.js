const { expect } = require("chai");
const { ethers } = require("hardhat");

const KUNCI = "0x02" + "11".repeat(32); // 33 bita tiruan

async function siapkan() {
  const [pasien, dokter, rs, lain] = await ethers.getSigners();
  const k = await ethers.deployContract("RekamMedisBaseUji");
  await k.connect(dokter).daftarkanKunciPublik(KUNCI);
  await k.connect(rs).daftarkanKunciPublik(KUNCI);
  return { k, pasien, dokter, rs, lain };
}

describe("RekamMedisBase — kunci publik dan izin", function () {
  it("menolak kunci publik yang bukan 33 bita", async function () {
    const { k, lain } = await siapkan();
    await expect(k.connect(lain).daftarkanKunciPublik("0x" + "11".repeat(32)))
      .to.be.revertedWithCustomError(k, "KunciPublikTidakSah");
  });

  it("menolak izin bagi penerima tanpa kunci publik dan bagi diri sendiri", async function () {
    const { k, pasien, lain } = await siapkan();
    await expect(k.connect(pasien).berikanIzin(lain.address, false))
      .to.be.revertedWithCustomError(k, "KunciPublikBelumTerdaftar");
    await expect(k.connect(pasien).berikanIzin(pasien.address, false))
      .to.be.revertedWithCustomError(k, "PenerimaTidakSah");
  });

  it("beri, cabut, lalu beri ulang izin (K17 kelima, konsekuensi 6)", async function () {
    const { k, pasien, dokter } = await siapkan();
    await k.connect(pasien).berikanIzin(dokter.address, false);
    expect(await k.izinAktif(pasien.address, dokter.address)).to.equal(true);

    await expect(k.connect(pasien).cabutIzin(dokter.address))
      .to.emit(k, "IzinDicabut").withArgs(pasien.address, dokter.address);
    expect(await k.izinAktif(pasien.address, dokter.address)).to.equal(false);

    await expect(k.connect(pasien).cabutIzin(dokter.address))
      .to.be.revertedWithCustomError(k, "IzinTidakAktif");

    await k.connect(pasien).berikanIzin(dokter.address, false);
    expect(await k.izinAktif(pasien.address, dokter.address)).to.equal(true);
  });
});