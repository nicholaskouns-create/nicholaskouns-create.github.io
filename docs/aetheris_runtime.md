# AETHERIS Runtime v0.1

AETHERIS is the compositional execution layer above independent Mathematical City instruments. It does **not** replace or govern those instruments. Each lab remains independently executable and joins a run only through a small typed module contract.

## Core contract

```text
StatePacket
    -> RuntimeModule.execute(...)
    -> StatePacket
    -> ModuleReceipt
    -> ...
    -> ExecutionCertificate
```

A `StatePacket` carries typed payload, metadata, parent digest, and producer. Every packet has a canonical SHA-256 digest. Every module emits checks and measurements. A full pipeline emits an `ExecutionCertificate` whose digest is deterministic for the same inputs and module outputs.

## Existing City instruments

Wrap an existing solver without rewriting it:

```python
from aetheris import AetherisRuntime, FunctionModule, StatePacket

runtime = AetherisRuntime()
runtime.register(FunctionModule(name="waveforge.fdtd", function=waveforge_step))
runtime.register(FunctionModule(name="eidolon.flight", function=eidolon_step))

packet = StatePacket(
    kind="field.flight",
    payload={"field": field_state, "craft": craft_state},
)

result = runtime.execute(packet, ["waveforge.fdtd", "eidolon.flight"])
print(result.certificate.to_record())
```

The callable can return a `ModuleResult`, a `StatePacket`, or a replacement payload mapping.

## Canonical E47 adapter

AETHERIS includes a lazy E47 adapter using the repository's existing `construct_e47_projector()` implementation:

```python
from aetheris import AetherisRuntime, E47ProjectorModule, StatePacket

runtime = AetherisRuntime()
runtime.register(E47ProjectorModule())
result = runtime.execute(
    StatePacket(kind="quantum.state", payload={"state": amplitudes_125}),
    ["e47.projector"],
)
```

The adapter certificates three conditions at runtime: projector rank 47, projector idempotence within tolerance, and invariance of the projected output under a second projection.

## Proposed instrument namespace

The runtime does not reserve implementations, only stable names for adapters:

```text
kartekeya.e47          spectral/kernel services
e47.projector          canonical 125 -> E47 projection
waveforge.fdtd         spatial field evolution
vectorcliff.simd       Clifford/SIMD compute kernel
mps.evolve             tensor-network evolution
eidolon.flight         flight-state evolution/render bridge
citadel.passport       evidence/provenance packaging
city.persistence       optional persistence sink
```

## Persistence

Persistence is deliberately optional. `InMemoryStore` and `JsonlStore` ship in the core. A Supabase adapter can implement the same single-method `ExecutionStore.append(result)` protocol without introducing Supabase as a runtime dependency.

## Evidence boundary

AETHERIS certificates attest to what the executed modules actually checked. A machine receipt is not automatically experimental or physical validation. Modules carry the City's evidence class (`E0`, `E1`, `E2`, `E3`, `E4`, `H0`) so composed runs preserve the provenance of each claim rather than flattening them into one status.

## v0.1 invariants

1. Same packet content produces the same packet digest.
2. Same deterministic pipeline produces the same certificate digest.
3. Every module receipt links input and output digests.
4. Failed checks remain in the certificate and stop execution by default.
5. No external service is required by the core runtime.
6. Existing labs can be wrapped without modification.

## Browser runtime · AETHERIS / KernelOS

The live surface at https://nicholaskouns-create.github.io/aetheris/ (source: `aetheris/`) is a JavaScript port of this contract: the same `aetheris.state/0.1` packets and `aetheris.certificate/0.1` certificates with `runtime_version` 0.1.0, and canonical JSON byte-compatible with `digest_data`. A passport sealed in the browser verifies here; `tests/test_aetheris_web_passport.py` checks one sealed by Chromium and a failed one sealed on a phone.

Its pipeline realizes four of the proposed names above and adds three:

```text
kartekeya.e47          E0  exact 125 -> 47 census, moments, selector, contraction constants
e47.projector          E1  float64 P47: rank, idempotence, |K P47 x| / (432 |x|)
e47.contraction        E1  Gamma* = I - K^2/99144, measured rate against 15/17     (new)
waveforge.fdtd         E2  Yee-lattice slits with PML; discrete div H = 0 (E1) everywhere;
                           screen vs guided-mode Huygens model, judged only where it holds
register.lindblad      E2  three field-driven qubits with T1/T2 noise              (new)
spectrum.pt            E1  PT dimer closed form against RK4                        (new)
citadel.passport       E1  certificate chain: each input packet names its parent
```

Every certified quantity is computed with deterministic elementary functions built from IEEE basic operations, so invariant 2 also holds between JavaScript builds whose own `Math.sin` and `Math.cos` disagree: a passport sealed in Chromium replays bit-identically in Node (`aetheris/core.test.cjs`), and so does one sealed in a phone's browser, whose engine the file does not record.
