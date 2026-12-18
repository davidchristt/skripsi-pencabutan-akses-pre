// Langkah 5.0, skrip 3 dari 3: membuka hasil transformasi pyUmbral di WebAssembly (target Node).
// Pemakaian: node skrip\buka.cjs <folder-versi>   contoh: node skrip\buka.cjs v0.7.0
// Titik periksa T5 dan T6.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createRequire } = require('module');

const folder = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(path.join(folder, 'cfrag.json'))) {
  console.error('Pemakaian: node skrip/buka.cjs <folder-versi berisi bahan.json dan cfrag.json>');
  process.exit(2);
}
const logBerkas = path.join(folder, 'log.txt');
function log(s) { console.log(s); fs.appendFileSync(logBerkas, s + '\n'); }
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const bita = (h) => new Uint8Array(Buffer.from(h, 'hex'));

const req = createRequire(path.join(folder, 'package.json'));
const pkgJson = req('@nucypher/umbral-pre/package.json');

log('=== buka.cjs ===');
log('waktu        : ' + new Date().toISOString());
log('node         : ' + process.version);
log('paket        : @nucypher/umbral-pre ' + pkgJson.version);
log('sha256 skrip : ' + sha(fs.readFileSync(__filename)));

let titik = 'memuat pustaka dan bahan';
try {
  const u = req('@nucypher/umbral-pre');
  const bahan = JSON.parse(fs.readFileSync(path.join(folder, 'bahan.json'), 'utf8'));
  const { cfrag } = JSON.parse(fs.readFileSync(path.join(folder, 'cfrag.json'), 'utf8'));
  log('ukuran cfrag : ' + cfrag.length / 2 + ' bita (dari pyUmbral)');

  // Bahan milik WebAssembly sendiri dimuat ulang dengan serialisasi bawaan pustaka.
  const pkDariBita = (b) => (u.PublicKey.fromCompressedBytes ? u.PublicKey.fromCompressedBytes(b) : u.PublicKey.fromBytes(b));
  const skDariBita = (b) => (u.SecretKey.fromBEBytes ? u.SecretKey.fromBEBytes(b) : u.SecretKey.fromBytes(b));
  const pkPasien = pkDariBita(bita(bahan.pk_pasien));
  const pkTtd = pkDariBita(bita(bahan.pk_ttd));
  const pkDokter = pkDariBita(bita(bahan.pk_dokter));
  const skDokter = skDariBita(bita(bahan.sk_dokter_uji));
  const capsule = u.Capsule.fromBytes(bita(bahan.capsule_asli));
  const ctKunci = bita(bahan.ciphertext_kunci);

  titik = 'T5a CapsuleFrag.fromBytes';
  const cf = u.CapsuleFrag.fromBytes(bita(cfrag));
  titik = 'T5b CapsuleFrag.verify';
  const vcf = cf.verify(capsule, pkTtd, pkPasien, pkDokter);
  log('T5           : LULUS (cfrag diterima dan lolos verifikasi)');

  titik = 'T6 decryptReencrypted';
  const hasil = u.decryptReencrypted(skDokter, pkPasien, capsule, [vcf], ctKunci);
  const cocok = sha(hasil) === bahan.sha256_kunci_aes;
  log('sha256 hasil : ' + sha(hasil));
  log('sha256 asli  : ' + bahan.sha256_kunci_aes);
  log('T6           : ' + (cocok ? 'LULUS (SHA-256 identik)' : 'GAGAL (SHA-256 berbeda)'));
  log('HASIL 5.0    : ' + (cocok ? 'LULUS T1-T6' : 'GAGAL di T6'));
  process.exit(cocok ? 0 : 1);
} catch (e) {
  log('GALAT pada titik "' + titik + '": ' + (e && e.name ? e.name + ': ' : '') + (e && e.message !== undefined ? e.message : String(e)));
  process.exit(1);
}
