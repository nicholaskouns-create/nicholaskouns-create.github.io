#!/usr/bin/env python3
"""Render the share card of verified-proofs/ with the v5 Spectral Folio renderer.
One tile per listed work: mint for both provers, apricot for Lean, ivory for Coq."""
import json,sys
from pathlib import Path
H=Path(__file__).resolve().parent; sys.path[:0]=[str(H),str(H.parent/'verified-proofs')]
import spectral_folio_card_v5 as sf
from catalogue import G
by={}
for x in json.loads((H.parent/'verified-proofs/receipts.json').read_text())['files']:
    p=Path(x['copies'][0][1]); by.setdefault(p.stem,set()).add(p.suffix)
rows=[[by[w[0]] for w in g[3] if w[0] in by] for g in G]; n=sum(map(len,rows)); m=sum(len(k)==2 for r in rows for k in r)
def tiles(cr,L):
    y=sf.CY-160
    for r in rows:
        for i,k in enumerate(r):
            cr.rectangle(sf.CX-150+i*18.4,y,14,14); cr.set_source_rgba(*sf.rgb(sf.MINT if len(k)==2 else sf.APRICOT if '.lean' in k else sf.PAPER,.95)); cr.fill()
        y+=36
sf.MOTIFS['proof_tiles']=tiles
L=dict(title='The Verified Proofs',deck=f'{n} works by title, accepted by the Lean 4 and Coq kernels',facts='source · named results · live surfaces',kicker='FORMAL LIBRARY',foot='ONE TILE PER WORK',sub=f'MINT · PROVED IN BOTH: {m}',motif='proof_tiles',collection='SPECTRAL VALIDATION')
print(sf.render('verified-proofs',L,Path(sys.argv[1])))
