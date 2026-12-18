from umbral import (SecretKey, Signer, encrypt, decrypt_original,
                    generate_kfrags, reencrypt, decrypt_reencrypted)

# Kunci pasien (pendelegasi) dan tenaga medis (penerima)
sk_pasien = SecretKey.random()
pk_pasien = sk_pasien.public_key()
signer_pasien = Signer(SecretKey.random())

sk_medis = SecretKey.random()
pk_medis = sk_medis.public_key()

# 1. Enkripsi untuk pasien
pesan = b"uji alur PRE"
capsule, ciphertext = encrypt(pk_pasien, pesan)
print("1. Pasien buka sendiri:", decrypt_original(sk_pasien, capsule, ciphertext) == pesan)

# 2. Pasien membuat kfrag 1-dari-1 untuk tenaga medis (K8)
kfrags = generate_kfrags(delegating_sk=sk_pasien, receiving_pk=pk_medis,
                         signer=signer_pasien, threshold=1, shares=1)

# 3. Proxy mentransformasi capsule
cfrag = reencrypt(capsule=capsule, kfrag=kfrags[0])

# 4. Tenaga medis mendekripsi
hasil = decrypt_reencrypted(receiving_sk=sk_medis, delegating_pk=pk_pasien,
                            capsule=capsule, verified_cfrags=[cfrag],
                            ciphertext=ciphertext)
print("4. Tenaga medis buka via cfrag:", hasil == pesan)