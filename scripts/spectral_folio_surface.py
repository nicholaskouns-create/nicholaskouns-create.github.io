#!/usr/bin/env python3
"""Spectral Folio across a whole GitHub Pages site: one card and one imprint on every served page.
No network. Original images are never modified or deleted.

  python scripts/spectral_folio_surface.py --root . --base https://nicholaskouns-create.github.io/ --jekyll
  python scripts/spectral_folio_surface.py --root ../Time --base https://nicholaskouns-create.github.io/Time/

For each served HTML page (a document with a <title>):
  card     og:image becomes a Spectral Folio card in <assets>/sf-*.png, unless it already is one or the
           page is named with --keep (a bespoke card already drawn in the folio). A replaced card gets
           a fresh sf-v4-* name so social caches fetch it again. The og and twitter tags are made to
           agree: absolute PNG URL, 1200 x 630, alt text, summary_large_image.
  imprint  the Spectral Folio imprint opens the body unless it is already there. Pages that are shown
           inside frames (--framed) carry a one-line guard that removes it when framed. Pages without
           spectral-folio.css receive the imprint's own small style block.
Card text: og:title (else <title>) without bare site-name segments; the page description, or the
page's first substantial paragraph when the description only repeats the title. --texts names a
JSON file {"path": ["title", "description"]} of reviewed overrides.
"""
import argparse, hashlib, html, json, os, re, subprocess, sys
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit
sys.path.insert(0, str(Path(__file__).resolve().parent))
from spectral_folio_card import share_card

IMPRINT = ('<div class="sf-imprint"><span>Nicholas Kouns</span>'
           '<a href="https://nicholaskouns-create.github.io/E47-Kartekeya/interfaces/spectral-folio/">'
           'App Collection ↗</a></div>')
GUARD = '<script>if(self!==top)document.currentScript.previousElementSibling.remove()</script>'
STYLE = ('<style>.sf-imprint{box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;'
         'gap:12px;flex-wrap:wrap;width:min(1180px,calc(100% - 36px));margin:0 auto;padding:19px 0 12px;'
         'border-bottom:1px solid currentColor;position:relative;color:inherit;text-transform:none;'
         'font:italic 22px/1.2 Georgia,"Times New Roman",serif;letter-spacing:-.025em}'
         '.sf-imprint a{margin:0;padding:0;border:0;background:none;color:inherit;text-decoration:none;'
         'text-transform:none;font:12px/1.5 ui-monospace,"SFMono-Regular",Consolas,monospace;letter-spacing:.045em}'
         '.sf-imprint a:hover{text-decoration:underline}'
         '@media(max-width:460px){.sf-imprint{font-size:19px}.sf-imprint a{font-size:11px}}' + '{clearance}</style>')
# A fixed top-right City badge (ARCADE) sits where the imprint's link would be: leave it room.
CLEARANCE = ('body:has(>a[style*="position:fixed"][style*="right:12px"][style*="top:12px"]) .sf-imprint'
             '{padding-right:max(0px,calc(90px - (100vw - min(1180px,100vw - 36px))/2))}')
STYLE = STYLE.replace('{clearance}', CLEARANCE)
# A fixed evidence-class badge or claim-contract box at the top would sit on the imprint: the imprint's
# text starts just below whichever of them it meets (padding, so no margin collapse), measured in the
# page after load and again whenever a badge or the window changes size.
BADGE_FIT = ('<script>addEventListener("DOMContentLoaded",function(){var i=document.querySelector(".sf-imprint");'
             'if(!i)return;function f(){i.style.paddingTop="";var t=i.getBoundingClientRect(),y=t.top+scrollY,'
             'n=parseFloat(getComputedStyle(i).paddingTop)||0,p=n;'
             'document.querySelectorAll("[data-evidence-class],[data-e2-contract]").forEach(function(b){'
             'if(getComputedStyle(b).position!=="fixed")return;var r=b.getBoundingClientRect();'
             'if(r.width&&r.right>t.left&&r.left<t.right)n=Math.max(n,r.bottom+6-y)});'
             'if(n>p)i.style.paddingTop=n+"px"}f();addEventListener("load",f);addEventListener("resize",f);'
             'if(window.ResizeObserver){var o=new ResizeObserver(f);'
             'document.querySelectorAll("[data-evidence-class],[data-e2-contract]").forEach(function(b){o.observe(b)})}})</script>')
CSS_BLOCK = ('\n/* Spectral Folio imprint (sf-imprint) */\n@media screen {\n  ' +
             STYLE[len('<style>'):-len('</style>')].replace('}', '}\n  ').rstrip() + '\n}\n')
