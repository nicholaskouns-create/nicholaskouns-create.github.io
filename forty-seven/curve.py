from itertools import product
from fractions import Fraction as F
j, n = 2, 3
m = range(-j, j + 1)
sums = [sum(t) for t in product(m, repeat=n)]
w = lambda s: sums.count(s)
J = range(n*j + 1)
lam = {a: a*(a + 1) for a in J}
dim = {a: (2*a + 1)*(w(a) - w(a + 1)) for a in J}
N = sum(dim.values())
mean = F(sum(dim[a]*lam[a] for a in J), N)
var = F(sum(dim[a]*lam[a]**2 for a in J), N) - mean**2
K = lambda x: (x - mean)**2 - var
keep = [a for a in J if K(lam[a]) == 0]
E47 = sum(dim[a] for a in keep)
assert all(K(mean + x) == K(mean - x) for x in J)
mask = "".join(str(int(a in keep)) for a in J)
core = mask.strip("0")
assert core == core[::-1]
print(E47, mask, core)
