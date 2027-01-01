#!/usr/bin/env python3
"""Share card (v5 Spectral Folio) and app icons of latent/alpha.html.
Omega is drawn with 78 dots and alpha with 47, one for each of the 125 states.
  python scripts/build_alpha_card.py CARD_DIR ICON_DIR"""
import math, sys
from pathlib import Path
sys.path[:0]=[str(Path(__file__).resolve().parent)]
import cairocffi as cairo
import spectral_folio_card_v5 as sf
def bez(p,n=400):
    a,b,c,d=p; return [tuple((1-t)**3*a[i]+3*(1-t)**2*t*b[i]+3*(1-t)*t*t*c[i]+t**3*d[i] for i in(0,1)) for t in(k/n for k in range(n+1))]
# unit alpha: one stroke, down the right side, round the bowl, back out below
ALPHA=[((1,-.86),(.62,.1),(.3,.92),(-.34,.92)),((-.34,.92),(-.82,.92),(-1,.46),(-1,0)),((-1,0),(-1,-.46),(-.82,-.92),(-.34,-.92)),((-.34,-.92),(.34,-.92),(.42,.9),(1.02,.86))]
def alpha(): return [q for s in ALPHA for q in bez(s)]
GAP=math.radians(27)
def omega(r=1.0,foot=.52):
    a0,a1=math.pi/2+GAP,math.pi/2-GAP+math.tau
    arc=[(r*math.cos(a0+(a1-a0)*k/900),r*math.sin(a0+(a1-a0)*k/900)) for k in range(901)]
    (x0,y0),(x1,y1)=arc[0],arc[-1]; yb=y0+.17
    return [(x0-foot,yb),(x0,yb)]+arc+[(x1,yb),(x1+foot,yb)]
def spread(pts,n):
    L=[0]
    for a,b in zip(pts,pts[1:]): L.append(L[-1]+math.dist(a,b))
    out=[];j=0
    for k in range(n):
        t=L[-1]*k/(n-1)
        while j<len(L)-2 and L[j+1]<t: j+=1
        u=(t-L[j])/((L[j+1]-L[j]) or 1); out.append(tuple(pts[j][i]+u*(pts[j+1][i]-pts[j][i]) for i in(0,1)))
    return out
def trace(cr,pts,cx,cy,sx,sy):
    for k,(x,y) in enumerate(pts): (cr.line_to if k else cr.move_to)(cx+x*sx,cy+y*sy)
def motif(cr,L):
    cx,cy=sf.CX,sf.CY-14; om,al=omega(),alpha()
    trace(cr,om,cx,cy,142,142); sf.stroke(cr,sf.APRICOT,13,.16)
    trace(cr,al,cx,cy-4,66,64); sf.stroke(cr,sf.MINT,13,.16)
    o,a=spread(om,78),spread(al,47); assert len(o)+len(a)==125
    for x,y in o: sf.dot(cr,cx+x*142,cy+y*142,4.3,sf.APRICOT)
    for x,y in a: sf.dot(cr,cx+x*66,cy-4+y*64,4.3,sf.MINT)
sf.MOTIFS['alpha-in-omega']=motif
L=dict(title='Alpha from Omega',deck='Press one button and Coq proves the whole derivation on your own device.',
       facts='α⁻¹ = 125 + 2π²(1 − 47/125) · proved in the browser',kicker='LATENT',foot='47 KEPT, 78 CARRY THE VOLUME',
       sub='MINT · ALPHA    APRICOT · OMEGA',motif='alpha-in-omega',collection='SPECTRAL VALIDATION')
def icon(path,px,k=1.0):
    s=cairo.ImageSurface(cairo.FORMAT_RGB24,px,px); cr=cairo.Context(s); cr.scale(px/512,px/512)
    cr.set_source_rgba(*sf.rgb(sf.TEAL)); cr.paint(); cr.set_line_cap(cairo.LINE_CAP_ROUND); cr.set_line_join(cairo.LINE_JOIN_ROUND)
    trace(cr,omega(foot=.42),256,250,166*k,166*k); sf.stroke(cr,sf.APRICOT,20*k)
    trace(cr,alpha(),256,244,76*k,72*k); sf.stroke(cr,sf.MINT,20*k); s.write_to_png(str(path))
if __name__=='__main__':
    card,icons=map(Path,sys.argv[1:3])
    print(sf.render('alpha-from-omega',L,card/'sf-v5-alpha-from-omega.png'))
    for n,px,k in(('180',180,1),('192',192,1),('512',512,1),('maskable',512,.8)): icon(icons/f'alpha-{n}.png',px,k)
