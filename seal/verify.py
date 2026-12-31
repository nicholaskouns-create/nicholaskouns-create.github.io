#!/usr/bin/env python3
"""Verify .well-known/pq-seal.json in a clone of any of Nicholas Kouns's repositories.

pip install cryptography   (needs a version with ML-DSA)
Run inside the clone, or: python verify.py PATH
"""
import base64, hashlib, json, pathlib, subprocess, sys
from cryptography.hazmat.primitives.asymmetric.mldsa import MLDSA87PublicKey

PIN = "5accf344e356b08f084667757990c23cd10b85449a3318d72b63f12d2e8b13d4fcf49f320b870fb787b17df28ba1a619"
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