BRANDS = {'mathematical city', 'the mathematical city', 'aims research institute', 'aims',
          'nicholas kouns', 'nicholas shane kouns'}
SKIP_DIRS = {'.git', '.github', 'node_modules'}


def attrs(tag):
    return {m.group(1).lower(): html.unescape(m.group(3))
            for m in re.finditer(r'([\w:-]+)\s*=\s*(["\'])(.*?)\2', tag, re.S)}


def meta(s, key):
    for tag in re.findall(r'<meta\b[^>]*>', s, re.I):
        a = attrs(tag)
        if (a.get('property') or a.get('name') or '').lower() == key:
            return a.get('content', '')
    return ''


def set_meta(s, key, value, kind):
    """Replace the content of the first <meta> named key, or report that there is none."""
    pat = (r'(<meta\b[^>]*\b(?:name|property)\s*=\s*["\']' + re.escape(key) +
           r'["\'][^>]*\bcontent\s*=\s*)(["\'])(.*?)\2')
    new, n = re.subn(pat, lambda m: m.group(1) + m.group(2) + html.escape(value, quote=True) + m.group(2),
                     s, count=1, flags=re.I | re.S)
    if n:
        return new, None
    # content= may precede the name/property attribute
    pat2 = (r'(<meta\b[^>]*\bcontent\s*=\s*)(["\'])(.*?)\2([^>]*\b(?:name|property)\s*=\s*["\']' +
            re.escape(key) + r'["\'])')
    new, n = re.subn(pat2, lambda m: m.group(1) + m.group(2) + html.escape(value, quote=True) + m.group(2) + m.group(4),
                     s, count=1, flags=re.I | re.S)
    if n:
        return new, None
    return s, '<meta %s="%s" content="%s">' % (kind, key, html.escape(value, quote=True))


def clean_title(t):
    parts = re.split(r'(\s+[|·—–]\s+)', t.strip())
    keep, sep = [], ''
    for i, p in enumerate(parts):
        if i % 2:
            sep = p
            continue
        if p.strip().lower() in BRANDS:
            continue
        keep.append((sep if keep else '') + p)
    return (''.join(keep).strip() or t.strip()).replace(' | ', ' · ')


def text_of(fragment):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', fragment))).strip()


def lede(s):
    body = re.search(r'<main\b.*?</main>', s, re.I | re.S) or re.search(r'<body\b.*', s, re.I | re.S)
    scope = re.sub(r'<(script|style|nav|header|footer)\b.*?</\1>', ' ', body.group(0) if body else s, flags=re.I | re.S)
    for p in re.findall(r'<p\b[^>]*>(.*?)</p>', scope, re.I | re.S):
        t = text_of(p)
        if len(t) >= 50:
            m = re.match(r'(.{40,220}?[.!?])(\s|$)', t)
            return (m.group(1) if m else t[:220].rsplit(' ', 1)[0] + '…').strip()
    return ''


HEAD_ITEM = re.compile(r'\s*(?:<!doctype[^>]*>|<!--.*?-->|<html\b[^>]*>|<head\b[^>]*>|</head\s*>|'
                       r'<(?:meta|link|base)\b[^>]*>|<(title|style|script|noscript|template)\b[^>]*>.*?</\1\s*>)',
                       re.I | re.S)


def body_start(s):
    """Offset where body content begins: after <body>, or where an implied body opens."""
    m = re.search(r'<body\b[^>]*>', s, re.I)
    if m:
        # A site-wide announcement strip stays above the imprint, as on the Quantum Clock.
        banner = re.match(r'\s*<!--[^>]*BANNER\s*-->\s*<div role="note"[^>]*>.*?</div>', s[m.end():], re.S)
        return m.end() + banner.end() if banner else m.end()
    i = 0
    while True:
        m = HEAD_ITEM.match(s, i)
        if not m:
            break
        i = m.end()
    while i < len(s) and s[i].isspace():
        i += 1
    return i


def csp_allows_inline(s, kind):
    """False when a <meta> Content-Security-Policy forbids inline style or script (kind: 'style' or 'script')."""
    m = re.search(r'<meta\b[^>]*http-equiv\s*=\s*["\']content-security-policy["\'][^>]*>', s, re.I)
    if not m:
        return True
    policy = attrs(m.group(0)).get('content', '')
    rules = {d.split()[0].lower(): d for d in (x.strip() for x in policy.split(';')) if d}
    rule = rules.get(kind + '-src') or rules.get('default-src')
    return rule is None or "'unsafe-inline'" in rule


