#!/usr/bin/env python3
"""Build verified-proofs/index.html from catalogue.py and receipts.json.

Only works whose files passed the recorded proof run are listed.
usage: python3 build.py receipts.json surfaces.json OUT_DIR
"""
import json,sys,html,re
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from catalogue import G
rec=json.load(open(sys.argv[1])); smap=json.load(open(sys.argv[2])); out=Path(sys.argv[3])
B='https://nicholaskouns-create.github.io/'; GH='https://github.com/nicholaskouns-create/'
e=html.escape
by={}
for x in rec['files']:
    if not x['pass'] or not x['theorems']: continue
    n=Path(x['copies'][0][1]); by.setdefault(n.stem,{}).setdefault(n.suffix[1:],[]).append(x)
NAME=smap['names']
def src(x):
    r,f=x['copies'][0]; return f'{GH}{r}/blob/main/{f}'
def row(w,i):
    stem,title,stmt,surf=w; r=by.get(stem)
    if not r: return '',None
    links=[]; seen=set()
    for u in [B+s for s in surf]+smap['auto'].get(stem,[]):
        n=NAME.get(u[len(B):])
        if not n or n in seen: continue
        seen.add(n); links.append(f'<a href="{e(u)}">{e(n)}</a>')
        if len(links)==4: break
    pv=''; names=[]
    for k,l in (('lean','Lean 4'),('v','Coq')):
        if k not in r: continue
        x=max(r[k],key=lambda y:len(y['theorems'])); c=len(x['theorems'])
        pv+=f'<a class="pv {k}" href="{e(src(x))}">{l}<i>{c} result{"" if c==1 else "s"}{" · native" if x.get("native") else ""}</i></a>'
        if x['theorems']: names.append(f'<p><b>{l}</b> '+' '.join(f'<code>{e(t[0])}</code>' for t in x['theorems'])+'</p>')
    if stem=='Heron' and 'lean' not in r: pv='<a class="pv lean" href="'+GH+'Identity/blob/main/proofs/kkp-r-heron/verification.txt">Lean 4.19<i>certificate</i></a>'+pv
    q=e((title+' '+stmt+' '+stem).lower(),quote=True)
    det=f'<details><summary>Named results</summary>{"".join(names)}</details>' if names else ''
    return f'<article id="{e(stem)}" data-q="{q}"><div class="n">{i:03d}</div><div><h3>{e(title)}</h3><p class="st">{e(stmt)}</p><p class="pvs">{pv}</p><p class="sf">{"".join(links)}</p>{det}</div></article>',r
body='';nav='';i=0;L=C=both=0;miss=[]
for n,t,f,ws in G:
    rows='';c=0
    for w in ws:
        h,r=row(w,i+1)
        if not r: miss.append(w[0]); continue
        i+=1;c+=1;rows+=h;L+='lean' in r;C+='v' in r;both+=('lean' in r and 'v' in r)
    if rows:
        nav+=f'<a href="#s{n}">{n} · {e(t)}</a>'
        body+=f'<section id="s{n}"><small>{n} · {c} works</small><h2>{e(t)}</h2><p class="fm">{e(f)}</p>{rows}</section>\n'
