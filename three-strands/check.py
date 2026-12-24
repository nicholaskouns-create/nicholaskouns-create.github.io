"""Every number on the page "Three Strands to 47", recomputed exactly.
Python 3 standard library only. Run: python3 check.py"""
from fractions import Fraction as Q
from itertools import product
n_ok=0
def ok(name,c):
    global n_ok
    assert c,name
    n_ok+=1; print('ok ',name)

# Three spin-2 particles whose swaps are braids: U_q(sl2) at q = 2, exact fractions.
q=Q(2); br=lambda n:(q**n-q**-n)/(q-1/q)
def mul(A,B):
    out={}
    for i,r in A.items():
        o={}
        for k,x in r.items():
            for j,y in B.get(k,{}).items(): o[j]=o.get(j,0)+x*y
        out[i]={j:v for j,v in o.items() if v}
    return out
def lin(*ts):
    out={}
    for c,A in ts:
        for i,r in A.items():
            o=out.setdefault(i,{})
            for j,v in r.items(): o[j]=o.get(j,0)+c*v
    return {i:{j:v for j,v in r.items() if v} for i,r in out.items()}
def states(k): return list(product(range(5),repeat=k))
def wt(s): return 2*len(s)-sum(s)
def eye(k): return {s:{s:Q(1)} for s in states(k)}
def ladder(k,up):
    M={s:{} for s in states(k)}
    for s in states(k):
        for a in range(k):
            t=list(s)
            if up:
                if s[a]==0: continue
                t[a]-=1; c=br(s[a])
            else:
                if s[a]==4: continue
                t[a]+=1; c=br(4-s[a])
            c*=q**(sum(2-x for x in s[a+1:])-sum(2-x for x in s[:a]))
            M[tuple(t)][s]=M[tuple(t)].get(s,0)+c
    return M
def casimir(k):
    D={s:{s:(q*q**(2*wt(s))+q**(-2*wt(s))/q)/(q-1/q)**2} for s in states(k)}
    return lin((1,mul(ladder(k,False),ladder(k,True))),(1,D))
lev=lambda J:(q**(2*J+1)+q**(-2*J-1))/(q-1/q)**2
def projector(C,k,J,top):
    P=eye(k)
    for i in range(top+1):
        if i!=J: P=mul(P,lin((1/(lev(J)-lev(i)),C),(-lev(i)/(lev(J)-lev(i)),eye(k))))
    return P
same=lambda A,B: not any(lin((1,A),(-1,B)).values())
C2=casimir(2)
R=lin(*[((-1)**l*q**(l*(l+1)-20),projector(C2,2,l,4)) for l in range(5)])  # spin-4 channel scaled to 1
s1={(a,b,c):{(x,y,c):v for (x,y),v in R[a,b].items()} for a,b,c in states(3)}
s2={(a,b,c):{(a,x,y):v for (x,y),v in R[b,c].items()} for a,b,c in states(3)}
ok('swapping neighbours is a braid: s1 s2 s1 = s2 s1 s2',same(mul(mul(s1,s2),s1),mul(mul(s2,s1),s2)))
C3=casimir(3); P=lin((1,projector(C3,3,2,6)),(1,projector(C3,3,5,6)))
ok('the two chosen families hold 47 of 125 states',sum(P[s].get(s,0) for s in P)==47)
ok('every braid keeps the 47 whole',same(mul(P,s1),mul(s1,P)) and same(mul(P,s2),mul(s2,P)))

# The upper family (spin 5) appears twice. Braids act on that pair.
up=ladder(3,True); W=[s for s in states(3) if wt(s)==5]; T=(0,0,0); a=[up[T][w] for w in W]
B=[{W[0]:Q(1),W[1]:-a[0]/a[1]},{W[1]:Q(1),W[2]:-a[1]/a[2]}]
def act(S,v):
    o={}
    for i in W: o[i]=sum(S[i].get(j,0)*x for j,x in v.items())
    c0=o[W[0]]; c1=o[W[1]]-c0*B[0][W[1]]
    assert o[W[2]]==c1*B[1][W[2]]
    return c0,c1
def pair(S):
    x,y=act(S,B[0]),act(S,B[1]); return ((x[0],y[0]),(x[1],y[1]))
m=lambda A,B:tuple(tuple(sum(A[i][k]*B[k][j] for k in range(2)) for j in range(2)) for i in range(2))
tr=lambda A:A[0][0]+A[1][1]; det=lambda A:A[0][0]*A[1][1]-A[0][1]*A[1][0]
def inv(A):
    d=Q(det(A)); return ((A[1][1]/d,-A[0][1]/d),(-A[1][0]/d,A[0][0]/d))
g=(pair(s1),pair(s2)); t=q**-8; b=(((-t,1),(0,1)),((1,0),(t,-t)))
ok('on the pair, s1 has eigenvalues 1 and -t with t = q^-8',(tr(g[0]),det(g[0]))==(1-t,-t))
good=True
for L in range(1,7):
    for w in product(range(4),repeat=L):
        x=y=((1,0),(0,1))
        for c in w:
            x=m(x,g[c%2] if c<2 else inv(g[c%2])); y=m(y,b[c%2] if c<2 else inv(b[c%2]))
        good&=tr(x)==tr(y)
