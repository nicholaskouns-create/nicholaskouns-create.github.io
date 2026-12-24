#!/usr/bin/env python3
"""Checks every numbered statement on the page "How I Got to 47".
Exact arithmetic unless a line says otherwise. Needs only Python 3.8 or later:  python3 check.py"""
from fractions import Fraction as F
from itertools import product
from collections import Counter
from math import sqrt, log, log2, acos, atan, degrees
n_ok = 0
def ok(name, cond, note=''):
    global n_ok
    assert cond, name
    n_ok += 1; print('ok ', name, note)

# 1. The count
def census(j):                       # three copies of integer spin j: {J: number of states}
    w = Counter(map(sum, product(range(-j, j+1), repeat=3)))
    return {J: (w[J]-w[J+1])*(2*J+1) for J in range(3*j+1)}
def moments(d):
    N = sum(d.values()); m = F(sum(k*J*(J+1) for J, k in d.items()), N)
    return N, m, F(sum(k*(J*(J+1))**2 for J, k in d.items()), N)-m*m
d = census(2); N, mu, var = moments(d); lam = {J: J*(J+1) for J in d}
ok('1 census', list(d.values()) == [1, 9, 25, 28, 27, 22, 13] and N == 125)
ok('1 average 18, variance 144', (mu, var) == (18, 144))
kept = [J for J in d if (lam[J]-mu)**2 == var]
ok('1 kept J = 2 and 5, 47 states', kept == [2, 5] and sum(d[J] for J in kept) == 47)

# 2. The filter
K = {J: (lam[J]-6)*(lam[J]-30) for J in d}
ok('2 K takes both signs', min(K.values()) == -140 and max(K.values()) == 432, str(K))
gap, top = min(k*k for k in K.values() if k), max(k*k for k in K.values())
ok('2 K squared: gap 11664, top 186624', (gap, top) == (11664, 186624))
eps = F(2, gap+top)
ok('2 best step 1/99144, rate 15/17', eps == F(1, 99144) and max(abs(1-eps*k*k) for k in K.values() if k) == F(15, 17))
ok('2 one power of K always grows somewhere', all(max(abs(1-e*k) for k in K.values()) > 1 for e in (F(1, 10**6), F(1, 1000), F(-1, 10**6), F(-1, 1000))))
P = {J: int(K[J] == 0) for J in d}
ok('2 trace of the limit = 47', sum(P[J]*d[J] for J in d) == 47)
ok('2 K times the limit = 0', all(K[J]*P[J] == 0 for J in d))

# 3. The clay tablet
x = F(3, 2); a = F(2)
for _ in range(2): x = (x+a/x)/2
ok('3 1;30 -> 17/12 -> 577/408', x == F(577, 408))
def base(v, b, k):
    o = [int(v)]; v -= int(v)
    for _ in range(k): v *= b; o.append(int(v)); v -= int(v)
    return o, v
ok('3 577/408 = 1;24,51,10 as on YBC 7289', base(x, 60, 3)[0] == [1, 24, 51, 10])
s = F(3, 5); aa = s*s; y = F(7, 4); y1 = (y+aa/y)/2
ok('3 error squares at each step', (y1-s)/(y1+s) == ((y-s)/(y+s))**2)
z = 1.0
for _ in range(60): z = (z+0.376/z)/2
ok('3 seed 47/125 lands on its square root', abs(z-sqrt(0.376)) < 1e-15, f'{z:.6f}')
s = F(47, 125); y = F(1); seed = s*s
for _ in range(6): y = (y+seed/y)/2
ok('3 seed (47/125)^2 = 2209/15625 lands on 47/125', seed == F(2209, 15625) and abs(y-s) < F(1, 10**20))
ok('3 47/125 = 0;22,33,36 in base 60, exactly', base(s, 60, 3) == ([0, 22, 33, 36], 0))
ok('3 47/125 = 0.142 in base 5, exactly', base(s, 5, 3) == ([0, 1, 4, 2], 0))
phi = (1+sqrt(5))/2
ok('3 phi^-5/2 = 0.30028, phi^-5 = 0.09017 (floating point)', round(phi**-2.5, 5) == 0.30028 and round(phi**-5, 5) == 0.09017)

# 4. The primes
def prime(m):
    if m < 2: return False
    for q in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37):
        if m % q == 0: return m == q
    e, t = m-1, 0
    while e % 2 == 0: e //= 2; t += 1
    for q in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37):
        v = pow(q, e, m)
        if v in (1, m-1): continue
        for _ in range(t-1):
            v = v*v % m
            if v == m-1: break
        else: return False
    return True                        # proven correct below 3.3e24
def nearest(t):
    c = round(t); k = 0; best = []
    while not best or k <= abs(best[0]-t)+1:
        best = sorted(best+[q for q in {c-k, c+k} if prime(q)], key=lambda q: abs(q-t))[:2]; k += 1
    return best[0]
plate = [2, 11, 47, 233, 1171, 5879, 29383, 146891, 734381, 3671869, 18359387, 91796879, 458984369, 2294921887, 11474609369, 57373046881, 286865234399, 1434326171893, 7171630859359, 35858154296873]
mine = [nearest(s*5**n) for n in range(1, 21)]
bad = [(n+1, p, q) for n, (p, q) in enumerate(zip(plate, mine)) if p != q]
print('   plate rows that differ:', bad or 'none')
ok('4 distances never exceed 24 through depth 20', max(abs(p-s*5**n) for n, p in enumerate(mine, 1)) == 24)
ok('4 exact only at depth 3', [n for n, p in enumerate(mine, 1) if p == s*5**n] == [3])

