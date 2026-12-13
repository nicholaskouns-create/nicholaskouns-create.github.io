"""Independent full-carrier and quantum validation; 250 synthetic transfer configurations."""
import json, numpy as np
N=125; m=np.arange(-2,3); jp=np.diag(np.sqrt(6-m[:-1]*(m[:-1]+1)),-1); I=np.eye(5)
J=[(jp+jp.T)/2,(jp-jp.T)/(2j),np.diag(m)]
J=[np.kron(np.kron(a,I),I)+np.kron(np.kron(I,a),I)+np.kron(np.kron(I,I),a) for a in J]
C=sum(a@a for a in J).real;c,V=np.linalg.eigh(C);mask=np.isclose(c,6)|np.isclose(c,30);P=V[:,mask]@V[:,mask].T;B=V[:,~mask];Q=B@B.T
K=(C-6*np.eye(N))@(C-30*np.eye(N));T=np.eye(N)-K@K/99144;D=B.T@T@B
norm=lambda a:float(np.linalg.norm(a,2));rng=np.random.default_rng(47);x=rng.normal(size=N);initial=P@x;drift=0.
for _ in range(250):
 x=P@x+Q@np.tanh(rng.normal(size=N)+x);drift=max(drift,norm(P@x-initial))
t=np.r_[1-((np.rint(c)-6)*(np.rint(c)-30))**2/99144,np.zeros(3)]
d=np.diag(t);s=np.diag(np.sqrt(np.maximum(0,1-t*t)));U=np.block([[d,s],[s,-d]])
psi=rng.normal(size=N)+1j*rng.normal(size=N);psi/=np.linalg.norm(psi);y=np.r_[V.T@psi,np.zeros(3)]
for _ in range(220): y=(U@np.r_[y,np.zeros(128)])[:128]
qerr=norm(y-np.r_[V.T@P@psi,np.zeros(3)]);unit=norm(U.T@U-np.eye(256))
lam=1-((np.rint(c[~mask])-6)*(np.rint(c[~mask])-30))**2/99144;owners=np.arange(78)%5;count=np.bincount(owners)
networks=['isolated','ring','star','complete','directed_cycle'];gains=[0,.25,.5,1,2]
def neighbors(k,i):
 if k=='isolated':return [i]
 if k=='ring':return [i,(i-1)%5,(i+1)%5]
 if k=='star':return list(range(5)) if i==0 else [i,0]
 if k=='complete':return list(range(5))
 return [i,(i-1)%5]
def fit(X,y):
 mu=X.mean(0);ym=y.mean();Z=X-mu;w=np.linalg.solve(Z.T@Z+np.eye(X.shape[1])*.5,Z.T@(y-ym));return w,ym-mu@w
results=[]
for seed in range(47,57):
 r=np.random.default_rng(seed);h=np.zeros(320)
 for j in range(1,320):h[j]=.88*h[j-1]+r.normal(scale=.35)
 signals=np.stack([np.tanh((.7+.15*i)*h)+r.normal(scale=.35+.045*i,size=320) for i in range(5)],axis=1)
 z=np.zeros(78);history=[]
 for sample in signals[:-1]:
  z=lam*z+sample[owners]/np.sqrt(count[owners]);history.append(z.copy())
 hist=np.array(history);target=signals[1:]
 for topology in networks:
  for gain in gains:
   rows=[]
   for i in range(5):
    own=hist*(owners==i);peer=hist*np.isin(owners,[j for j in neighbors(topology,i) if j!=i])*gain;X=own+peer
    wo,bo=fit(own[:220],target[:220,i]);ws,bs=fit(X[:220],target[:220,i]);truth=target[220:,i]
    rows.append([float(np.mean((own[220:]@wo+bo-truth)**2)),float(np.mean((X[220:]@ws+bs-truth)**2))])
   results.append(dict(seed=seed,topology=topology,gain=gain,loss=rows))
assert mask.sum()==47 and len(results)==250 and drift<1e-10 and abs(norm(D)-15/17)<1e-12 and unit<1e-12 and qerr<1e-9
summary={k:np.mean([r['loss'] for r in results if r['topology']==k],axis=(0,1)).tolist() for k in networks}
print(json.dumps(dict(scope='synthetic paired transfer; ideal statevector, not physical hardware',rank_P=int(mask.sum()),rank_Q=int((~mask).sum()),protected_drift=drift,projector_residual=norm(P@P-P),rho=norm(D),quantum_error=qerr,unitarity=unit,configurations=len(results),fits=2500,summary=summary,results=results),indent=2))
