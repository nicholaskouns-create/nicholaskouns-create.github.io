"""Every number on "Two Machines": the Antikythera gear trains and the dodecahedral A5 computer.
Python 3 with numpy.  Run: python3 check.py"""
from fractions import Fraction as Q
from itertools import permutations
import numpy as np
n = 0
def ok(s, c):
    global n
    assert c, s
    n += 1; print('ok ', s)
r = lambda *p: Q(1) if not p else Q(p[0], p[1]) * r(*p[2:])
met = r(64, 38, 53, 96, 15, 53)
ok('Metonic train: 5 turns in 19 years', met == Q(5, 19))
sar = r(64, 38, 53, 96, 27, 223, 188, 53, 30, 54)
ok('Saros train: 940/4237 turns a year = 4 turns in 223 months', sar == Q(940, 4237) == Q(4, 223) * Q(235, 19))
ok('235 months in 19 years', Q(235, 19) == Q('12.368421052631578947368421052631578947368421052631578947368421052631578947'[:10]) or abs(235/19 - 12.368421) < 1e-6)
# A5 as the even permutations of five things
def sign(p): return (-1) ** sum(p[i] > p[j] for i in range(5) for j in range(i + 1, 5))
G = [p for p in permutations(range(5)) if sign(p) == 1]
ok('|A5| = 60 = 1 + 9 + 9 + 16 + 25', len(G) == 60 == 1 + 9 + 9 + 16 + 25)
idx = {g: i for i, g in enumerate(G)}
mul = lambda a, b: tuple(a[b[i]] for i in range(5))
def order(g):
    k, h = 1, g
    while h != tuple(range(5)): h, k = mul(g, h), k + 1
    return k
ok('element orders 1, 2, 3, 5, so every L_g^30 = I', sorted({order(g) for g in G}) == [1, 2, 3, 5])
def L(g):
    M = np.zeros((60, 60))
    for h in G: M[idx[mul(g, h)], idx[h]] = 1
    return M
fix = lambda g: sum(g[i] == i for i in range(5))
chi5 = {5: 5, 1: 1, 2: -1, 0: 0}          # degree-5 character by number of fixed points
P1 = sum(L(g) for g in G) / 60
P5 = sum(chi5[fix(g)] * L(g) for g in G) * 5 / 60
P = P1 + P5
ok('P26 = P1 + P5 is a projector of rank 26', np.allclose(P @ P, P) and np.allclose(P, P.T) and round(np.trace(P)) == 26)
T = (np.eye(60) + P) / 2
ok('T^n = P26 + 2^-n (I - P26), so the error is exactly 2^-n',
   np.allclose(np.linalg.matrix_power(T, 40), P + 2.0**-40 * (np.eye(60) - P)) and abs(np.linalg.norm(np.linalg.matrix_power(T, 40) - P, 2) - 2.0**-40) < 1e-15)
Pp = np.zeros((64, 64)); Pp[:60, :60] = P
U = np.block([[Pp, np.eye(64) - Pp], [np.eye(64) - Pp, -Pp]])
ok('U = (P, I-P; I-P, -P) is unitary on 7 qubits (128 states)', np.allclose(U @ U.T, np.eye(128)) and np.allclose(U, U.T))
print(n, 'checks passed')
