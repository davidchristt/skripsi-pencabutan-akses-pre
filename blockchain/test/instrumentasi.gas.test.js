const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Instrumentasi — gas dari transaction receipt", function () {
  it("ukurGas mengembalikan gasUsed dari receipt transaksi sungguhan", async function () {
    const { ukurGas } = await import("../../shared/instrumentasi.js"); // modul ES dari folder shared
    const [, dokter] = await ethers.getSigners();
    const k = await ethers.deployContract("RekamMedisBaseUji");

    const { gas, receipt } = await ukurGas(k.connect(dokter).daftarkanKunciPublik("0x02" + "11".repeat(32)));

    expect(receipt.status).to.equal(1); // transaksi berhasil
    expect(gas).to.equal(receipt.gasUsed);
    expect(gas > 21000n).to.equal(true); // di atas biaya dasar transaksi
  });
});