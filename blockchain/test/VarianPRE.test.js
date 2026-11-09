const { expect } = require("chai");
const { ethers } = require("hardhat");

const H = ethers.keccak256(ethers.toUtf8Bytes("isi")); // pengganti hash 32 bita
const bita = (hex) => (hex.length - 2) / 2;

// Pengganti bahan kunci Umbral: 98 bita capsule disambung 72 bita ciphertext kunci (K9), acak dan tanpa bita nol.
// Kontrak tidak menafsirkan isinya; bahan Umbral sungguhan diuji pada layanan pembantu (5.6b) dan skrip skenario (5.8).
function bahanAcak() {
  const b = ethers.randomBytes(170);
  for (let i = 0; i < b.length; i++) if (b[i] === 0) b[i] = 1;
  return ethers.hexlify(b);
}
const kunci33 = () => ethers.hexlify(ethers.concat(["0x02", ethers.randomBytes(32)]));

async function siapkan() {
  const [pasien, dokter, rs, lain] = await ethers.getSigners();
  const k = await ethers.deployContract("VarianPRE");
  for (const s of [pasien, dokter, rs, lain]) await k.connect(s).daftarkanKunciPublik(kunci33());
  return { k, pasien, dokter, rs, lain };
}

describe("VarianPRE — Varian 3", function () {
  it("bahan kunci 170 bita per versi untuk pasien; getter mengembalikan pasien dan bahan; tiap versi terpisah (K9, K36 kedua)", async function () {
    const { k, pasien, rs } = await siapkan();
    await k.connect(pasien).berikanIzin(rs.address, true);
    const bahan = [bahanAcak(), bahanAcak(), bahanAcak()];
    await k.connect(rs).daftarBerkas(pasien.address, "cidV0", H, bahan[0]);
    await k.connect(rs).tambahVersi(1, "cidV1", H, bahan[1]);
    await k.connect(pasien).tambahVersi(1, "cidV2", H, bahan[2]);

    expect(await k.jumlahVersi(1)).to.equal(3n);
    for (const v of [0, 1, 2]) {
      const [p, b] = await k.bahanKunci(1, v);
      expect(p).to.equal(pasien.address);
      expect(b).to.equal(bahan[v]);
      expect(bita(b)).to.equal(170);
    }
    expect(new Set(bahan).size).to.equal(3);
  });

  it("pemberian izin tanpa bahan kunci: gas tidak bergantung jumlah berkas; izin dan pencabutan tidak mengubah bahan (K36 ketiga)", async function () {
    const { k, pasien, dokter, rs, lain } = await siapkan();
    await k.connect(pasien).daftarBerkas(pasien.address, "cidA", H, bahanAcak());
    for (let i = 0; i < 3; i++) await k.connect(lain).daftarBerkas(lain.address, `cidB${i}`, H, bahanAcak());
    const sebelum = [await k.bahanKunci(1, 0), await k.bahanKunci(2, 0)];

    // Penerima sama, sehingga calldata kedua transaksi identik; yang berbeda hanya jumlah berkas pasien (1 dan 3).
    const g1 = (await (await k.connect(pasien).berikanIzin(dokter.address, false)).wait()).gasUsed;
    const g3 = (await (await k.connect(lain).berikanIzin(dokter.address, false)).wait()).gasUsed;
    expect(g1).to.equal(g3);
    await expect(k.connect(pasien).berikanIzin(rs.address, true))
      .to.emit(k, "IzinDiberikan").withArgs(pasien.address, rs.address, true);
    await k.connect(pasien).cabutIzin(dokter.address);

    expect([await k.bahanKunci(1, 0), await k.bahanKunci(2, 0)]).to.deep.equal(sebelum);
    expect(await k.izinAktif(pasien.address, dokter.address)).to.equal(false);
    expect(await k.hakTulisAktif(pasien.address, rs.address)).to.equal(true);
  });

  it("kunci verifikasi 33 bita didaftarkan pasien sendiri, terpisah dari kunci publik; panjang lain ditolak (K36 pertama)", async function () {
    const { k, pasien } = await siapkan();
    const publik = await k.kunciPublik(pasien.address);
    expect(await k.kunciVerifikasi(pasien.address)).to.equal("0x");

    const kv = kunci33();
    await expect(k.connect(pasien).daftarkanKunciVerifikasi(kv))
      .to.emit(k, "KunciVerifikasiDidaftarkan").withArgs(pasien.address, kv);
    expect(await k.kunciVerifikasi(pasien.address)).to.equal(kv);
    expect(await k.kunciPublik(pasien.address)).to.equal(publik);

    for (const n of [0, 32, 34, 65]) {
      await expect(k.connect(pasien).daftarkanKunciVerifikasi(ethers.randomBytes(n)))
        .to.be.revertedWithCustomError(k, "KunciVerifikasiTidakSah");
    }
    const kv2 = kunci33(); // boleh ditimpa, sama dengan daftarkanKunciPublik
    await k.connect(pasien).daftarkanKunciVerifikasi(kv2);
    expect(await k.kunciVerifikasi(pasien.address)).to.equal(kv2);
  });

  it("capsule yang sama dengan versi sebelumnya tidak ditolak kontrak (K34 kesembilan)", async function () {
    const { k, pasien } = await siapkan();
    const bahan = bahanAcak();
    await k.connect(pasien).daftarBerkas(pasien.address, "cidV0", H, bahan);
    await expect(k.connect(pasien).tambahVersi(1, "cidV1", H, bahan)).to.not.be.reverted;
    expect((await k.bahanKunci(1, 1))[1]).to.equal((await k.bahanKunci(1, 0))[1]);
  });

  it("penolakan: BukanPenulis, BerkasTidakAda, VersiTidakAda, KunciPublikBelumTerdaftar, PenerimaTidakSah", async function () {
    const { k, pasien, dokter, rs, lain } = await siapkan();
    await expect(k.connect(lain).daftarBerkas(pasien.address, "cid", H, bahanAcak()))
      .to.be.revertedWithCustomError(k, "BukanPenulis");
    await k.connect(pasien).daftarBerkas(pasien.address, "cidV0", H, bahanAcak());
    await k.connect(pasien).berikanIzin(dokter.address, false); // hanya baca
    await expect(k.connect(dokter).tambahVersi(1, "cidV1", H, bahanAcak()))
      .to.be.revertedWithCustomError(k, "BukanPenulis");
    await expect(k.connect(pasien).tambahVersi(99, "cid", H, bahanAcak()))
      .to.be.revertedWithCustomError(k, "BerkasTidakAda");
    await expect(k.bahanKunci(99, 0)).to.be.revertedWithCustomError(k, "BerkasTidakAda");
    await expect(k.bahanKunci(1, 1)).to.be.revertedWithCustomError(k, "VersiTidakAda");

    const tanpaKunci = ethers.Wallet.createRandom().address;
    await expect(k.connect(pasien).berikanIzin(tanpaKunci, false))
      .to.be.revertedWithCustomError(k, "KunciPublikBelumTerdaftar").withArgs(tanpaKunci);
    await expect(k.connect(pasien).berikanIzin(pasien.address, false))
      .to.be.revertedWithCustomError(k, "PenerimaTidakSah");
    await expect(k.connect(pasien).berikanIzin(ethers.ZeroAddress, false))
      .to.be.revertedWithCustomError(k, "PenerimaTidakSah");
    expect(await k.izinAktif(pasien.address, rs.address)).to.equal(false);
  });

  it("sesudah pencabutan, jalur resmi ditolak tetapi bahan kunci versi baru tetap terbaca publik (prasyarat S2-sub dan S2-proxy)", async function () {
    const { k, pasien, dokter, rs } = await siapkan();
    await k.connect(pasien).berikanIzin(rs.address, true);
    await k.connect(pasien).berikanIzin(dokter.address, false);
    await k.connect(rs).daftarBerkas(pasien.address, "cidV0", H, bahanAcak());
    await k.connect(pasien).cabutIzin(dokter.address);
    const baru = bahanAcak();
    await k.connect(rs).tambahVersi(1, "cidV1", H, baru);

    await expect(k.connect(dokter).ambilVersi(1, 1)).to.be.revertedWithCustomError(k, "AksesDitolak");
    const [p, b] = await k.connect(dokter).bahanKunci(1, 1);
    expect([p, b]).to.deep.equal([pasien.address, baru]);
  });
});
