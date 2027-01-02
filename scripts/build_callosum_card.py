#!/usr/bin/env python3
"""Render the share card of latent/callosum.html with the v5 Spectral Folio renderer.
Two hemispheres, flowing curves on the left and a lattice on the right, joined by five fibers."""
import math, sys
from pathlib import Path
sys.path[:0]=[str(Path(__file__).resolve().parent)]
import spectral_folio_card_v5 as sf
CY=sf.CY-6
def lobe(cr,s):
    x=lambda v:sf.CX+s*v
    cr.move_to(x(16),CY-150)
    cr.curve_to(x(66),CY-170,x(160),CY-138,x(160),CY-6)
    cr.curve_to(x(160),CY+112,x(76),CY+166,x(16),CY+140); cr.close_path()
def hemispheres(cr,L):
    for s,col in((-1,sf.MINT),(1,sf.APRICOT)):
        cr.save(); lobe(cr,s); cr.set_source_rgba(*sf.rgb(col,.09)); cr.fill_preserve(); cr.clip()
        if s<0:
            for i in range(17):
                y=CY-172+i*21
                for j in range(81):
                    px=sf.CX-165+j*2; py=y+8*math.sin(j*.105+i*.55)+3.5*math.sin(j*.21-i*.4)
                    cr.line_to(px,py) if j else cr.move_to(px,py)
                sf.stroke(cr,sf.MINT,1.4,.6)
        else:
            for r in range(18):
                for c in range(9):
                    sf.dot(cr,sf.CX+28+c*17+(r%2)*8.5,CY-160+r*18.5,2.6,sf.APRICOT,.72)
        cr.restore(); lobe(cr,s); sf.stroke(cr,col,2.2)
    for i in range(5):
        y=CY-88+i*43; bow=-14+i*6.5
        cr.move_to(sf.CX-74,y); cr.curve_to(sf.CX-28,y+bow,sf.CX+28,y+bow,sf.CX+74,y); sf.stroke(cr,sf.TEAL,13)
        cr.move_to(sf.CX-74,y); cr.curve_to(sf.CX-28,y+bow,sf.CX+28,y+bow,sf.CX+74,y); sf.stroke(cr,sf.PAPER,4)
        for s,col in((-1,sf.MINT),(1,sf.APRICOT)):
            sf.dot(cr,sf.CX+s*74,y,9.5,sf.TEAL); cr.arc(sf.CX+s*74,y,9.5,0,math.tau); sf.stroke(cr,col,2.4); sf.dot(cr,sf.CX+s*74,y,3.4,sf.PAPER)
sf.MOTIFS['hemispheres']=hemispheres
L=dict(title='The Corpus Callosum',deck='Simulation on one side, proof on the other. Every plotted point is proved as it crosses.',
       facts='125 states · (15/17)ⁿ · relational time · Coq and Lean',kicker='LATENT',foot='FIVE FIBERS, TWO HEMISPHERES',
       sub='MINT · ENGINES    APRICOT · KERNELS',motif='hemispheres',collection='SPECTRAL VALIDATION')
print(sf.render('callosum',L,Path(sys.argv[1])))
