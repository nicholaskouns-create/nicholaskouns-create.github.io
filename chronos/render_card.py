"""Reproducible Spectral Folio assets; illustration is schematic, not a measured field."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from math import sin, pi, hypot
import base64
ROOT=Path(__file__).resolve().parent
PAPER,INK,TEAL,MINT,APRICOT,RULE,SOFT="#f6f4ed","#152727","#103b3c","#99f4cc","#ffad68","#b5c0b7","#a9c9bd"
D=Path("/usr/share/fonts/truetype/dejavu")
def font(name,size): return ImageFont.truetype(str(D/name),size)
def draw_cube(d,cx,cy,scale,rad=3):
    def p(x,y,z):return (cx+(x-y)*scale,cy+(x+y-4)*scale*.48-(z-2)*scale)
    for x,y,z in sorted(((x,y,z) for x in range(5) for y in range(5) for z in range(5)),key=lambda t:t[0]+t[1]-t[2]):
        u,v=p(x,y,z)
        for a,b,c in [(x+1,y,z),(x,y+1,z),(x,y,z+1)]:
            if max(a,b,c)<5: d.line([(u,v),p(a,b,c)],fill="#49716c",width=1)
        color=MINT if (x+y+z)%3 else APRICOT
        d.ellipse((u-rad,v-rad,u+rad,v+rad),fill=color)
def card():
    im=Image.new("RGB",(1200,630),PAPER);d=ImageDraw.Draw(im)
    d.rectangle((35,35,1164,594),outline=RULE,width=1)
    d.rectangle((790,36,1163,593),fill=TEAL)
    d.text((68,67),"AIMS RESEARCH INSTITUTE",font=font("DejaVuSans.ttf",22),fill=TEAL)
    d.line((68,110,752,110),fill=RULE,width=1)
    d.text((65,147),"CHRONOS.",font=font("DejaVuSerif.ttf",83),fill=INK)
    d.text((68,270),"The temporal Rubik cipher",font=font("DejaVuSerif-Italic.ttf",34),fill=TEAL)
    d.text((68,373),"The geometry of a wave,",font=font("DejaVuSans.ttf",25),fill=TEAL)
    d.text((68,408),"folded and sealed in time.",font=font("DejaVuSans.ttf",25),fill=TEAL)
    d.rectangle((68,481,125,487),fill=APRICOT)
    d.line((68,519,752,519),fill=RULE)
    d.text((68,546),"MATHEMATICAL CITY  /  SPECTRAL FOLIO",font=font("DejaVuSans.ttf",20),fill=TEAL)
    d.text((977,70),"FIELD  /  CLOCK  /  CARRIER",font=font("DejaVuSansMono.ttf",15),fill=SOFT,anchor="mt")
    d.ellipse((819,124,1135,440),outline=SOFT,width=1)
    for i in range(60):
        from math import cos
        a=2*pi*i/60;r=158;rr=151 if i%5==0 else 155
        d.line([(977+r*cos(a),282+r*sin(a)),(977+rr*cos(a),282+rr*sin(a))],fill=SOFT,width=1)
    draw_cube(d,977,282,31,3)
    points=[(819+i,469-15*sin(i*2*pi/104)) for i in range(317)]
    d.line(points,fill=MINT,width=3)
    d.ellipse((971,118,983,130),fill=APRICOT)
    d.text((977,520),"125 → 47",font=font("DejaVuSerif.ttf",29),fill=PAPER,anchor="mt")
    d.text((977,562),"SCHEMATIC GEOMETRY",font=font("DejaVuSansMono.ttf",13),fill=SOFT,anchor="mt")
    return im
def icon(n):
    im=Image.new("RGB",(512,512),TEAL);d=ImageDraw.Draw(im)
    d.ellipse((38,38,474,474),outline=PAPER,width=8)
    d.ellipse((50,50,462,462),outline=SOFT,width=3)
    draw_cube(d,256,256,43,4)
    d.ellipse((245,27,267,49),fill=APRICOT)
    return im.resize((n,n),Image.Resampling.LANCZOS)
out=Path("chronos-output/artwork");out.mkdir(parents=True,exist_ok=True)
for name,im in [("sf-chronos-v1.png",card())]+[(f"mark-{n}.png",icon(n)) for n in (180,192,512)]:
    p=out/name;im.save(p,optimize=True)
    raw=p.read_bytes()
    b=base64.b64encode(raw).decode()
    for i in range(0,len(b),1000):print(f"CHRONOS_ASSET {name} {i//1000:05d} {b[i:i+1000]}")
