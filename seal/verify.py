#!/usr/bin/env python3
"""Verify .well-known/pq-seal.json in a clone of any of Nicholas Kouns's repositories.

pip install cryptography   (needs a version with ML-DSA)
Run inside the clone, or: python verify.py PATH
"""
import base64, hashlib, json, pathlib, subprocess, sys
from cryptography.hazmat.primitives.asymmetric.mldsa import MLDSA87PublicKey

PIN = "e64f62a3f36693c4675a096039d09b6a4fa8d7e278409c1c4355b081fa48f1d6fbefe58d0f3d06899719325519a44ba0"
root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
seal = json.loads((root / ".well-known/pq-seal.json").read_text(encoding="utf-8"))
key = base64.b64decode(seal.pop("publicKey")); sig = base64.b64decode(seal.pop("signature")); seal.pop("keyFingerprint")
if hashlib.sha384(key).hexdigest() != PIN:
    sys.exit("FAIL: signed by a different key")
message = json.dumps(seal, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()
MLDSA87PublicKey.from_public_bytes(key).verify(sig, message, b"KOUNS-PQ-SEAL-1")  # raises if invalid
print("Signature valid:", seal["repository"], "sealed", seal["sealedAt"])
def digest(name):
    r = subprocess.run(["git", "-C", str(root), "cat-file", "blob", "HEAD:" + name], capture_output=True)
    return hashlib.sha384(r.stdout).hexdigest() if r.returncode == 0 else None
changed = [f for f, h in seal["files"].items() if digest(f) != h]
print(len(seal["files"]) - len(changed), "of", len(seal["files"]), "files match the seal")
for f in changed: print("  changed since:", f)