def served(root, jekyll):
    files = subprocess.check_output(['git', '-C', str(root), 'ls-files', '-z', '--', '*.html', '*.htm'],
                                    ).decode().split('\0')
    for f in files:
        if not f:
            continue
        p = (root / f).resolve()
        if not p.is_relative_to(root):
            continue
        rel = p.relative_to(root)
        if any(x in SKIP_DIRS for x in rel.parts):
            continue
        if jekyll and any(x.startswith(('_', '.')) for x in rel.parts):
            continue
        yield p, rel.as_posix()


MD_TITLE = re.compile(r'\A\s*(?:#{1,3}\s+(.*?)(?:\s+#{1,3})?|(.*)\r?\n[-=]+\s*)$', re.M)


def strip_md(t):
    t = re.sub(r'!\[[^\]]*\]\([^)]*\)', '', t)
    t = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', t)
    t = re.sub(r'<[^>]+>', '', t)
    return re.sub(r'\s+', ' ', re.sub(r'(\*\*|__|`|(?<!\w)[*_](?!\s))', '', t)).strip()


def md_lede(body):
    for block in re.split(r'\n\s*\n', body):
        b = block.strip()
        if not b or re.match(r'(#|>|[-*+]\s|\d+[.)]\s|\||```|~~~|<|\$\$|!\[|---)', b):
            continue
        t = re.sub(r'\(\s*\)', '', strip_md(b)).strip()
        letters = sum(c.isalpha() for c in t) / max(1, len(t))
        if (len(t) < 40 or 'http' in t or letters < .6 or (t.count('·') >= 2 and len(t) < 160) or
                re.match(r'(author|date|live|canonical|status|formalism|version|updated|source|repository|'
                         r'license|deployment record|research author|published|record|operation|original package|'
                         r'attribution)\b', t, re.I)):
            continue
        m = re.match(r'(.{40,220}?[.!?])(\s|$)', t)
        return (m.group(1) if m else t[:220].rsplit(' ', 1)[0] + '…').strip()
    return ''