thm=sum(len(max(v,key=lambda y:len(y['theorems']))['theorems']) for r in by.values() for v in r.values())
date=rec['date']; run=rec['run_url']
D=f'{i} works by title, each accepted by the Lean 4 or Coq kernel on {date}, with links to source and to the pages that present them.'
P=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f6f4ed">
<title>The Verified Proofs · Lean 4 and Coq · Nicholas Shane Kouns</title><meta name="description" content="{e(D)}"><link rel="canonical" href="{B}verified-proofs/">
<link rel="icon" type="image/svg+xml" href="../assets/share/favicon.svg">
<!-- Spectral Folio share card -->
<meta property="og:type" content="website"><meta property="og:site_name" content="The Mathematical City"><meta property="og:title" content="The Verified Proofs"><meta property="og:description" content="{e(D)}"><meta property="og:url" content="{B}verified-proofs/"><meta property="og:image" content="{B}assets/share/{rec['card']}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="The Verified Proofs · Spectral Folio card"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{B}assets/share/{rec['card']}"><meta name="twitter:image:alt" content="The Verified Proofs · Spectral Folio card">
<link rel="apple-touch-icon" sizes="180x180" href="app-icon/index-180.png">
<link rel="manifest" href="app-icon/index.webmanifest">
<meta name="apple-mobile-web-app-title" content="Proofs">
<style>@import url('https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400..600&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500&display=swap');
:root{{color-scheme:light;--bg:#f6f4ed;--panel:#eeeee5;--ink:#152727;--muted:#344c48;--line:#d5dcd2;--cyan:#07605c;--gold:#8c471c}}*{{box-sizing:border-box}}html{{scroll-behavior:smooth}}body{{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 'IBM Plex Sans',system-ui,sans-serif}}main{{max-width:1050px;margin:auto;padding:30px clamp(18px,5vw,55px) 90px}}small{{font:12px 'IBM Plex Mono',monospace;color:var(--cyan);letter-spacing:.1em;text-transform:uppercase}}h1{{font-size:clamp(42px,8vw,84px);line-height:1.05;margin:14px 0 18px}}h2{{font-size:clamp(28px,4.4vw,42px);line-height:1.12;margin:4px 0 6px}}h3{{font-size:clamp(20px,2.6vw,25px);line-height:1.2;margin:0 0 4px}}a{{color:var(--cyan)}}.lead{{font-size:clamp(17px,2.2vw,20px);max-width:760px;color:var(--muted)}}.facts{{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:26px 0}}.fact{{border:1px solid var(--line);background:var(--panel);padding:14px 16px;border-radius:8px}}.fact b{{display:block;font:400 34px/1.15 'Newsreader',Georgia,serif;color:var(--gold)}}.fact span{{font:12px 'IBM Plex Mono',monospace;color:var(--muted)}}nav{{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0}}nav a{{border:1px solid var(--line);border-radius:6px;padding:8px 12px;text-decoration:none;font-size:14px}}#q{{width:100%;padding:13px 15px;border:1px solid #a2afa9;border-radius:6px;background:#fff;color:var(--ink);font-size:16px}}section{{padding:34px 0 6px;border-top:1px solid var(--line);margin-top:26px}}.fm{{font:15px/1.7 'IBM Plex Mono',monospace;color:var(--muted);margin:0 0 14px;overflow-wrap:anywhere}}article{{display:grid;grid-template-columns:52px minmax(0,1fr);gap:4px 10px;padding:18px 0;border-top:1px solid var(--line)}}article[hidden],section[hidden]{{display:none}}.n{{font:13px/1.9 'IBM Plex Mono',monospace;color:var(--gold)}}.st{{margin:0 0 9px;color:var(--muted)}}.pvs,.sf{{margin:0 0 7px;display:flex;flex-wrap:wrap;gap:7px}}.pv{{display:inline-flex;gap:8px;align-items:baseline;border:1px solid var(--cyan);border-radius:5px;padding:5px 10px;text-decoration:none;font:500 13px 'IBM Plex Mono',monospace}}.pv i{{font-style:normal;font-weight:400;color:var(--muted)}}.pv.v{{border-color:var(--gold);color:var(--gold)}}.sf{{gap:4px 16px;font-size:15px}}.sf a{{padding:4px 0}}details{{font-size:14px;color:var(--muted)}}summary{{cursor:pointer;padding:4px 0}}details p{{margin:6px 0}}code{{display:inline-block;font:12px/1.5 'IBM Plex Mono',monospace;background:var(--panel);padding:1px 6px;border-radius:4px;margin:2px 1px;overflow-wrap:anywhere;color:var(--ink)}}footer{{border-top:1px solid var(--line);margin-top:34px;padding-top:20px;color:var(--muted);font-size:15px}}@media(max-width:560px){{article{{grid-template-columns:1fr}}.n{{line-height:1.2}}}}@media print{{#q,nav,details{{display:none}}article{{break-inside:avoid}}}}</style>
<link rel="stylesheet" href="../spectral-folio.css"></head><body>
<div class="sf-imprint"><span>Nicholas Kouns</span><a href="{B}E47-Kartekeya/interfaces/spectral-folio/">App Collection ↗</a></div>
<main><header><small>Mathematical City · Formal Library · {date}</small><h1>The Verified Proofs</h1>
<p class="lead">Every work below was compiled from its public source on {date} and accepted by the proof kernel named beside it. Each title opens onto its source, its named results and the pages where the mathematics lives.</p>
<div class="facts"><div class="fact"><b>{i}</b><span>works</span></div><div class="fact"><b>{L}</b><span>in Lean 4</span></div><div class="fact"><b>{C}</b><span>in Coq</span></div><div class="fact"><b>{both}</b><span>proved in both</span></div><div class="fact"><b>{thm:,}</b><span>named results</span></div></div>
<nav aria-label="Sections">{nav}</nav><label for="q"><small>Find a proof</small></label><input id="q" type="search" placeholder="Heron, projector, commutant…" autocomplete="off"></header>
{body}<footer><p>Compiled with Lean {rec['lean']} (Mathlib v4.35.0 where imported) and Coq {rec['coq']}. “Native” marks a file that also uses Lean’s compiled evaluator. <a href="{e(run)}">The GitHub run</a> · <a href="./receipts.json">Receipts, with the checksum of every file</a> · <a href="{B}Identity/proof/lean-coq/browser.html">Proof browser</a> · <a href="{B}formal-proof-atlas/">Formal Proof Atlas</a> · <a href="{B}Identity/proof/lean-coq/">When Mathematics Becomes Machine-Checked Proof</a></p><p>The proof files are open under the <a href="https://github.com/nicholaskouns-create/Identity/blob/main/LICENSE-PROOFS">Apache License 2.0</a>. Use them, share them and build on them.</p><p>Nicholas Shane Kouns, DO · AIMS Research Institute</p></footer></main>
<script>const q=document.getElementById('q');q.addEventListener('input',()=>{{const t=q.value.toLowerCase().trim();document.querySelectorAll('section').forEach(s=>{{let k=0;s.querySelectorAll('article').forEach(a=>{{const y=a.dataset.q.includes(t);a.hidden=!y;k+=y}});s.hidden=!k}})}});</script>
</body></html>'''
out.mkdir(exist_ok=True,parents=True); sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'scripts')); from proof_path import put; (out/'index.html').write_text(put(P,'proofs')); print(i,'works',L,C,both,thm,'missing',miss)
