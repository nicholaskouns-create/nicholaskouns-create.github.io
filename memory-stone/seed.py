from itertools import product
fives = range(-2, 3)
ways = lambda m: sum(a + b + c == m for a, b, c in product(fives, repeat=3))
stone = {j*(j+1): (ways(j) - ways(j+1)) * (2*j+1) for j in range(7)}
total = sum(stone.values())
centre = sum(k*n for k, n in stone.items()) / total
spread2 = sum((k-centre)**2 * n for k, n in stone.items()) / total
kept = sum(n for k, n in stone.items() if (k-centre)**2 == spread2)
print(stone, total, centre, spread2**.5, kept)