def jekyll_markdown(root, base, asset_url, assets, texts, dry_run, exclude=()):
    """Cards for the Markdown pages Jekyll renders: per-path image defaults in _config.yml."""
    import yaml
    cfg_path = root / '_config.yml'
    cfg = yaml.safe_load(cfg_path.read_text('utf-8')) if cfg_path.exists() else {}
    cfg = cfg or {}
    if set(cfg) - {'defaults'}:
        raise SystemExit('_config.yml holds keys beyond defaults; edit it by hand: %s' % sorted(set(cfg) - {'defaults'}))
    old = {d['scope']['path']: d.get('values', {}) for d in cfg.get('defaults', []) if d.get('scope', {}).get('path')}
    files = subprocess.check_output(['git', '-C', str(root), 'ls-files', '-z', '--', '*.md', '*.markdown']).decode().split('\0')
    files = [f for f in files if f and not any(x.startswith(('_', '.')) for x in f.split('/'))
             and not f.startswith(('node_modules/', 'vendor/') + tuple(exclude))]
    # Site-relative: Jekyll's absolute_url adds the project site's baseurl itself.
    local_path = '/' + asset_url[len(base):] if asset_url.startswith(base) else urlsplit(asset_url).path
    entries, made = [], []
    for rel in sorted(files):
        text = (root / rel).read_text('utf-8')
        fm, body = {}, text
        if text.startswith('---'):
            end = text.find('\n---', 3)
            fm, body = (yaml.safe_load(text[3:end]) or {}), text[end + 4:]
        m = MD_TITLE.match(body)
        h1 = re.search(r'^#\s+(.+?)\s*#*\s*$', body, re.M)
        title, desc = texts.get(rel, (None, None))
        title = title or fm.get('title') or (strip_md(m.group(1) or m.group(2)) if m else '') or \
            (strip_md(h1.group(1)) if h1 else Path(rel).stem.replace('_', ' '))
        desc = desc or fm.get('description') or old.get(rel, {}).get('description') or md_lede(body)
        name = 'sf-v4-' + hashlib.sha256(rel.encode()).hexdigest()[:20] + '.png'
        if not dry_run:
            assets.mkdir(parents=True, exist_ok=True)
            share_card(assets / name, title, desc)
        values = {k: v for k, v in old.get(rel, {}).items() if k not in ('image', 'description')}
        values['image'] = {'path': local_path + name, 'width': 1200, 'height': 630,
                           'alt': title + ' · Spectral Folio schematic'}
        if desc and not fm.get('description'):
            values['description'] = desc
        entries.append((rel, values))
        made.append((rel, name, title, desc))
    for path, values in old.items():
        if path not in files:
            entries.append((path, values))
    q = lambda v: json.dumps(v, ensure_ascii=False) if isinstance(v, str) else str(v)
    out = ['# Link-share cards for Markdown pages that GitHub Pages renders: Spectral Folio cards,',
           '# generated by scripts/spectral_folio_surface.py --markdown from each page\'s own text.',
           'defaults:']
    for path, values in entries:
        out += ['  - scope:', '      path: %s' % q(path), '    values:']
        for k, v in values.items():
            if isinstance(v, dict):
                out.append('      %s:' % k)
                out += ['        %s: %s' % (kk, q(vv)) for kk, vv in v.items()]
            else:
                out.append('      %s: %s' % (k, q(v)))
    if not dry_run:
        cfg_path.write_text('\n'.join(out) + '\n', encoding='utf-8')
    return made


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--base', required=True)
    ap.add_argument('--assets', help='directory for cards (default <root>/assets/share)')
    ap.add_argument('--asset-url', help='public URL of that directory (default derived from --base)')
    ap.add_argument('--jekyll', action='store_true', help='skip paths Jekyll does not publish')
    ap.add_argument('--keep', nargs='*', default=[], help='pages whose bespoke folio card stays')
    ap.add_argument('--framed', nargs='*', default=[], help='pages that are shown inside frames')
    ap.add_argument('--no-imprint', nargs='*', default=[], help='pages that keep no imprint')
    ap.add_argument('--texts', help='JSON overrides {"path": ["title", "description"]}')
    ap.add_argument('--css', nargs='*', default=[], help="site stylesheets that must carry the imprint's rules")
    ap.add_argument('--markdown', action='store_true', help='also card the Markdown pages Jekyll renders')
    ap.add_argument('--md-exclude', nargs='*', default=[], help='path prefixes of third-party Markdown that gets no card')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    root = Path(a.root).resolve()
    base = a.base.rstrip('/') + '/'
    assets = Path(a.assets).resolve() if a.assets else root / 'assets' / 'share'
    asset_url = (a.asset_url.rstrip('/') + '/' if a.asset_url else
                 base + quote(os.path.relpath(assets, root).replace(os.sep, '/'), safe='/') + '/')
    texts = json.loads(Path(a.texts).read_text('utf-8')) if a.texts else {}
    report = {'cards': [], 'kept': [], 'imprints': [], 'fragments': []}
    for css in a.css:
        c = Path(css).read_text('utf-8')
        if '.sf-imprint' not in c:
            c += CSS_BLOCK
        elif 'calc(90px - (100vw' not in c:
            c += '\n@media screen {\n  ' + CLEARANCE + '\n}\n'
        if not a.dry_run and c != Path(css).read_text('utf-8'):
            Path(css).write_text(c, encoding='utf-8')
            print('CSS', css)
    for path, rel in served(root, a.jekyll):
        try:
            s = path.read_text('utf-8')
        except UnicodeError:
            report['fragments'].append(rel)
            continue
        tm = re.search(r'<title\b[^>]*>(.*?)</title\s*>', s, re.I | re.S)
        if not tm or not re.search(r'<!doctype\s+html|<html\b|<head\b', s, re.I):
            report['fragments'].append(rel)
            continue
        old = s
        title = text_of(tm.group(1)) or path.stem
        image = meta(s, 'og:image')
        is_card = bool(re.search(r'/sf-[^/?#]*\.png$', urlsplit(image).path)) and image.startswith(asset_url)
        if is_card:
            is_card = (assets / unquote(urlsplit(image).path.rsplit('/', 1)[1])).is_file()
        tags = []
        if rel in a.keep:
            report['kept'].append(rel)
        elif is_card:
            # Already a folio card: only make its tags agree.
            alt = meta(s, 'og:image:alt') or clean_title(meta(s, 'og:title') or title) + ' · Spectral Folio schematic'
            for key, val, kind in (('twitter:image', image, 'name'), ('og:image:type', 'image/png', 'property'),
                                   ('og:image:width', '1200', 'property'), ('og:image:height', '630', 'property'),
                                   ('og:image:alt', alt, 'property'), ('twitter:image:alt', alt, 'name'),
                                   ('twitter:card', 'summary_large_image', 'name')):
                if key.endswith(':alt') and meta(s, key):
                    continue
                s, missing = set_meta(s, key, val, kind)
                if missing:
                    tags.append(missing)
            if meta(s, 'og:image:secure_url'):
                s, _ = set_meta(s, 'og:image:secure_url', image, 'property')
        else:
            ctitle, cdesc = texts.get(rel, (None, None))
            if ctitle is None:
                ctitle = clean_title(meta(s, 'og:title') or title)
            if cdesc is None:
                d = (meta(s, 'description') or meta(s, 'og:description')).strip()
                generic = (not d) or d.startswith(title) and 'AIMS Research Institute' in d
                cdesc = lede(s) if generic else d
            name = 'sf-v4-' + hashlib.sha256(rel.encode()).hexdigest()[:20] + '.png'
            url = asset_url + name
            if not a.dry_run:
                assets.mkdir(parents=True, exist_ok=True)
                share_card(assets / name, ctitle, cdesc)
            alt = ctitle + ' · Spectral Folio schematic'
            for key, val, kind in (('og:image', url, 'property'), ('twitter:image', url, 'name'),
                                   ('og:image:type', 'image/png', 'property'),
                                   ('og:image:width', '1200', 'property'), ('og:image:height', '630', 'property'),
                                   ('og:image:alt', alt, 'property'), ('twitter:image:alt', alt, 'name'),
                                   ('twitter:card', 'summary_large_image', 'name')):
                s, missing = set_meta(s, key, val, kind)
                if missing:
                    tags.append(missing)
            if meta(s, 'og:image:secure_url'):
                s, _ = set_meta(s, 'og:image:secure_url', url, 'property')
            d0 = (meta(s, 'og:description') or '').strip()
            if cdesc and (not d0 or (d0.startswith(title) and 'AIMS Research Institute' in d0)):
                s, miss = set_meta(s, 'og:description', cdesc, 'property')
                if miss:
                    tags.append(miss)
                if meta(s, 'twitter:description'):
                    s, _ = set_meta(s, 'twitter:description', cdesc, 'name')
            if not meta(s, 'og:title'):
                tags.append('<meta property="og:title" content="%s">' % html.escape(ctitle, quote=True))
            report['cards'].append((rel, name, ctitle, cdesc))
        if tags:
            head_end = re.search(r'</head\s*>', s, re.I)
            at = head_end.start() if head_end else tm.end()
            s = s[:at] + '<!-- Spectral Folio share card -->\n' + '\n'.join(tags) + '\n' + s[at:]
        if 'class="sf-imprint"' not in s and rel not in a.no_imprint:
            scripts_ok = csp_allows_inline(s, 'script')
            block = IMPRINT + (GUARD if rel in a.framed and scripts_ok else '')
            if scripts_ok and re.search(r'data-(?:evidence-class|e2-contract)\b[^>]*position\s*:\s*fixed', s):
                block += BADGE_FIT
            if not re.search(r'<link\b[^>]*spectral-folio\.css', s, re.I):
                if csp_allows_inline(s, 'style'):
                    block = STYLE + block
                else:
                    # The page's policy admits only same-origin style sheets: link the imprint's own.
                    css_file = assets / 'sf-imprint.css'
                    if not a.dry_run and not css_file.exists():
                        assets.mkdir(parents=True, exist_ok=True)
                        css_file.write_text(STYLE[len('<style>'):-len('</style>')] + '\n', encoding='utf-8')
                    href = os.path.relpath(css_file, path.parent).replace(os.sep, '/')
                    head_end = re.search(r'</head\s*>', s, re.I)
                    link = '<link rel="stylesheet" href="%s">\n' % href
                    if head_end:
                        s = s[:head_end.start()] + link + s[head_end.start():]
            at = body_start(s)  # after any link added to the head above
            s = s[:at] + ('\n' if s[at - 1:at] == '>' and re.search(r'<body\b', s, re.I) else '') + block + '\n' + s[at:]
            report['imprints'].append(rel)
        if s != old and not a.dry_run:
            path.write_text(s, encoding='utf-8')
    print('cards made: %d · kept: %d · imprints added: %d · fragments skipped: %d' %
          (len(report['cards']), len(report['kept']), len(report['imprints']), len(report['fragments'])))
    for rel, name, t, d in report['cards']:
        print('CARD', rel, '→', name, '|', t, '|', d[:90])
    for rel in report['kept']:
        print('KEEP', rel)
    for rel in report['fragments']:
        print('FRAGMENT', rel)
    if a.markdown:
        made = jekyll_markdown(root, base, asset_url, assets, texts, a.dry_run, a.md_exclude)
        print('markdown cards: %d' % len(made))
        for rel, name, t, d in made:
            print('MD', rel, '→', name, '|', t, '|', d[:90])


if __name__ == '__main__':
    main()
