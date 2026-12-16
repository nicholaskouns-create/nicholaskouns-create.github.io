# CHRONOS · Temporal Rubik Cipher

An independent Spectral Folio laboratory using the existing AETHERIS Waveforge solver and the Quantum Clock matched NodeClock simulation. No HOMEBASE data, no secret server, no changes to existing numerical engines.

## Mathematical construction
Five consecutive 5×5 samples of the electric field yield a 125-dimensional temporal fold. The full quantized E_z/H_x/H_y arrays are committed at successive ticks. Normalized 96² double-slit Yee lattice, five FDTD steps per logical tick. Logical clock is a matched rest-worldline node, ω=π/4 and coordinate time tick/20. The spatial and clock units are a declared simulation mapping, not calibrated physical time. Epoch prevents repeated context over 220 ticks.

For slice permutations S, P' = S P S^T has rank 47, and the transported contraction preserves the 15/17 norm rate. Full encoded data are retained; projection is a diagnostic. The sampled fold is not a lossless encoding of the full electromagnetic field, or a topological invariant of arbitrary continuous deformations.

## Sender and receiver
Supply a shared, independently exchanged, cryptographically random 256-bit secret. HKDF-SHA256 uses a per-message salt and the public canonical state digest to derive 32 ordered slice quarter turns (15 moves and their inverses), and an independently domain-separated AES-256-GCM key. UTF-8 is framed by a four-byte big-endian length, zero padded, permuted in 125-byte blocks, then authenticated and encrypted. Random IV is 12 bytes; header is authenticated associated data. The receiver reconstructs the same numerical field at the specified epoch/tick and replays the permutation. A public wave alone supplies no key secrecy. No forward secrecy, identity authentication, anti-replay guarantees or security proof for the geometric permutation are claimed. Exported receipts are public simulation records, not trusted timestamp attestations.

## Reproduction
Node 22: node chronos/test.mjs; node chronos/automate.mjs. The independent scheduled workflow is configured for every six hours at :17 and manual dispatch, with read-only repository permissions and downloadable run artifacts. It uses actual source engines; it does not run all City laboratories or activate phone sensors. Scheduled jobs may be delayed or disabled by GitHub. It does not publish secret or encrypted message material.

Engine version is included in the canonical transcript. An engine update may require the original source revision to replay old packets. The browser uses no network calls for secret material. Keep a copy of the secret separately; loss makes recovery unavailable.
