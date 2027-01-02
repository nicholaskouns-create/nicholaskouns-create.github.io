#!/usr/bin/env python3
"""Fiber 5 of the Corpus Callosum: relational time, checked numerically.

  python3 relational-time.py            the 125 states (numpy, scipy)
  python3 relational-time.py --circuit  also a twelve-qubit circuit, simulated with shots (qiskit)

Part 1  The step count read back from the operator alone, forward and backward.
Part 2  One unchanging state of clock x ledger x 125 states that carries a hand and a fade.
Part 3  The same idea as a quantum circuit, with the order recovered from counts.
Nicholas Shane Kouns, AIMS Research Institute. Written with Claude.
"""
import json, sys
import numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import expm_multiply

RHO = 15 / 17
tau = lambda d: float(np.log(d) / np.log(RHO))
out = {}

# ── the carrier, from five starting states ────────────────────────────────────
m = np.arange(2, -3, -1); I5 = np.eye(5)
Jz = np.diag(m.astype(float)); Jp = np.diag([np.sqrt(6 - a * (a + 1)) for a in m[1:]], 1)
three = lambda a: np.kron(np.kron(a, I5), I5) + np.kron(np.kron(I5, a), I5) + np.kron(np.kron(I5, I5), a)
C = three(Jz) @ three(Jz) + (three(Jp) @ three(Jp.T) + three(Jp.T) @ three(Jp)) / 2
w, V = np.linalg.eigh(C); w = np.round(w).astype(int); I = np.eye(125)
proj = lambda *c: V[:, np.isin(w, c)] @ V[:, np.isin(w, c)].T
K = (C - 6 * I) @ (C - 30 * I); G = I - K @ K / 99144; P47 = proj(6, 30); SLOW = proj(12)

# ── part 1 ────────────────────────────────────────────────────────────────────
power = lambda n: np.linalg.matrix_power(G if n >= 0 else np.linalg.inv(G), abs(n))
steps = [0, 1, 2, 7, 11, 40]
out["forward_from_distance_to_P47"] = {n: tau(np.linalg.norm(power(n) - P47, 2)) for n in steps}
out["slow_sector_both_ways"] = {n: tau(np.linalg.norm(power(n) @ SLOW, 2)) for n in [-12, -5, -1, 0, 1, 5, 12]}
out["backward_from_distance_to_P47"] = {n: tau(np.linalg.norm(power(n) - P47, 2)) for n in [-1, -2, -5]}
assert all(abs(v - n) < 1e-9 for k in ("forward_from_distance_to_P47", "slow_sector_both_ways") for n, v in out[k].items())
assert all(abs(v / n - np.log(103 / 153) / np.log(RHO)) < 1e-9 for n, v in out["backward_from_distance_to_P47"].items())

# ── part 2 ────────────────────────────────────────────────────────────────────
# One step: turn each sector by its energy C/6, scale it by Γ, and file what Γ removes under the step's number.
T = 12; F = T + 1; d = F * 125
U = V @ np.diag(np.exp(-2j * np.pi * w / 6 / 48)) @ V.T
lam = 1 - ((w - 6) * (w - 30)) ** 2 / 99144
GAMMA = V @ np.diag(lam) @ V.T; REST = V @ np.diag(np.sqrt(np.clip(1 - lam ** 2, 0, 1))) @ V.T
def step(s):
    e = lambda a, b: sp.csr_matrix(([1.0], ([a], [b])), shape=(F, F))
    return (sp.kron(e(0, 0), U @ GAMMA) + sp.kron(e(s, 0), U @ REST) + sp.kron(e(0, s), U @ REST) - sp.kron(e(s, s), U @ GAMMA)
            + sp.kron(sp.identity(F) - e(0, 0) - e(s, s), U)).tocsr()
