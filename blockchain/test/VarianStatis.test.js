const { expect } = require("chai");
const { ethers } = require("hardhat");

const H = ethers.keccak256(ethers.toUtf8Bytes("isi")); // pengganti hash 32 bita
const bita = (hex) => (hex.length - 2) / 2;

async function siapkan() {
  const ecies = await import("../../shared/ecies.js");
  const { buatKunci } = await import("../../shared/enkripsi.js");
  const [pasien, dokter, rs] = await ethers.getSigners();
  const kunci = { pasien: ecies.buatPasanganKunci(), dokter: ecies.buatPasanganKunci(), rs: ecies.buatPasanganKunci() };
  const k = await ethers.deployContract("VarianStatis");
  await k.connect(dokter).daftarkanKunciPublik(kunci.dokter.kunciPublik);
  await k.connect(rs).daftarkanKunciPublik(kunci.rs.kunciPublik);
  return { k, pasien, dokter, rs, kunci, ...ecies, buatKunci };
}

describe("VarianStatis — Varian 1", function () {
  it("bungkusan yang tercatat di kontrak 129 bita, 258 bita dengan satu penerima (butir verifikasi 8)", async function () {
    const { k, pasien, dokter, kunci, bungkus, buka, buatKunci } = await siapkan();
    await k.connect(pasien).berikanIzin(dokter.address, false, [], []);
    const aes = buatKunci();
    await k.connect(pasien).daftarBerkas(pasien.address, "cidV1", H,
      await bungkus(kunci.pasien.kunciPublik, aes), [dokter.address], [await bungkus(kunci.dokter.kunciPublik, aes)]);

    const bp = await k.bungkusan(1, pasien.address);
    const bd = await k.bungkusan(1, dokter.address);
    expect([bita(bp), bita(bd), bita(bp) + bita(bd)]).to.deep.equal([129, 129, 258]);
    expect(await buka(kunci.dokter.kunciPrivat, ethers.getBytes(bd))).to.deep.equal(aes);
  });

  it("izin atas seluruh berkas pasien dalam satu transaksi (K17 kelima)", async function () {
    const { k, pasien, dokter, kunci, bungkus, buka, buatKunci } = await siapkan();
    const aes = [buatKunci(), buatKunci(), buatKunci()];
    for (const a of aes) await k.connect(pasien).daftarBerkas(pasien.address, "cid", H, await bungkus(kunci.pasien.kunciPublik, a), [], []);

    const ulang = await Promise.all(aes.map((a) => bungkus(kunci.dokter.kunciPublik, a)));
    await expect(k.connect(pasien).berikanIzin(dokter.address, false, [1, 2, 3], ulang)).to.emit(k, "IzinDiberikan");
    for (let i = 0; i < 3; i++) {
      expect(await buka(kunci.dokter.kunciPrivat, ethers.getBytes(await k.bungkusan(i + 1, dokter.address)))).to.deep.equal(aes[i]);
    }
  });

  it("pasien tidak dapat menulis bungkusan pada berkas pasien lain", async function () {
    const { k, pasien, dokter, rs, kunci, bungkus, buatKunci } = await siapkan();
    await k.connect(pasien).daftarBerkas(pasien.address, "cid", H, await bungkus(kunci.pasien.kunciPublik, buatKunci()), [], []);
    await expect(k.connect(rs).berikanIzin(dokter.address, false, [1], [await bungkus(kunci.dokter.kunciPublik, buatKunci())]))
      .to.be.revertedWithCustomError(k, "BukanPasien");
  });

  it("versi baru memakai kunci lama; bungkusan pihak yang dicabut tetap membukanya (cacat yang dibuktikan S2)", async function () {
    const { k, pasien, dokter, rs, kunci, bungkus, buka, buatKunci } = await siapkan();
    await k.connect(pasien).berikanIzin(rs.address, true, [], []);
    await k.connect(pasien).berikanIzin(dokter.address, false, [], []);
    const aes = buatKunci(); // dibangkitkan rumah sakit untuk berkas baru
    await k.connect(rs).daftarBerkas(pasien.address, "cidV1", H, await bungkus(kunci.pasien.kunciPublik, aes),
      [rs.address, dokter.address], [await bungkus(kunci.rs.kunciPublik, aes), await bungkus(kunci.dokter.kunciPublik, aes)]);
    const lama = await k.bungkusan(1, dokter.address);

    await k.connect(pasien).cabutIzin(dokter.address);
    const aesRs = await buka(kunci.rs.kunciPrivat, ethers.getBytes(await k.bungkusan(1, rs.address))); // K17 kedua
    await k.connect(rs).tambahVersi(1, "cidV2", H); // dienkripsi ulang dengan aesRs, tanpa bungkusan baru (K2)

    expect(await k.jumlahVersi(1)).to.equal(2n);
    expect(await k.bungkusan(1, dokter.address)).to.equal(lama);
    expect(await buka(kunci.dokter.kunciPrivat, ethers.getBytes(lama))).to.deep.equal(aesRs);
  });
});