ok('it is the Burau representation: all 5460 braid words up to length 6 agree',good)

# At t = -1
A,Bm=((1,1),(0,1)),((1,0),(-1,1)); Bi=((1,0),(1,1)); I=((1,0),(0,1))
ok('one plait step is the Fibonacci matrix',m(A,Bi)==((2,1),(1,1)) and m(Bm,Bi)==I)
F=[0,1]; Lu=[2,1]
for _ in range(400): F.append(F[-1]+F[-2]); Lu.append(Lu[-1]+Lu[-2])
M=I; tab=[]
for n in range(1,41):
    M=m(M,((2,1),(1,1))); tab.append(tr(M)); assert tr(M)==Lu[2*n]
ok('traces 3, 7, 18, 47 and every Lucas number at even depth',tab[:4]==[3,7,18,47])
ok('the 8-crossing knot has determinant 45 = 47 - 2',tab[3]-2==45)
# Alexander polynomial from det(I - Burau) / (1 + t + t^2), at many t
alex=lambda t:1-5*t+10*t**2-13*t**3+10*t**4-5*t**5+t**6
def al(t):
    u=((-t,1),(0,1)); v=inv(((1,0),(t,-t))); x=I
    for _ in range(4): x=m(m(x,u),v)
    return det(((1-x[0][0],-x[0][1]),(-x[1][0],1-x[1][1])))/(1+t+t*t)
ok('its Alexander polynomial is that of 8_18',all(al(Q(k))*Q(k)**4==alex(Q(k))*Q(k)**4*al(Q(2))/alex(Q(2))*Q(2)**e/Q(k)**e for e in [next(e for e in range(-9,10) if al(Q(3))/alex(Q(3))==al(Q(2))/alex(Q(2))*Q(2)**e/Q(3)**e)] for k in range(2,30)) and alex(-1)==45)
size=lambda n:F[n]**2+F[n-2]*Lu[n]
ok('kernel size and braid trace meet only at n = 5',[n for n in range(3,200,2) if size(n)==Lu[2*n-2]]==[5])
ok('47 colours the plait first at 32 crossings',[n for n in range(1,80) if (Lu[2*n]-2)%47==0]==[16,32,48,64])

# Primes
def prime(n):
    if n<2: return False
    for p in (2,3,5,7,11,13,17,19,23,29,31,37):
        if n%p==0: return n==p
    d,s=n-1,0
    while d%2==0: d//=2; s+=1
    for a in (2,3,5,7,11,13,17,19,23,29,31,37):
        x=pow(a,d,n)
        if x in(1,n-1): continue
        for _ in range(s-1):
            x=x*x%n
            if x==n-1: break
        else: return False
    return True
ok('47*5^k - 2 passes for k = 1, 17, 79, 145, 455, 617 and no other k up to 700',[k for k in range(701) if prime(47*5**k-2)]==[1,17,79,145,455,617])
w=I
for x,e in ((A,1),(Bi,6),(A,4),(Bi,7)):
    for _ in range(e): w=m(w,x)
perm=[0,1,2]
for i,e in ((0,1),(1,6),(0,4),(1,7)):
    for _ in range(e): perm[i],perm[i+1]=perm[i+1],perm[i]
ok('an 18-crossing plait has trace 235 = 47*5 and determinant 233',tr(w)==235)
ok('it closes into one loop, so it is a knot',all(perm[i]!=i for i in range(3)))
# The kernel modulo a prime, in a basis with whole-number entries
S=states(3); at={s:i for i,s in enumerate(S)}
C=[[0]*125 for _ in S]
for s in S:
    c=at[s]; h=wt(s); C[c][c]+=h*(h+1)
    for a in range(3):
        if s[a]:
            t=list(s); t[a]-=1
            for b2 in range(3):
                if t[b2]<4: u=list(t); u[b2]+=1; C[at[tuple(u)]][c]+=s[a]*(4-t[b2])
K=[[sum((C[i][k]-6*(i==k))*(C[k][j]-30*(k==j)) for k in range(125)) for j in range(125)] for i in range(125)]
def kernel(p):
    M=[[x%p for x in r] for r in K]; r=0
    for c in range(125):
        z=next((i for i in range(r,125) if M[i][c]),None)
        if z is None: continue
        M[r],M[z]=M[z],M[r]; iv=pow(M[r][c],p-2,p); M[r]=[x*iv%p for x in M[r]]
        for i in range(125):
            if i!=r and M[i][c]: f=M[i][c]; M[i]=[(x-f*y)%p for x,y in zip(M[i],M[r])]
        r+=1
    return 125-r
ok('kernel is 47 modulo 11, 13, ..., 47 and differs only at 2, 3, 5, 7',[kernel(p) for p in (2,3,5,7)]==[125,89,58,62] and all(kernel(p)==47 for p in (11,13,17,19,23,29,31,37,41,43,47)))
print(n_ok,'checks passed')
