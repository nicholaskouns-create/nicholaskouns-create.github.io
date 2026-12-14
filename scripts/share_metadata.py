#!/usr/bin/env python3
"""Generate Spectral Folio cards and migrate dark legacy generated cards. No network.
Run: python scripts/share_metadata.py --root . --base https://.../ [--dry-run]
Generated assets stay within the published root. Existing light bespoke previews are preserved.
"""
import argparse, hashlib, html, math, os, re, subprocess, textwrap
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit
from PIL import Image, ImageDraw, ImageFont
p=argparse.ArgumentParser()
p.add_argument('--root',default='.')
p.add_argument('--base',required=True)
p.add_argument('--dry-run',action='store_true')
a=p.parse_args()
root=Path(a.root).resolve()
base=a.base.rstrip('/')+'/'
assets=root/'assets'/'share'
icon=assets/'favicon.svg'
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#172b40"/><circle cx="32" cy="32" r="23" fill="none" stroke="#d6b56d" stroke-width="2"/><circle cx="32" cy="32" r="14" fill="none" stroke="#d6b56d" stroke-width="2"/><circle cx="32" cy="32" r="5" fill="#d6b56d"/></svg>'
from spectral_folio_card import font, share_card  # one renderer for every Spectral Folio card
def meta_content(s,key):
    for tag in re.findall(r'<meta\b[^>]*>',s,re.I):
        attrs={m.group(1).lower():html.unescape(m.group(3)) for m in re.finditer(r'([\w:-]+)\s*=\s*(["\'])(.*?)\2',tag,re.S)}
        if (attrs.get('name') or attrs.get('property','')).lower()==key.lower():return attrs.get('content','')
    return ''
def set_meta(s,key,value):
    pattern=r'(<meta\b[^>]*\b(?:name|property)\s*=\s*["\']'+re.escape(key)+r'["\'][^>]*\bcontent\s*=\s*)(["\'])(.*?)\2'
    return re.sub(pattern,lambda m:m.group(1)+m.group(2)+safe(value)+m.group(2),s,count=1,flags=re.I|re.S)
def has(s,key):
    return bool(re.search(r'\b(?:name|property)\s*=\s*(["\'])'+re.escape(key)+r'\1',s,re.I))
