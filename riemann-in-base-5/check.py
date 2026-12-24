"""Every number on the page "The Riemann Hypothesis in Base 5", recomputed.
Python 3 with numpy.  Run: python3 check.py   (add --full for the exhaustive graph search, a minute or two)"""
import sys, itertools, math
from fractions import Fraction as Q
import numpy as np
n_ok = 0
def ok(name, c, note=''):
    global n_ok
    assert c, name
    n_ok += 1; print('ok ', name, note)
def digits(n, b):
    d = []
    while n: d.append(n % b); n //= b
    return d[::-1] or [0]
ok('47 = 142 and 125 = 1000 in base 5', (digits(47, 5), digits(125, 5)) == ([1, 4, 2], [1, 0, 0, 0]))
ok('47 = 2,7 and 125 = 6,5 in base 20; 125 = 2,5 in base 60', (digits(47, 20), digits(125, 20), digits(125, 60)) == ([2, 7], [6, 5], [2, 5]))
ok('1,814,400 = 8,24,0,0 in base 60 and 11,6,16,0,0 in base 20', (digits(1814400, 60), digits(1814400, 20)) == ([8, 24, 0, 0], [11, 6, 16, 0, 0]))
frac = lambda x, b, k: [int(x * b**i) % b for i in range(1, k + 1)]
s = Q(47, 125)
ok('47/125 = 0;22,33,36 in base 60, 0.7,10,8 in base 20, 0.142 in base 5',
   frac(s, 60, 3) == [22, 33, 36] and frac(s, 20, 3) == [7, 10, 8] and frac(s, 5, 3) == [1, 4, 2] and s * 60**3 % 1 == 0)
ok('47/125 never ends in base 12', all(s * 12**k % 1 for k in range(1, 60)))

# I. Curves over the five-element field
F = range(5)
curves = [(a, b) for a in F for b in F if (4*a**3 + 27*b**2) % 5]
N = {ab: 1 + sum((y*y - (x**3 + ab[0]*x + ab[1])) % 5 == 0 for x in F for y in F) for ab in curves}
ok('20 smooth curves', len(curves) == 20)
ok('each has t^2 <= 20, so both zeros of its zeta function lie on |T| = 1/sqrt 5', all((6 - n)**2 <= 20 for n in N.values()),
   'traces ' + str(sorted({6 - n for n in N.values()})))
ok('y^2 = x^3 + 1 has exactly 6 points', N[(0, 1)] == 6)
def m25(u, v): return ((u[0]*v[0] + 2*u[1]*v[1]) % 5, (u[0]*v[1] + u[1]*v[0]) % 5)   # F25 = F5[i], i^2 = 2
def a25(*w): return (sum(x[0] for x in w) % 5, sum(x[1] for x in w) % 5)
F25 = [(p, q) for p in F for q in F]
ok('over the field with 25 elements every count is 26 - (t^2 - 10), as the zeta function says',
   all(1 + sum(m25(y, y) == a25(m25(m25(x, x), x), m25((a, 0), x), (b, 0)) for x in F25 for y in F25) == 36 - (6 - n)**2
       for (a, b), n in N.items()))

# II. The 125 states as graphs
X = np.array(list(itertools.product(F, repeat=3)))
def spectrum(gens):
    A = np.zeros((125, 125))
    for i, x in enumerate(X):
        for g in gens:
            for sg in (1, -1): A[i, int(np.dot((x + sg*np.array(g)) % 5, [25, 5, 1]))] += 1
    return np.sort(np.linalg.eigvalsh(A))
phi = (1 + 5**.5) / 2
ev = spectrum([(0, 0, 1), (0, 1, 0), (1, 0, 0)]); w = max(abs(ev[0]), abs(ev[-2]))
ok('the cube: worst eigenvalue 3 phi = 4.854, above 2 sqrt 5 = 4.472', abs(w - 3*phi) < 1e-9 and w > 2*5**.5)
ev = spectrum([(0, 0, 1), (0, 1, 0), (0, 1, 1), (1, 0, 1), (2, 1, 0)]); w = max(abs(ev[0]), abs(ev[-2]))
ok('ten neighbours: every eigenvalue but 10 lies within 2 sqrt 9 = 6', abs(ev[-1] - 10) < 1e-9 and abs(ev[-2] - 10) > 1 and w <= 6,
   f'worst {w:.4f} = (5 + 3 sqrt 5)/2')
if '--full' in sys.argv:
    reps, seen = [], set()
    for v in itertools.product(F, repeat=3):
        if any(v) and v not in seen: seen |= {v, tuple((-x) % 5 for x in v)}; reps.append(v)
    C = 2*np.cos(2*np.pi*(X @ np.array(reps).T)/5)
    for m in (3, 4):
        it, best = itertools.combinations(range(62), m), 1e9
        while True:
            ch = list(itertools.islice(it, 100000))
            if not ch: break
            best = min(best, np.abs(C[:, np.array(ch)].sum(2)[1:]).max(0).min())
        ok(f'no step choice with {2*m} neighbours is Ramanujan', best > 2*math.sqrt(2*m - 1) + 1e-9, f'best {best:.4f}')

# III. The Riemann hypothesis itself, in whole numbers
lcm_upto = lambda m: math.lcm(*range(1, m + 1)) if m else 1
delta = lambda x: math.prod(lcm_upto(m) for m in range(x))
ok('delta(1..7) = 1, 1, 2, 12, 144, 8640, 518400', [delta(x) for x in range(1, 8)] == [1, 1, 2, 12, 144, 8640, 518400])
H = lambda m: sum(Q(1, k) for k in range(1, m + 1))
ok('the test passes exactly for n = 1 to 5', all((H(delta(n)) - Q(n*n, 2))**2 < 36*n**3 for n in range(1, 6)))
g = 0.5772156649015329
r = lambda n: (sum(math.log(lcm_upto(m)) for m in range(n)) + g - n*n/2)**2 / (36*n**3)
ok('and, in floating point, for n = 6 to 300', all(r(n) < 1 for n in range(6, 301)), f'largest ratio {max(r(n) for n in range(6, 301)):.4f}')
print(n_ok, 'checks passed')
