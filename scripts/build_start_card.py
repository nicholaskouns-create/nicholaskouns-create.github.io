#!/usr/bin/env python3
"""Render the share card of start/ with the v5 Spectral Folio renderer.
Seven families at their levels; the two at one standard deviation in apricot."""
import sys
from pathlib import Path
sys.path[:0]=[str(Path(__file__).resolve().parent)]
import spectral_folio_card_v5 as sf
def bars(cr,L):
    for J,n in enumerate([1,9,25,28,27,22,13]):
        h=n*9; cr.rectangle(sf.CX-160+J*(J+1)*7.4,sf.CY+130-h,13,h)
        cr.set_source_rgba(*sf.rgb(sf.APRICOT if J in(2,5) else sf.PAPER,.95)); cr.fill()
sf.MOTIFS['families']=bars
L=dict(title='From a Question to 47',deck='One question, one theorem, one proof and one instrument',facts='125 states · 7 families · 47 chosen',kicker='START HERE',foot='SEVEN FAMILIES OF STATES',sub='APRICOT · 25 + 22 = 47',motif='families',collection='SPECTRAL VALIDATION')
print(sf.render('start',L,Path(sys.argv[1])))