def safe(s): return html.escape(s,quote=True)
files=subprocess.check_output(['git','ls-files','-z','--','*.html','*.htm']).decode().split('\0')
changed=[]; skipped=[]; scanned=0
for f in files:
    if not f: continue
    path=Path(f).resolve()
    if not path.is_relative_to(root): continue
    rel=path.relative_to(root)
    if any(v in {'.git','.github','node_modules','vendor','upstream','tests','test','fixtures','_site'} for v in rel.parts): continue
    try: old=path.read_bytes().decode('utf-8')
    except (OSError,UnicodeError): skipped.append(f); continue
    m=re.search(r'<title\b[^>]*>(.*?)</title\s*>',old,re.I|re.S)
    if not m or not re.search(r'<!doctype\s+html|<html\b|<head\b',old,re.I): skipped.append(f); continue
    scanned+=1
    title=html.unescape(re.sub(r'<[^>]+>','',m.group(1))).strip() or path.stem
    generic=title+' · AIMS Research Institute · Mathematical City'
    desc=meta_content(old,'description').strip() or (meta_content(old,'og:description').strip() if meta_content(old,'og:description').strip()!=generic else '')
    if rel.as_posix()=='scientific-apps/index.html': desc='Interactive scientific instruments for spectral, quantum and dynamical-system experiments.'
    desc=desc or generic
    url=base+quote(rel.as_posix().removesuffix('index.html'),safe='/')
    tags=[]
    legacy=hashlib.sha256(rel.as_posix().encode()).hexdigest()[:20]+'.png'
    # Detect darkness from the actual raster rather than infer it from a filename.
    # Only migrate known generated families automatically. Other dark artwork is
    # reported for individual review, preserving archival plates and native data.
    image=meta_content(old,'og:image')
    local=None
    if image.startswith(base):
        try:
            local=(root/unquote(urlsplit(image[len(base):]).path)).resolve()
            if not local.is_relative_to(root): local=None
        except (ValueError,OSError): pass
    dark=False
    if local and local.is_file():
        try:
            with Image.open(local) as im:
                sample=im.convert('RGB').resize((48,25))
                dark=sum(1 for r,g,b in sample.getdata() if .2126*r+.7152*g+.0722*b<110)>720
        except (OSError,ValueError): pass
    known_generated=bool(image.startswith(base+'assets/og/') or image==base+'assets/share/'+legacy)
    # Alias pages use the canonical instrument's same card, not a second design.
    electroweak=title=='E47 Electroweak Identities'
    if electroweak:
        desc='Three electroweak identities from a 47-dimensional kernel and the Fermi constant.'
    # Reviewed migration of the shared legacy Invariant Truth promotional image.
    # The original raster remains intact; each public instrument receives its own card.
    reviewed = {
        'density/index.html': ('Density', 'Explore quantum topological tomography in the original embedded visualizer.'),
        'e47-qec/index.html': ('E47 · Quantum Error Correction', 'A 47-dimensional spectral code with a constructed correctable error family and deterministic recovery.'),
        'e47-transport-gradient/index.html': ('E47 · Transport–Gradient Dynamics', 'Invariant spectral transport and spatial-gradient dissipation on the 125-dimensional carrier.'),
        'levinthal/index.html': ('Levinthal’s Paradox', 'Recursive spectral contraction preserves the kernel projection and approaches the nearest kernel point.'),
        'qsvt-phi4/index.html': ('Φ₄ · Quantum Circuit Theater', 'Postselected quantum dilation of spectral contraction and its success probability.'),
        'invariant-truth/index.html': ('Invariant Truth', 'A cross-domain theorem of invariant persistence across twenty mathematical structures.'),
        'invariant-truth/extensions/index.html': ('Cube Intertwining & Syndrome Packing', 'Exact modular determinant certificate and optimal quantum syndrome packing.'),
    }
    reviewed_card = reviewed.get(rel.as_posix()) if image==base+'invariant-truth/og.png' else None
    if reviewed_card:
        title, desc = reviewed_card
    # Upgrade old generated families. Preserve bespoke and internal pages.
    internal=any(x in rel.as_posix().lower() for x in ('worker','latent-coq','fixture','/test','/vendor/','/upstream/'))
    if not internal and (reviewed_card or electroweak or (dark and known_generated and desc!=generic)):
        name='sf-electroweak-v2.png' if electroweak else ('sf-v3-'+legacy if reviewed_card else 'sf-v2-'+legacy)
        if not a.dry_run:
            assets.mkdir(parents=True,exist_ok=True);share_card(assets/name,title,desc)
        new=set_meta(old,'og:image',base+'assets/share/'+name)
        if meta_content(new,'twitter:image'):new=set_meta(new,'twitter:image',base+'assets/share/'+name)
        if meta_content(new,'og:image:type'):new=set_meta(new,'og:image:type','image/png')
        for key in ('og:image:alt','twitter:image:alt'):
            if meta_content(new,key):new=set_meta(new,key,title+' · Spectral Folio schematic')
        for key,val in [('og:image:width','1200'),('og:image:height','630'),('og:image:type','image/png')]:
            if not has(new,key):tags.append('<meta property="'+key+'" content="'+val+'">')
        if reviewed_card or meta_content(new,'og:description')==generic:new=set_meta(new,'og:description',desc)
        if reviewed_card and meta_content(new,'twitter:description'):new=set_meta(new,'twitter:description',desc)
        if not meta_content(new,'twitter:image'):tags.append('<meta name="twitter:image" content="'+safe(base+'assets/share/'+name)+'">')
        if not meta_content(new,'og:image:alt'):tags.append('<meta property="og:image:alt" content="'+safe(title+' · Spectral Folio schematic')+'">')
        if new!=old:
            if not a.dry_run:path.write_bytes(new.encode('utf-8'))
            changed.append(f);old=new
    if dark and not internal and not (reviewed_card or electroweak or (known_generated and desc!=generic)):print('REVIEW dark bespoke or insufficient description:',f,image)
    if not re.search(r'<link\b[^>]*\brel\s*=\s*(["\'])(?:[^"\']*\b)?icon\b[^"\']*\1',old,re.I):
        tags.append('<link rel="icon" type="image/svg+xml" href="'+safe(os.path.relpath(icon,path.parent))+'">')
        if not a.dry_run:
            assets.mkdir(parents=True,exist_ok=True)
            if not icon.exists(): icon.write_text(svg,encoding='utf-8')
    for key,val in {'og:title':title,'og:description':desc,'og:type':'website','og:url':url}.items():
        if not has(old,key): tags.append('<meta property="'+key+'" content="'+safe(val)+'">')
    if not has(old,'og:image'):
        name='sf-'+legacy
        target=assets/name
        if not a.dry_run:
            assets.mkdir(parents=True,exist_ok=True); share_card(target,title,desc)
        tags.extend(['<meta property="og:image" content="'+safe(base+'assets/share/'+name)+'">','<meta property="og:image:width" content="1200">','<meta property="og:image:height" content="630">'])
    if not has(old,'twitter:card'): tags.append('<meta name="twitter:card" content="summary_large_image">')
    if tags:
        addition='\n<!-- AIMS local share metadata -->\n'+'\n'.join(tags)+'\n'
        match=re.search(r'</head\s*>',old,re.I)
        at=match.start() if match else m.end()
        if not a.dry_run: path.write_bytes((old[:at]+addition+old[at:]).encode('utf-8'))
        changed.append(f)
print('scanned:',scanned,'changed:',len(changed),'skipped fragments or undecodable:',len(skipped))
for f in changed: print('ADD',f)
for f in skipped: print('SKIP',f)
