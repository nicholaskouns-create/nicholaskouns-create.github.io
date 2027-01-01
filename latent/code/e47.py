R = range(-2, 3)
w = lambda m: sum(a+b+c == m
    for a in R for b in R for c in R)
print(sum((2*J+1) * (w(J)-w(J+1))
    for J in range(7)
    if (J*(J+1)-18)**2 == 144))
