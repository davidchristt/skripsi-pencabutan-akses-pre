import os
from umbral import (SecretKey, Signer, encrypt, generate_kfrags,
                    reencrypt, decrypt_reencrypted)

sk_pasien = SecretKey.random()
pk_pasien = sk_pasien.public_key()
signer_pasien = Signer(SecretKey.random())
sk_medis = SecretKey.random()

# Kunci AES-256 acak, 32 bita (K1)
kunci_aes = os.urandom(32)

# Bungkus kunci AES untuk pasien
capsule, ct_kunci = encrypt(pk_pasien, kunci_aes)

kfrags = generate_kfrags(delegating_sk=sk_pasien, receiving_pk=sk_medis.public_key(),
                         signer=signer_pasien, threshold=1, shares=1)
cfrag = reencrypt(capsule=capsule, kfrag=kfrags[0])

hasil = decrypt_reencrypted(receiving_sk=sk_medis, delegating_pk=pk_pasien,
                            capsule=capsule, verified_cfrags=[cfrag],
                            ciphertext=ct_kunci)
print("Kunci AES kembali utuh :", hasil == kunci_aes)
print("Ukuran capsule         :", len(bytes(capsule)), "bita")
print("Ukuran ciphertext kunci:", len(ct_kunci), "bita")
print("Ukuran kfrag           :", len(bytes(kfrags[0])), "bita")
print("Ukuran cfrag           :", len(bytes(cfrag)), "bita")