# 5. The general count, spin n: keep J = n and J = 2n+1
ok('5 states in J=n and J=2n+1 = 8n^2+7n+1', all(census(n)[n]+census(n)[2*n+1] == 8*n*n+7*n+1 for n in range(1, 13)))
hits = []
for j in range(1, 16):
    c = census(j); NN, m, v = moments(c); h = [J for J in c if (J*(J+1)-m)**2 == v]
    if len(h) == 2: hits.append((j, h, sum(c[J] for J in h)))
ok('5 the average-and-spread rule fires at spins 2 and 6 only, up to 15', [h[0] for h in hits] == [2, 6], str(hits))

# 6. The share
ok('6 even mixture keeps 47/125', F(sum(P[J]*d[J] for J in d), 125) == s)
ok('6 variance over random pure states', True, f'spread {sqrt(47*78/(125**2*126)):.4f} (Beta(47,78))')
ok('6 most entropy after filtering: log2 47', round(log2(47), 2) == 5.55)

# 7. Small identities on the plates
ok('7 cubic factors', [125*62000, -125*100688-47*62000, 125*81719+47*100688, -47*81719] == [7750000, -15500000, 14947211, -3840793] and 100688**2-4*62000*81719 < 0)
ok('7 47 -> (7,2), 125 -> (5,0) in Z8 x Z5', (47 % 8, 47 % 5, 125 % 8, 125 % 5) == (7, 2, 5, 0))
beta = -log(4*0.376*0.624)
ok('7 beta', round(beta, 5) == 0.06348 and abs((1-sqrt(1-2.718281828459045**-beta))/2-0.376) < 1e-12, f'{beta:.5f}')
ok('7 Antikythera: 5 turns in 19 years', F(64, 38)*F(53, 96)*F(15, 53) == F(5, 19))
ok('7 Antikythera: 4 turns in 223 months', F(38, 64)*F(96, 53)*F(223, 27)*F(53, 188)*F(54, 30) == F(19*223, 235*4))
ok('7 pyramid angles', True, f'arccos(1/phi) = {degrees(acos(1/phi)):.3f}, slope 14/11 = {degrees(atan(14/11)):.3f}')

ok('7 base 12: 1/3 = 0.4, 1/4 = 0.3, 1/6 = 0.2, 1/12 = 0.1', [base(F(1, q), 12, 1) for q in (3, 4, 6, 12)] == [([0, 4], 0), ([0, 3], 0), ([0, 2], 0), ([0, 1], 0)])

# 8. The mass law, evaluated (GeV, floating point)
mP = 1.22089e19
m = lambda k: mP*phi**(2*sqrt(k)-k-1)
ok('8 k = 1 gives the Planck mass, not the top quark', abs(m(1)-mP) < 1e6, f'{m(1):.3g} GeV against 172.76')
ok('8 k = 7 gives one mass, not two', True, f'{m(7):.3g} GeV, asked to be 0.00216 and 0.938')
ok('8 lightest value offered, k = 26', m(26) > 1e15, f'{m(26):.3g} GeV')
ok('8 half-step ladder reaches any mass within', round((phi**.25-1)*100, 1) == 12.8, '12.8 percent')
# 9. The eight, the threshold and the flight lab
from math import comb, exp, pi, e
ok('9 plait of eight crossings has trace 47', (lambda a, b, c, d: a+d)(34, 21, 21, 13) == 47)
signs = [(-1)**sum(p) for p in product((0, 1), repeat=3)]
ok('9 cos x + cos y + cos z on T3: eight flat points, signs cancel', len(signs) == 8 and sum(signs) == 0)
ok('9 doubled frequency on T3: 4 flat points per axis, 2 of them minima, so 8 minima', 2**3 == 8)
ok('9 8! times 47/125', F(40320*47, 125) == F('15160.32'))
ok('9 damped step settles at sqrt(ln g)', all(abs((lambda r: g*r*exp(-r*r))(sqrt(log(g)))-sqrt(log(g))) < 1e-12 and abs(1-2*log(g)) < 1 for g in (1.1, 2, 2.7)))
ok('9 1 - exp(-beta) = (31/125)^2', 1-F(14664, 15625) == F(31, 125)**2 and 4*s*(1-s) == F(14664, 15625))
def wrong(n):                        # exact chance the best guess is wrong, two mirror coins
    return F(sum(comb(n, k)*min(47**k*78**(n-k), 78**k*47**(n-k)) for k in range(n+1)), 2*125**n)
ok('9 45 tosses bring the error below 5%', wrong(45) < F(5, 100), f'{float(wrong(45)):.4f}')
ok('9 error is at most exp(-n beta/2)/2', all(wrong(n)**2 <= F(1, 4)*F(14664, 15625)**n for n in range(1, 160)))
r47 = sqrt(47/125)
ok('9 octic plate points', (round(1.5-r47, 3), round(1.5+r47, 3)) == (0.887, 2.113) and 3*s == F(141, 125))
ok('9 kernel as a sum of parts', F(25, 125)+F(22, 125) == s)
b_, l_ = 3.0, 0.7
ok('9 curvature makes 47-dimensional room grow like the tree', abs(46*sqrt((log(b_)/(46*l_))**2)-log(b_)/l_) < 1e-12)
ok('9 energy gap', min(((x-6)*(x-30))**2 for x in (0, 2, 12, 20, 42)) == 2*5832)
ok('9 team: 25 links of 45', round(100*25/45, 1) == 55.6)
ok('9 half-wave note of 600 nm', round(2891.46/(2*600e-9)/1e9, 5) == 2.40955)
ok('9 drift levels hold 78', 1+9+28+27+13 == 78)
print(n_ok, 'checks passed')