us = [None] + [step(s) for s in range(1, F)]
out["step_unitarity_error"] = float(max(abs(u.conj().T @ u - sp.identity(d)).max() for u in us[1:]))
rng = np.random.default_rng(47); psi = rng.normal(size=125) + 1j * rng.normal(size=125); psi /= np.linalg.norm(psi)
h = [np.kron(np.eye(F)[0], psi)]
for s in range(1, F): h.append(us[s] @ h[-1])
state = np.concatenate(h) / np.sqrt(F)
# H = 1/2 sum (|s><s| + |s-1><s-1| - |s><s-1| U_s - h.c.), built whole. Nothing outside it drives anything.
unit = lambda a, b: sp.csr_matrix(([1.0], ([a], [b])), shape=(F, F)); one = sp.identity(d, format="csr")
H = sum(sp.kron(unit(s, s) + unit(s - 1, s - 1), one) - sp.kron(unit(s, s - 1), us[s]) - sp.kron(unit(s - 1, s), us[s].conj().T) for s in range(1, F)).tocsr() / 2
out["H_on_state"] = float(np.linalg.norm(H @ state))
out["state_moved_after_evolving_by_5"] = float(np.linalg.norm(expm_multiply(-5j * H, state) - state))
def read(whole, t):
    k = whole.reshape(F, F, 125)[t, 0] * np.sqrt(F); a, b = proj(6) @ psi, proj(30) @ psi
    turn = np.angle(np.vdot(b, k) * np.conj(np.vdot(a, k)))
    return round(float(np.degrees(-turn) % 360), 6) % 360, tau(np.linalg.norm(SLOW @ k) / np.linalg.norm(SLOW @ psi))
out["reading_hand_fade"] = [[t, *read(state, t)] for t in range(F)]
assert all(abs(a - 30 * t % 360) < 1e-5 and abs(f - t) < 1e-9 for t, a, f in out["reading_hand_fade"])
cut = np.kron(np.ones(F) / np.sqrt(F), h[0])
out["link_cut"] = {"readings": sorted({tuple(round(x, 6) + 0.0 for x in read(cut, t)) for t in range(F)}), "H_on_state": float(np.linalg.norm(H @ cut))}
assert out["H_on_state"] < 1e-12 and out["state_moved_after_evolving_by_5"] < 1e-10 and len(out["link_cut"]["readings"]) == 1

# ── part 3 ────────────────────────────────────────────────────────────────────
def circuit(shots=200_000, seed=47):
    """Clock 0-2 (eight readings), hand 3 (C = 6 or 30), slow state 4, ledger 5-11 (one flag for each step)."""
    from qiskit import QuantumCircuit, transpile
    from qiskit.circuit.library import RYGate
    from qiskit.quantum_info import Statevector
    def build(basis):
        q = QuantumCircuit(12); q.h([0, 1, 2, 3]); q.x(4)
        for b in range(3): q.cp(-2 * np.pi * 4 * 2 ** b / 48, b, 3)                          # the hand, from the 47
        for s in range(1, 8):                                                                 # the fade, from the 78
            for t in range(s, 8): q.append(RYGate(2 * np.arccos(RHO)).control(4, ctrl_state=8 | t), [0, 1, 2, 4, 4 + s])
            q.cx(4 + s, 4)
        if basis == "y": q.sdg(3)
        if basis in "xy": q.h(3)
        return q
    def table(basis):
        sv = Statevector(build(basis)); sv.seed(seed); c = np.zeros((8, 2, 2))
        for bits, n in sv.sample_counts(shots).items(): v = int(bits, 2); c[v & 7, v >> 3 & 1, v >> 4 & 1] += n
        return c
    X, Y, Z = table("x"), table("y"), table("z")
    mean = lambda c: (c[:, 0].sum(1) - c[:, 1].sum(1)) / c.sum((1, 2))
    hand = np.degrees(np.arctan2(-mean(Y), mean(X))) % 360
    both = X + Y + Z; held = both[:, :, 1].sum(1) / both.sum((1, 2)); fade = np.array([tau(np.sqrt(p)) for p in held])
    labels = np.random.default_rng(seed).permutation(8); recovered = labels[np.argsort(-held[labels])]
    base = transpile(build("z"), basis_gates=["u", "cx"], optimization_level=1)
    r = {"qubits": 12, "gates": dict(base.count_ops()), "shots_per_basis": shots, "hand_degrees": hand.round(2).tolist(), "fade_reads": fade.round(3).tolist(),
         "readings_shuffled": labels.tolist(), "order_recovered_from_fade": recovered.tolist()}
    assert recovered.tolist() == list(range(8)) and np.abs((hand - 30 * np.arange(8) + 180) % 360 - 180).max() < 2 and np.abs(fade - np.arange(8)).max() < 0.1
    return r
if "--circuit" in sys.argv: out["circuit"] = circuit()
print(json.dumps(out, indent=1))
