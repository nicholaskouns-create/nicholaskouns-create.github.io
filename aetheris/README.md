# AETHERIS · KernelOS

**Live:** https://nicholaskouns-create.github.io/aetheris/ · **In the City gateway:** https://nicholaskouns-create.github.io/website/interface.html?id=aetheris

A live quantum, electromagnetic and spectral-coherence laboratory, and the browser face of the
[AETHERIS runtime contract](../docs/aetheris_runtime.md). One page, no build step, no network
calls after load: every number on it is computed in the visitor's browser.

## What runs

| Module | Evidence | What it computes |
| --- | --- | --- |
| `kartekeya.e47` | E0 | Exact integer census of V₂⊗V₂⊗V₂: sector dimensions 1, 9, 25, 28, 27, 22, 13; μ = 18, σ² = 144; μ − σ = 6 and μ + σ = 30 are both eigenvalues; dim ker K = 25 + 22 = 47; ε* = 1/99144, ρ* = 15/17 |
| `e47.projector` | E1 | The 125 × 125 Casimir and P₄₇ = C(C−2)(C−12)(C−20)(C−31)(C−42)/1814400 in float64: trace, idempotence, ‖KP₄₇x‖ / (432‖x‖) |
| `e47.contraction` | E1 | Γ* = I − K²/99144 iterated from a seeded vector; measured rate against 15/17 |
| `waveforge.fdtd` | E2 | 2D Yee lattice, E_z polarization (TM_z: E_z, H_x, H_y), 96 × 96 interior + 12-cell split-field PML, Courant number 0.45 (CFL 0.636); double, single or triple slit; screen intensity against a Huygens slit model |
| `register.lindblad` | E2 | Three qubits on the screen at y = 0.34, 0.50, 0.66, driven by the local field (g·E_z·σ_x, resonant at ω = 2πf), amplitude damping T₁ and pure dephasing T_φ = (1/T₂ − 1/2T₁)⁻¹, exchange J along the chain; RK4 in the frame rotating at ω |
| `spectrum.pt` | E1 | PT dimer [[iγ, κ], [κ, −iγ]]: λ± = ±√(κ² − γ²), its closed-form norm checked against RK4; and the 64 eigenvalues of the undriven Lindbladian L₀ |
| `citadel.passport` | E1 | Every 1,200 steps, an `aetheris.certificate/0.1` certificate whose input names its parent, so passports form a chain |

The qubits read the field semiclassically: they are driven by it and do not act back on it.
Nothing on the page is experimental or hardware evidence.

## A passport verifies in Python

The page's canonical JSON is byte-compatible with `digest_data` in `src/aetheris/model.py`
(sorted keys, compact separators, CPython float repr), so a downloaded passport checks with the
Python runtime and no JavaScript:

```python
import json, sys
sys.path.insert(0, "src")
from aetheris import digest_data

doc = json.load(open("aetheris-passport.json"))
cert, packet = doc["certificate"], doc["input_packet"]
assert digest_data({k: v for k, v in cert.items() if k != "certificate_digest"}) == cert["certificate_digest"]
assert digest_data({k: packet[k] for k in ("schema", "kind", "payload", "metadata", "parent_digest", "producer")}) == cert["input_digest"]
```

The input packet carries the initial parameters and every logged event (pulses, source moves,
live parameter changes), so a run can be replayed from the passport alone.

## Same inputs, same certificate

JavaScript engines may differ in the last bit of `Math.sin`, `cos`, `exp` and `log`; measured here,
Chromium and Node already disagree on some inputs. Everything that feeds a certificate therefore
uses deterministic versions built only from +, −, ×, ÷ and √, with fdlibm's reduction constants and
polynomials (measured against V8's `Math`: sin, cos and exp within 1 ulp, log 1.6, asin 2.2). A passport sealed in Chromium replays bit-identically in Node: the test
suite rebuilds all three certificates of `fixtures/passport-chromium-step2400.json` from its
event log. Safari and Firefox have not been run yet.

## Tests

```
node --test aetheris/core.test.cjs                  # 19 tests: kernel, field, register, spectrum, passports, replay
python -m pytest tests/test_aetheris_web_passport.py # 5 tests: the Chromium passport under digest_data
```

Both run in CI. Among the physics checks: amplitude damping follows e^(−t/T₁) and dephasing ½e^(−t/T₂)
to 10⁻¹⁰; an excitation hops along the chain as ½sin²(√2·J·t); a resonantly driven qubit settles at
the Bloch-equation value (s/2)/(1+s), s = Ω²T₁T₂; at J = 0 the Lindbladian spectrum is the sum of
three single-qubit spectra; the PML absorbs an initial pulse to under 10⁻³ of its energy; the double
slit correlates with the Huygens model at r > 0.99.

## Files

| File | Role |
| --- | --- |
| `index.html` | Page and Spectral Folio styling |
| `app.js` | Interface: rendering, controls, passports |
| `core.js` | All computation, no DOM; loads in the browser and in Node |
| `core.test.cjs` | Node test suite |
| `fixtures/passport-chromium-step2400.json` | A passport sealed by Chromium: pulse and γ change at step 600, checkpoints at 1,200 and 2,400, seal at 2,400 |

## Lineage

v0.1 was a ChatGPT-hosted prototype (https://aetheris-kernelos.nicholaskouns.chatgpt.site/). This
v0.2 keeps its panels and defaults (Δt = 0.45, f = 0.075, g = 0.40, γ = 0.35, T₁ = 100, T₂ = 80,
a 96 × 96 Yee grid, a double slit, a checkpoint every 1,200 steps) and rebuilds the computation in
this repository beside the Python runtime. Built by Nicholas Shane Kouns with Claude (Anthropic).
