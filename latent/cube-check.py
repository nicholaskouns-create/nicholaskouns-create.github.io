"""Every number on "The Living Cube", recomputed.  Python 3 with numpy.  Run: python3 cube-check.py"""
import itertools, math
from fractions import Fraction as Q
import numpy as np
n = 0
def ok(s, c):
    global n
    assert c, s
    n += 1; print('ok ', s)
m = [2, 1, 0, -1, -2]
J = np.zeros((5, 5))
for i in range(1, 5): J[i-1, i] = math.sqrt(6 - m[i]*(m[i]+1))
I5 = np.eye(5); k3 = lambda a, b, c: np.kron(np.kron(a, b), c)
Jp = k3(J, I5, I5) + k3(I5, J, I5) + k3(I5, I5, J); Jz = np.diag([sum(m[t] for t in s) for s in itertools.product(range(5), repeat=3)])
C = Jp.T @ Jp + Jz @ Jz + Jz
ev = np.linalg.eigvalsh(C); lv = sorted(set(np.round(ev).astype(int)))
ok('levels 0, 2, 6, 12, 20, 30, 42 with 1, 9, 25, 28, 27, 22, 13 states', lv == [0, 2, 6, 12, 20, 30, 42] and [int((np.round(ev) == l).sum()) for l in lv] == [1, 9, 25, 28, 27, 22, 13])
I = np.eye(125); K = (C - 6*I) @ (C - 30*I); G = I - K @ K / 99144
f = {l: 1 - Q(((l-6)*(l-30))**2, 99144) for l in lv}
ok('contraction: 1 on levels 6 and 30, at most 15/17 elsewhere', f[6] == f[30] == 1 and max(abs(v) for l, v in f.items() if l not in (6, 30)) == abs(Q(99144 - 186624, 99144)) == Q(15, 17))
w, V = np.linalg.eigh(C); P = V[:, np.isin(np.round(w), [6, 30])] @ V[:, np.isin(np.round(w), [6, 30])].T
ok('the 47: P is a projector of rank 47 and G leaves it fixed', round(np.trace(P)) == 47 and np.allclose(G @ P, P))
rng = np.random.default_rng(47); x = rng.standard_normal(125)
y = np.linalg.matrix_power(G, 200) @ x
ok('200 steps send any state to its part inside the 47', np.allclose(y, P @ x))
def expm(A):
    R, T = np.eye(len(A)), np.eye(len(A))
    for k in range(1, 40): T = T @ A / k; R = R + T
    return R
r1 = expm(-(2*math.pi/7) * (J - J.T) / 2); R = k3(r1, r1, r1)
ok('turning the three systems together never changes the share inside the 47', np.allclose(R @ P, P @ R) and np.allclose(R.T @ R, I))
ok('|0,0,0> is exactly 3/7 inside the 47', abs(P[62, 62] - 3/7) < 1e-12)
ok('|+2,+2,+2> is not inside at all', abs(P[0, 0]) < 1e-12)
# whole-number form and primes
S = list(itertools.product(range(5), repeat=3)); at = {s: i for i, s in enumerate(S)}
Ci = [[0]*125 for _ in S]
for s in S:
    c = at[s]; h = 6 - sum(s); Ci[c][c] += h*(h+1)
    for a in range(3):
        if s[a]:
            t = list(s); t[a] -= 1
            for b in range(3):
                if t[b] < 4: u = list(t); u[b] += 1; Ci[at[tuple(u)]][c] += s[a]*(4 - t[b])
Ki = [[sum((Ci[i][k]-6*(i == k))*(Ci[k][j]-30*(k == j)) for k in range(125)) for j in range(125)] for i in range(125)]
def ker(p):
    M = [[v % p for v in r] for r in Ki]; r = 0
    for c in range(125):
        z = next((i for i in range(r, 125) if M[i][c]), None)
        if z is None: continue
        M[r], M[z] = M[z], M[r]; iv = pow(M[r][c], p-2, p); M[r] = [v*iv % p for v in M[r]]
        for i in range(125):
            if i != r and M[i][c]: q = M[i][c]; M[i] = [(a - q*b) % p for a, b in zip(M[i], M[r])]
        r += 1
    return 125 - r
ok('kernel modulo 2, 3, 5, 7 is 125, 89, 58, 62; from 11 to 47 it is 47',
   [ker(p) for p in (2, 3, 5, 7)] == [125, 89, 58, 62] and all(ker(p) == 47 for p in (11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47)))
ok('1,814,400 = 2^7 3^4 5^2 7', 2**7 * 3**4 * 5**2 * 7 == 1814400)
A = np.array([[2, 1], [1, 1]]); ok('plait traces 3, 7, 18, 47', [int(np.trace(np.linalg.matrix_power(A, k))) for k in range(1, 5)] == [3, 7, 18, 47])
# The theorem behind the page
from fractions import Fraction as Fr
lv = [0, 2, 6, 12, 20, 30, 42]
ok('P = C(C-2)(C-12)(C-20)(C-31)(C-42)/1814400 equals the Lagrange projector on every level',
   all(sum(math.prod(Fr(l - m, r - m) for m in lv if m != r) for r in (6, 30)) == Fr(l*(l-2)*(l-12)*(l-20)*(l-31)*(l-42), 1814400) for l in lv))
kk = [((l-6)*(l-30))**2 for l in lv if l not in (6, 30)]
ok('a = 11664, b = 186624, 2/(a+b) = 1/99144, q = 15/17', (min(kk), max(kk)) == (11664, 186624) and (min(kk) + max(kk)) == 2*99144)
ok('Gamma on the other levels: 103/153, 10825/12393, 15/17, 9943/12393, -15/17',
   [1 - Fr(x, 99144) for x in kk] == [Fr(103, 153), Fr(10825, 12393), Fr(15, 17), Fr(9943, 12393), Fr(-15, 17)])
ok('order of a tensor product can be below the lcm: (-I) x (-I) = I', np.allclose(np.kron(-np.eye(2), -np.eye(2)), np.eye(4)))
print(n, 'checks passed')
