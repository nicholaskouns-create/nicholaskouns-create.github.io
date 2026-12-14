"""The browser runtime (aetheris/) emits AETHERIS certificates this Python runtime can verify.

The fixture was sealed by AETHERIS / KernelOS running in Chromium. Python recomputes its
digests with src/aetheris/model.py digest_data: no JavaScript is involved here.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from aetheris import CERTIFICATE_SCHEMA, RUNTIME_VERSION, STATE_SCHEMA, digest_data  # noqa: E402

FIXTURE = ROOT / "aetheris" / "fixtures" / "passport-chromium-step2400.json"
PACKET_KEYS = ("schema", "kind", "payload", "metadata", "parent_digest", "producer")


def _load() -> dict:
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def test_browser_certificate_digest_reproduces_in_python():
    cert = _load()["certificate"]
    unsigned = {k: v for k, v in cert.items() if k != "certificate_digest"}
    assert digest_data(unsigned) == cert["certificate_digest"]


def test_browser_input_packet_digest_reproduces_in_python():
    doc = _load()
    packet = doc["input_packet"]
    assert packet["schema"] == STATE_SCHEMA
    assert digest_data({k: packet[k] for k in PACKET_KEYS}) == doc["certificate"]["input_digest"]
    assert packet["digest"] == doc["certificate"]["input_digest"]


def test_browser_certificate_follows_the_runtime_contract():
    cert = _load()["certificate"]
    assert cert["schema"] == CERTIFICATE_SCHEMA
    assert cert["runtime_version"] == RUNTIME_VERSION
    assert cert["status"] == "PASS"
    assert [(r["module"], r["evidence_class"], r["status"]) for r in cert["receipts"]] == [
        ("kartekeya.e47", "E0", "PASS"),
        ("e47.projector", "E1", "PASS"),
        ("e47.contraction", "E1", "PASS"),
        ("waveforge.fdtd", "E2", "PASS"),
        ("register.lindblad", "E2", "PASS"),
        ("spectrum.pt", "E1", "PASS"),
        ("citadel.passport", "E1", "PASS"),
    ]
    # each receipt consumes the previous receipt's output packet
    receipts = cert["receipts"]
    assert receipts[0]["input_digest"] == cert["input_digest"]
    for prev, nxt in zip(receipts, receipts[1:]):
        assert nxt["input_digest"] == prev["output_digest"]
    assert receipts[-1]["output_digest"] == cert["output_digest"]


def test_browser_kernel_receipt_carries_the_canonical_invariants():
    e47 = _load()["certificate"]["receipts"][0]
    checks = {c["name"]: c for c in e47["checks"]}
    assert checks["carrier_dimension"]["observed"] == 125
    assert checks["kernel_dimension"]["observed"] == 47
    assert checks["sector_dimensions"]["observed"] == [1, 9, 25, 28, 27, 22, 13]
    assert checks["k2_gap_and_max"]["observed"] == [11664, 186624]
    assert checks["optimal_contraction"]["observed"] == ["1/99144", "15/17"]
    assert e47["measurements"]["coherence_fraction"] == "47/125"


def test_passport_chain_links_parent_certificates():
    doc = _load()
    chain = doc["chain"]
    assert chain[-1]["certificate_digest"] == doc["certificate"]["certificate_digest"]
    assert doc["input_packet"]["parent_digest"] == chain[-2]["certificate_digest"]


PHONE = ROOT / "aetheris" / "fixtures" / "passport-phone-step4800-v0.2.0.json"


def test_a_failed_phone_passport_still_verifies_in_python():
    """Sealed in a phone browser under v0.2.0 with status FAIL: integrity does not depend on the verdict."""
    doc = json.loads(PHONE.read_text(encoding="utf-8"))
    cert, packet = doc["certificate"], doc["input_packet"]
    assert cert["status"] == "FAIL"
    assert digest_data({k: v for k, v in cert.items() if k != "certificate_digest"}) == cert["certificate_digest"]
    assert digest_data({k: packet[k] for k in PACKET_KEYS}) == cert["input_digest"]
    receipts = cert["receipts"]
    assert receipts[0]["input_digest"] == cert["input_digest"]
    assert all(a["output_digest"] == b["input_digest"] for a, b in zip(receipts, receipts[1:]))
    assert receipts[-1]["output_digest"] == cert["output_digest"]
    assert packet["parent_digest"] == doc["chain"][-2]["certificate_digest"]
