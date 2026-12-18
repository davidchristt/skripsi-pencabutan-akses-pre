"""Butir verifikasi 18: cfrag lama tidak dapat dipakai pada capsule baru (dasar S2-sub).
pyUmbral 0.3.0, ambang satu-dari-satu (K8). Pesan = kunci AES 32 bita (K1), baru per versi (K2)."""
import hashlib, os, sys
from umbral import (SecretKey, Signer, CapsuleFrag, VerificationError, encrypt,
                    generate_kfrags, reencrypt, decrypt_reencrypted)

sha = lambda b: hashlib.sha256(b).hexdigest()
sk_pasien, sk_ttd, sk_dokter = SecretKey.random(), SecretKey.random(), SecretKey.random()
pk_pasien, pk_ttd, pk_dokter = sk_pasien.public_key(), sk_ttd.public_key(), sk_dokter.public_key()
kfrag = generate_kfrags(delegating_sk=sk_pasien, receiving_pk=pk_dokter,
                        signer=Signer(sk_ttd), threshold=1, shares=1)[0]

kunci_lama, kunci_baru = os.urandom(32), os.urandom(32)
capsule_lama, ct_lama = encrypt(pk_pasien, kunci_lama)   # versi 1, sebelum pencabutan
capsule_baru, ct_baru = encrypt(pk_pasien, kunci_baru)   # versi 2, sesudah pencabutan
cfrag_lama = reencrypt(capsule=capsule_lama, kfrag=kfrag)  # disimpan Dokter
cfrag_lama_bita = bytes(cfrag_lama)                        # bentuk yang dipegang Dokter
kunci = dict(verifying_pk=pk_ttd, delegating_pk=pk_pasien, receiving_pk=pk_dokter)

def buka(capsule, cfrags, ct):
    return decrypt_reencrypted(receiving_sk=sk_dokter, delegating_pk=pk_pasien,
                               capsule=capsule, verified_cfrags=cfrags, ciphertext=ct)

hasil = []
# (a) cfrag lama diverifikasi terhadap capsule baru -> diharapkan ditolak
try:
    CapsuleFrag.from_bytes(cfrag_lama_bita).verify(capsule_baru, **kunci)
    hasil.append(("a", False, "verifikasi DITERIMA"))
except VerificationError as e:
    hasil.append(("a", True, f"ditolak {type(e).__name__}: {e}"))

# (b) cfrag lama yang sah untuk capsule lama dipaksakan ke capsule baru -> diharapkan gagal
cf_sah_lama = CapsuleFrag.from_bytes(cfrag_lama_bita).verify(capsule_lama, **kunci)
try:
    buka(capsule_baru, [cf_sah_lama], ct_baru)
    hasil.append(("b", False, "dekripsi BERHASIL"))
except ValueError as e:
    hasil.append(("b", True, f"gagal {type(e).__name__}: {e}"))

# (c) kendali: pasangan yang benar berhasil dan identik
ok1 = sha(buka(capsule_lama, [cf_sah_lama], ct_lama)) == sha(kunci_lama)
ok2 = sha(buka(capsule_baru, [reencrypt(capsule=capsule_baru, kfrag=kfrag)], ct_baru)) == sha(kunci_baru)
hasil.append(("c", ok1 and ok2, f"cfrag lama+capsule lama identik={ok1}; cfrag baru+capsule baru identik={ok2}"))

for kode, lulus, ket in hasil:
    print(f"({kode}) {'SESUAI' if lulus else 'TIDAK SESUAI'} - {ket}")
semua = all(l for _, l, _ in hasil)
print("KESIMPULAN:", "LULUS" if semua else "TIDAK LULUS")
sys.exit(0 if semua else 1)
