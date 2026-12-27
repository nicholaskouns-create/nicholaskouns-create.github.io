"""Checks for Mind and Matter and for the degree-four result on The Invariant Truth.
Needs numpy. Run: python check.py"""
from fractions import Fraction as F
import numpy as np

rng = np.random.default_rng(47)
def ok(name, passed, note=""):
    print(("PASS  " if passed else "FAIL  ") + name + (("  " + note) if note else ""))
    assert passed, name

# Three spin-2 systems and their total spin C
m = np.arange(2, -3, -1.0); I = np.eye(5); T = np.eye(125)
z = np.diag(m); p = np.diag(np.sqrt(6 - m[1:] * (m[1:] + 1)), 1)
S = lambda a: np.kron(np.kron(a, I), I) + np.kron(np.kron(I, a), I) + np.kron(np.kron(I, I), a)
Z, U = S(z), S(p); C = (U @ U.T + U.T @ U) / 2 + Z @ Z

def kernel(c):
    w, v = np.linalg.eigh(c); k = (abs(w - 6) < .1) | (abs(w - 30) < .1)
    return v[:, k] @ v[:, k].conj().T
P = kernel(C); K = (C - 6 * T) @ (C - 30 * T); G = T - K @ K / 99144
mean = np.trace(C) / 125; sd = (np.trace(C @ C) / 125 - mean ** 2) ** .5
ok("mean 18, standard deviation 12", abs(mean - 18) < 1e-9 and abs(sd - 12) < 1e-9)
ok("47 states kept of 125", round(np.trace(P)) == 47)
ok("completely random mixture scores 47/125", abs(np.trace(P / 125) - .376) < 1e-12)

# Repetition never lowers the score, and it climbs at least as fast as the page says
drop = gap = 0.0
for rank in (1, 2, 10, 125):
    for _ in range(25):
        a = rng.normal(size=(125, rank)) + 1j * rng.normal(size=(125, rank))
        r = a @ a.conj().T; r /= np.trace(r).real; s0 = s = np.trace(P @ r).real
        for n in range(1, 25):
            r = G @ r @ G; r /= np.trace(r).real; t = np.trace(P @ r).real
            drop = min(drop, t - s); s = t
            gap = min(gap, t - s0 / (s0 + (1 - s0) * (15 / 17) ** (2 * n)))
ok("repetition never lowers the score", drop > -1e-12)
ok("the score is at least s/(s+(1-s)(15/17)^2n)", gap > -1e-12)

# Carrying the structure across
V = np.linalg.qr(rng.normal(size=(125, 125)) + 1j * rng.normal(size=(125, 125)))[0]
ok("a length-preserving map carries the kernel to the kernel", np.linalg.norm(kernel(V @ C @ V.conj().T) - V @ P @ V.conj().T) < 1e-9)
r = np.diag(np.arange(1.0, 126)); r /= np.trace(r)
ok("and keeps every score", abs(np.trace(P @ r) - np.trace(V @ P @ V.conj().T @ V @ r @ V.conj().T)) < 1e-10)

# Four chosen steps: smallest worst-case error of p(K^2), degree 4, p(0) = 1
L = [11664, 12544, 19600, 32400, 186624]
ok("five nonzero values of K^2", sorted({((c - 6) * (c - 30)) ** 2 for c in (0, 2, 12, 20, 42)}) == L)
l0 = []
for i, a in enumerate(L):
    q = F(1)
    for j, b in enumerate(L):
        if i != j: q *= F(-b, a - b)
    l0.append(q)
best = 1 / sum(map(abs, l0)); ok("four chosen steps leave exactly 12716/1667465", best == F(12716, 1667465), f"= {float(best):.6f}")
vals = [float(best) * (1 if q > 0 else -1) for q in l0]
co = np.polyfit(np.array(L) / 1e5, vals, 4); roots = np.sort(np.roots(co)); assert abs(np.polyval(co, 0) - 1) < 1e-9 and abs(roots.imag).max() < 1e-9
R = T
for x in roots.real * 1e5: R = R @ (T - K @ K / x)
ok("done as four real steps in all 125 dimensions", abs(np.linalg.norm(R - P, 2) - float(best)) < 1e-9, "divide K^2 by " + ", ".join(f"{x:.2f}" for x in roots.real * 1e5))
R = T
for x in L: R = R @ (T - K @ K / x)
ok("five steps, one per value, leave nothing", np.linalg.norm(R - P) < 1e-8)
print("\nAll checks pass.")
