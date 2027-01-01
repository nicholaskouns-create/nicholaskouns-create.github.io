from collections import Counter
from itertools import product
from fractions import Fraction
s = 2
R = range(-s, s+1)
w = Counter(map(sum, product(R, repeat=3)))
J = range(3*s+1)
c = [j*(j+1) for j in J]
d = [(2*j+1)*(w[j]-w[j+1]) for j in J]
N = sum(d)
mu = Fraction(sum(a*b for a,b in zip(c,d)), N)
v = sum(b*(a-mu)**2 for a,b in zip(c,d))/N
keep = [(a-mu)**2 == v for a in c]
rank = sum(b for b,k in zip(d,keep) if k)
mask = ''.join(str(int(k)) for k in keep)
core = mask.strip('0')
assert core == core[::-1]
assert N == len(R)**3
print(rank, mask, core)
assert (mu, v) == (18, 144)
