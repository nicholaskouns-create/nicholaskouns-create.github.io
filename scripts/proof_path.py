#!/usr/bin/env python3
"""The Proof Path: one shared strip that links the proof surfaces to each other.
Usage: proof_path.py page.html[=slug] ...   (slug marks the page itself). Safe to rerun."""
import re,sys
from pathlib import Path
R='https://nicholaskouns-create.github.io/'
STOPS=[('start','Start here','One question, one theorem, one proof',R+'start/'),
('paper','The Paper','Published with a DOI on Zenodo','https://doi.org/10.5281/zenodo.25579297'),
('proofs','The Verified Proofs','101 works by title, in Lean and Coq',R+'verified-proofs/'),
('browser','Proof Browser','Read the Lean and Coq source',R+'Identity/site/proof/lean-coq/'),
('campaign','100-Stage Campaign','20 documents, five checks each',R+'Identity/site/proof/research-campaign/'),
('atlas','Formal Proof Atlas','20 validation groups and their identities',R+'formal-proof-atlas/'),
('identity','E47 Identity','The 47 states in depth',R+'e47-identity/'),
('clock','Quantum Clock','The clock that times the campaign',R+'quantum-clock/'),
('latent','LATENT','Projector proofs and quantum replay',R+'latent/')]
A,Z='<!-- PROOF-PATH:start -->','<!-- PROOF-PATH:end -->'
def band(here=''):
    b='display:block;border:1px solid #c3ccc0;border-radius:8px;padding:11px 14px;text-decoration:none;color:#07605c;background:'
    o=[]
    for k,t,d,u in STOPS:
        i=f'<b style="display:block;font-size:16px;font-weight:600;color:inherit">{t}</b><span style="display:block;font-size:14px;line-height:1.4;color:#344c48">{d}</span>'
        o.append(f'<span aria-current="page" style="{b}#e3e9dd;color:#8c471c;border-color:#8c471c">{i}</span>' if k==here else f'<a href="{u}" style="{b}#fff">{i}</a>')
    return (A+'<nav aria-label="The Proof Path" style="display:block;position:relative;z-index:1;box-sizing:border-box;width:calc(100% - 28px);max-width:1050px;margin:36px auto;padding:20px clamp(16px,4vw,26px);background:#f6f4ed;color:#152727;border:1px solid #c3ccc0;border-radius:10px;font:16px/1.4 system-ui,sans-serif;text-align:left">'
    '<b style="display:block;font:400 26px/1.2 Newsreader,Georgia,serif;color:#152727;margin:0 0 14px">The Proof Path</b><span style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:9px">'+''.join(o)+'</span></nav>'+Z)
def put(s,here=''):
    s=re.sub(re.escape(A)+'.*?'+re.escape(Z)+'\n?','',s,flags=re.S)
    for tag in ('</main>','</body>','</html>'):
        i=s.rfind(tag)
        if i>=0:
            i+=len(tag) if tag=='</main>' else 0
            return s[:i]+band(here)+'\n'+s[i:]
    return s+band(here)
if __name__=='__main__':
    for a in sys.argv[1:]:
        f,_,h=a.partition('='); p=Path(f); p.write_text(put(p.read_text(),h)); print('linked',f)
