// Langkah 5.0, skrip 1 dari 3: membuat bahan Umbral di WebAssembly (target Node).
// Pemakaian: node skrip\buat.cjs <folder-versi>   contoh: node skrip\buat.cjs v0.7.0
// Kunci uji dibangkitkan acak, sekali pakai, BUKAN kunci penelitian.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createRequire } = require('module');

const folder = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(path.join(folder, 'package.json'))) {
  console.error('Pemakaian: node skrip/buat.cjs <folder-versi berisi package.json>');
  process.exit(2);
}
const logBerkas = path.join(folder, 'log.txt');
fs.writeFileSync(logBerkas, '');
function log(s) { console.log(s); fs.appendFileSync(logBerkas, s + '\n'); }
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const hex = (u8) => Buffer.from(u8).toString('hex');

const req = createRequire(path.join(folder, 'package.json'));
const pkgJson = req('@nucypher/umbral-pre/package.json');
const pkgDir = path.dirname(req.resolve('@nucypher/umbral-pre/package.json'));
const wasmPath = path.join(pkgDir, 'pkg-node', 'umbral_pre_wasm_bg.wasm');

log('=== buat.cjs ===');
log('waktu        : ' + new Date().toISOString());
log('node         : ' + process.version);
log('paket        : @nucypher/umbral-pre ' + pkgJson.version);
log('sha256 skrip : ' + sha(fs.readFileSync(__filename)));
log('sha256 wasm  : ' + sha(fs.readFileSync(wasmPath)) + '  (pkg-node)');

let titik = 'memuat pustaka';
try {
  const u = req('@nucypher/umbral-pre');

  // Perbedaan API antarversi: dipilih berdasarkan keberadaan metode, dan metodenya dicatat.
  const pkKeBita = (pk) => (pk.toCompressedBytes ? pk.toCompressedBytes() : pk.toBytes());
  const metodePk = u.PublicKey.prototype.toCompressedBytes ? 'toCompressedBytes' : 'toBytes';
  const capKeBita = (c) => (c.toBytesSimple ? c.toBytesSimple() : c.toBytes());
  const metodeCap = u.Capsule.prototype.toBytesSimple ? 'toBytesSimple' : 'toBytes';
  const skKeBita = (sk) => (sk.toBEBytes ? sk.toBEBytes() : sk.toSecretBytes());

  titik = 'membangkitkan kunci';
  const skPasien = u.SecretKey.random();
  const pkPasien = skPasien.publicKey();
  const skTtd = u.SecretKey.random();
  const signer = new u.Signer(skTtd);
  const pkTtd = signer.verifyingKey();
  const skDokter = u.SecretKey.random();
  const pkDokter = skDokter.publicKey();

  titik = 'enkripsi kunci AES untuk pasien';
  const kunciAes = crypto.randomBytes(32);
  const [capsule, ctKunci] = u.encrypt(pkPasien, new Uint8Array(kunciAes));

  titik = 'membuat kfrag pasien ke dokter';
  const kfrags = u.generateKFrags(skPasien, pkDokter, signer, 1, 1, true, true);
  const vkfrag = kfrags[0];

  titik = 'Kendali A';
  const vcfragA = u.reencrypt(capsule, vkfrag);
  const hasilA = u.decryptReencrypted(skDokter, pkPasien, capsule, [vcfragA], ctKunci);
  const kendaliA = sha(hasilA) === sha(kunciAes);
  log('Kendali A    : ' + (kendaliA ? 'LULUS' : 'GAGAL') + ' (transformasi dan dekripsi seluruhnya di WebAssembly)');

  titik = 'serialisasi bahan';
  const bahan = {
    versi_paket: pkgJson.version,
    metode: { publik: metodePk, capsule: metodeCap, kfrag: 'VerifiedKeyFrag.toBytes' },
    pk_pasien: hex(pkKeBita(pkPasien)),
    pk_ttd: hex(pkKeBita(pkTtd)),
    pk_dokter: hex(pkKeBita(pkDokter)),
    capsule: hex(capKeBita(capsule)),
    capsule_asli: hex(capsule.toBytes()),
    ciphertext_kunci: hex(ctKunci),
    kfrag: hex(vkfrag.toBytes()),
    sk_dokter_uji: hex(skKeBita(skDokter)),
    sha256_kunci_aes: sha(kunciAes),
  };
  fs.writeFileSync(path.join(folder, 'bahan.json'), JSON.stringify(bahan, null, 2));
  log('metode       : publik=' + metodePk + ', capsule=' + metodeCap + ', kfrag=VerifiedKeyFrag.toBytes');
  for (const k of ['pk_pasien', 'pk_ttd', 'pk_dokter', 'capsule', 'capsule_asli', 'ciphertext_kunci', 'kfrag']) {
    log('ukuran ' + k.padEnd(17) + ': ' + bahan[k].length / 2 + ' bita');
  }
  log('sha256 kunci : ' + bahan.sha256_kunci_aes);
  log('bahan.json ditulis. Lanjut: proses.py');
  process.exit(kendaliA ? 0 : 1);
} catch (e) {
  log('GALAT pada titik "' + titik + '": ' + (e && e.name ? e.name + ': ' : '') + (e && e.message !== undefined ? e.message : String(e)));
  process.exit(1);
}
