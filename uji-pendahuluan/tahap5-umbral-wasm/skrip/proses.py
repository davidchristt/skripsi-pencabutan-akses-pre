# Langkah 5.0, skrip 2 dari 3: memproses bahan WebAssembly dengan pyUmbral 0.3.0 (peran proxy).
# Pemakaian: python skrip\proses.py <folder-versi>   contoh: python skrip\proses.py v0.7.0
# Titik periksa T1-T4 dan Kendali B. Berhenti pada titik pertama yang gagal.
import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from importlib.metadata import version as versi_pustaka

if len(sys.argv) != 2 or not os.path.isfile(os.path.join(sys.argv[1], "bahan.json")):
    print("Pemakaian: python skrip/proses.py <folder-versi berisi bahan.json>")
    sys.exit(2)

folder = os.path.abspath(sys.argv[1])
log_berkas = os.path.join(folder, "log.txt")


def log(s):
    print(s)
    with open(log_berkas, "a", encoding="utf-8") as f:
        f.write(s + "\n")


def sha(b):
    return hashlib.sha256(b).hexdigest()


with open(__file__, "rb") as f:
    sha_skrip = sha(f.read())

log("=== proses.py ===")
log("waktu        : " + datetime.now(timezone.utc).isoformat())
log("python       : " + sys.version.split()[0])
log("umbral       : " + versi_pustaka("umbral") + ", cryptography " + versi_pustaka("cryptography"))
log("sha256 skrip : " + sha_skrip)

from umbral import (  # noqa: E402
    Capsule,
    KeyFrag,
    PublicKey,
    SecretKey,
    Signer,
    decrypt_reencrypted,
    encrypt,
    generate_kfrags,
    reencrypt,
)

with open(os.path.join(folder, "bahan.json"), encoding="utf-8") as f:
    bahan = json.load(f)
log("bahan dari   : @nucypher/umbral-pre " + bahan["versi_paket"])

# Kendali B dijalankan lebih dulu agar selalu tercatat, termasuk bila T1-T4 gagal.
try:
    sk_a, sk_t, sk_b = SecretKey.random(), SecretKey.random(), SecretKey.random()
    pesan = os.urandom(32)
    cap_b, ct_b = encrypt(sk_a.public_key(), pesan)
    kf_b = generate_kfrags(delegating_sk=sk_a, receiving_pk=sk_b.public_key(),
                           signer=Signer(sk_t), threshold=1, shares=1)
    cf_b = reencrypt(capsule=cap_b, kfrag=kf_b[0])
    hasil_b = decrypt_reencrypted(receiving_sk=sk_b, delegating_pk=sk_a.public_key(),
                                  capsule=cap_b, verified_cfrags=[cf_b], ciphertext=ct_b)
    kendali_b = sha(hasil_b) == sha(pesan)
    log("Kendali B    : " + ("LULUS" if kendali_b else "GAGAL") + " (satu putaran pyUmbral murni)")
except Exception as e:  # noqa: BLE001
    log("Kendali B    : GAGAL, " + type(e).__name__ + ": " + str(e))
    sys.exit(1)

titik = "T1 PublicKey.from_bytes"
try:
    pk_pasien = PublicKey.from_bytes(bytes.fromhex(bahan["pk_pasien"]))
    pk_ttd = PublicKey.from_bytes(bytes.fromhex(bahan["pk_ttd"]))
    pk_dokter = PublicKey.from_bytes(bytes.fromhex(bahan["pk_dokter"]))
    log("T1           : LULUS (ketiga kunci publik diterima)")

    titik = "T2 Capsule.from_bytes"
    capsule = Capsule.from_bytes(bytes.fromhex(bahan["capsule"]))
    log("T2           : LULUS (capsule " + str(len(bytes(capsule))) + " bita diterima)")

    titik = "T3a KeyFrag.from_bytes"
    kfrag = KeyFrag.from_bytes(bytes.fromhex(bahan["kfrag"]))
    titik = "T3b KeyFrag.verify"
    vkfrag = kfrag.verify(verifying_pk=pk_ttd, delegating_pk=pk_pasien, receiving_pk=pk_dokter)
    log("T3           : LULUS (kfrag diterima dan lolos verifikasi)")

    titik = "T4 reencrypt"
    vcfrag = reencrypt(capsule=capsule, kfrag=vkfrag)
    cfrag_bita = bytes(vcfrag)
    with open(os.path.join(folder, "cfrag.json"), "w", encoding="utf-8") as f:
        json.dump({"cfrag": cfrag_bita.hex()}, f, indent=2)
    log("T4           : LULUS (cfrag " + str(len(cfrag_bita)) + " bita ditulis ke cfrag.json). Lanjut: buka.cjs")
except Exception as e:  # noqa: BLE001
    log("GALAT pada titik \"" + titik + "\": " + type(e).__name__ + ": " + str(e))
    sys.exit(1)
