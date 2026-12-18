# U1 — ketidakterikatan kfrag pada berkas (Catatan Keputusan bagian 2)
import os, hashlib
from umbral import SecretKey, Signer, encrypt, generate_kfrags, reencrypt, decrypt_reencrypted

sk_pasien, sk_dokter = SecretKey.random(), SecretKey.random()
pk_pasien, pk_dokter = sk_pasien.public_key(), sk_dokter.public_key()
signer = Signer(SecretKey.random())

# kfrag dibuat LEBIH DULU, sebelum berkas A dan B ada
kfrag = generate_kfrags(delegating_sk=sk_pasien, receiving_pk=pk_dokter,
                        signer=signer, threshold=1, shares=1)[0]

berkas_a, berkas_b = os.urandom(1024), os.urandom(1024)
capsule_a, ct_a = encrypt(pk_pasien, berkas_a)
capsule_b, ct_b = encrypt(pk_pasien, berkas_b)

cfrag_b = reencrypt(capsule=capsule_b, kfrag=kfrag)
hasil_b = decrypt_reencrypted(receiving_sk=sk_dokter, delegating_pk=pk_pasien,
                              capsule=capsule_b, verified_cfrags=[cfrag_b],
                              ciphertext=ct_b)

print("berkas A != berkas B   :", berkas_a != berkas_b)
print("SHA-256 berkas B asli  :", hashlib.sha256(berkas_b).hexdigest())
print("SHA-256 hasil dekripsi :", hashlib.sha256(hasil_b).hexdigest())
print("U1 identik bita demi bita:", hasil_b == berkas_b)