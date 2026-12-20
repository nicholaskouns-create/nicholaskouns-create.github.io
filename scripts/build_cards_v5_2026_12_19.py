#!/usr/bin/env python3
"""Render the v5 Spectral Folio cards of 19 December 2026 with the unmodified v5 renderer.

    python scripts/build_cards_v5_2026_12_19.py OUT_DIR [key ...]

Reads the reviewed text in scripts/spectral_folio_texts/cards-v5-2026-12-19.json and writes each
card to OUT_DIR/<repo>/<folder>/<file>, ready to copy into its repository. The three panel drawings
are new, so they are registered here rather than added to spectral_folio_card_v5.py. All three are
schematic, and their foot or sub line says so.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import spectral_folio_card_v5 as sf  # noqa: E402
from PIL import Image  # noqa: E402

TEXTS = HERE / 'spectral_folio_texts' / 'cards-v5-2026-12-19.json'
CX, CY = sf.CX, sf.CY

# Emmerich pp. 9-10 as two facing pages of text lines, not a facsimile. The lines are placed from
# the wording in texts/passio-minor/collation/emmerich-chapter-15.md (Kiliani), at about 52
# characters to a line: on p. 9 the chapter opens after '...statim sanitatem receperunt.' and runs
# to the end of the text block, with call 39 after 'autem'; p. 9 n. 39 closes that page's long
# apparatus. On p. 10 the sentence fills four lines, with calls 1-4 after 'praecepto', 'Bonifacio',
# 'episcopo' and 'feliciter', and the apparatus gives eight readings under the four notes.
PAGE_W, PAGE_H, PAGE_TOP = 144, 318, 100
PAGES = {
    '9': dict(x=CX - 152, text=16, chapter=[(14, 0.56, 1.0), (15, 0.0, 0.62)], calls=[(14, 0.90)],
              apparatus=7, tied=[6]),
    '10': dict(x=CX + 8, text=4, chapter=[(0, 0.0, 1.0), (1, 0.0, 1.0), (2, 0.0, 1.0), (3, 0.0, 0.85)],
               calls=[(0, 0.23), (0, 0.92), (2, 0.06), (3, 0.85)], apparatus=None, tied=None),
}
LINE, APP_LINE, MARGIN = 13, 9, 14


def _seg(cr, x0, x1, y, col, w, a=1.0):
    cr.move_to(x0, y); cr.line_to(x1, y); sf.stroke(cr, col, w, a)


def emmerich_pages(cr, L):
    groups = L['apparatus_p10']
    for num, p in PAGES.items():
        x, top, bottom = p['x'], PAGE_TOP, PAGE_TOP + PAGE_H
        cr.rectangle(x + .5, top + .5, PAGE_W, PAGE_H)
        cr.set_source_rgba(*sf.rgb(sf.PAPER, .035)); cr.fill_preserve(); sf.stroke(cr, sf.SOFT, 1.2)
        x0, x1 = x + MARGIN, x + PAGE_W - MARGIN
        span = x1 - x0
        chapter = {i: (a, b) for i, a, b in p['chapter']}
        for i in range(p['text']):
            y = top + 22 + i * LINE
            a, b = chapter.get(i, (None, None))
            end = 0.62 if (i == p['text'] - 1 and a is None) else 1.0
            if a is None:
                _seg(cr, x0, x0 + span * end, y, sf.DIM, 2.2, .95)
                continue
            if a > 0:
                _seg(cr, x0, x0 + span * (a - 0.03), y, sf.DIM, 2.2, .95)
            _seg(cr, x0 + span * a, x0 + span * b, y, sf.MINT, 2.4)
        # apparatus at the foot of the page, under a short rule
        if num == '9':
            rows = [(k, k in p['tied']) for k in range(p['apparatus'])]
            heads = {p['tied'][0]: 0}
        else:
            rows, heads, k = [], {}, 0
            for g, n in enumerate(groups):
                heads[k] = g
                rows += [(k + j, True) for j in range(n)]
                k += n
        app_top = bottom - 16 - (len(rows) - 1) * APP_LINE
        _seg(cr, x0, x0 + span * .36, app_top - 13, sf.SOFT, 1, .8)
        targets = []
        for k, tied in rows:
            y = app_top + k * APP_LINE
            start = x0 + (9 if k in heads else 0)
            _seg(cr, start, x0 + span * (0.92 if k % 3 else 0.7), y, sf.SOFT if tied else sf.DIM, 1.4, .9 if tied else .8)
            if k in heads:
                sf.dot(cr, x0 + 2.5, y, 2.8, sf.APRICOT)
                targets.append((x0 + 2.5, y))
        # each note call, raised like a superscript, tied to its first apparatus line
        for (i, f), (tx, ty) in zip(p['calls'], targets):
            cx, cy = x0 + span * f, top + 22 + i * LINE - 6
            cr.move_to(cx, cy + 3)
            cr.curve_to(cx, cy + 60, tx + 30, ty - 40, tx + 5, ty - 2)
            sf.stroke(cr, sf.APRICOT, 1, .45)
            sf.dot(cr, cx, cy, 3.2, sf.APRICOT)


# Linguae: one invocation, one strand per language in the page's order, coloured by script.
# Hebrew and Syriac share apricot (the page notes their terms are cognate); Syriac is dashed to
# keep the two apart. Greek is ivory; the five Latin-script languages are mint.
SCRIPT = {'latin': (sf.MINT, None), 'hebrew': (sf.APRICOT, None), 'syriac': (sf.APRICOT, [6, 4]),
          'greek': (sf.PAPER, None)}
SRC = (CX - 148, CY - 2)
def _end(k):
    return CX + 52, CY - 147 + k * 42


def linguae_strands(cr, L):
    for k, (_, script) in enumerate(L['languages']):
        col, dash = SCRIPT[script]
        ex, ey = _end(k)
        cr.move_to(*SRC)
        cr.curve_to(SRC[0] + 96, SRC[1], ex - 104, ey, ex, ey)
        if dash: cr.set_dash(dash)
        sf.stroke(cr, col, 2.2, .95); cr.set_dash([])
        sf.dot(cr, ex, ey, 5.5, col)
    sf.dot(cr, *SRC, 12, sf.TEAL)
    cr.arc(*SRC, 11, 0, 6.2832); sf.stroke(cr, sf.APRICOT, 2)
    sf.dot(cr, *SRC, 5.5, sf.PAPER)


# InvariFold II: one dot per carrier dimension, in rows by l (dimensions 1, 9, 25, 28, 27, 22, 13,
# the eigenspaces of the page's Casimir C, eigenvalues l(l+1)); the page's projector P keeps
# eigenvalues 6 and 30, so the l = 2 and l = 5 rows, 47 dots, are lit. Below, a 20-residue chain
# drawn as a schematic meander, with dashed contacts for the interaction weights the feedback
# changes. Not a computed structure.
ROW0, ROW_GAP, DOT_GAP, ROW_CX = CY - 178, 15, 10, CX + 12
def _chain(n):
    s, xa, pts = 32, CX - 96, []
    rows = [(300, 7, 1), (354, 7, -1), (408, n - 16, 1)]
    for r, (y, m, d) in enumerate(rows):
        xs = [xa + k * s for k in range(m)] if d > 0 else [xa + (6 - k) * s for k in range(m)]
        pts += [(x, y) for x in xs]
        if r < 2:
            pts.append((xa + 6 * s + 22, y + 27) if d > 0 else (xa - 22, y + 27))
    return pts


def invarifold_sectors(cr, L):
    for r, (l, n) in enumerate(L['sectors']):
        y = ROW0 + r * ROW_GAP
        lit = l in L['protected']
        x0 = ROW_CX - (n - 1) * DOT_GAP / 2
        for j in range(n):
            sf.dot(cr, x0 + j * DOT_GAP, y, 3.3 if lit else 2.5, sf.MINT if lit else sf.SOFT, 1 if lit else .5)
    # the protected component feeds the residue weights
    ax, ay0, ay1 = ROW_CX, ROW0 + 7 * ROW_GAP + 4, 276
    cr.move_to(ax, ay0); cr.line_to(ax, ay1); sf.stroke(cr, sf.SOFT, 1.5)
    cr.move_to(ax - 5, ay1 - 7); cr.line_to(ax, ay1); cr.line_to(ax + 5, ay1 - 7); sf.stroke(cr, sf.SOFT, 1.5)
    pts = _chain(L['residues'])
    assert len(pts) == L['residues'], len(pts)
    cr.set_dash([3, 4])
    for a, b in ((1, 13), (2, 12), (3, 11), (4, 10), (5, 9), (13, 17), (12, 18)):
        cr.move_to(*pts[a]); cr.line_to(*pts[b]); sf.stroke(cr, sf.DIM, 1.2, .9)
    cr.set_dash([])
    for i, p in enumerate(pts):
        cr.line_to(*p) if i else cr.move_to(*p)
    sf.stroke(cr, sf.SOFT, 2.4)
    for i, p in enumerate(pts):
        sf.dot(cr, *p, 7, sf.PAPER if i == 0 else sf.APRICOT)


sf.MOTIFS.update(emmerich_pages=emmerich_pages, linguae_strands=linguae_strands,
                 invarifold_sectors=invarifold_sectors)
_labels = sf.panel_labels


def panel_labels(d, L):
    _labels(d, L)
    motif = L['motif']
    if motif == 'emmerich_pages':
        f = sf.F(sf.SANS, 13)
        for num, p in PAGES.items():
            t = 'p. ' + num
            sf.T(d, (p['x'] + PAGE_W / 2 - d.textlength(t, font=f) / 2, PAGE_TOP + PAGE_H + 10), t, font=f, fill=sf.SOFT)
    if motif == 'linguae_strands':
        f = sf.F(sf.SANS, 13)
        for k, (name, _) in enumerate(L['languages']):
            ex, ey = _end(k)
            sf.T(d, (ex + 14, ey - 9), name, font=f, fill=sf.SOFT)
    if motif == 'invarifold_sectors':
        f = sf.F(sf.MONO, 12)
        sf.T(d, (816, ROW0 - 31), 'ℓ', font=sf.F(sf.MATH, 17), fill=sf.SOFT)
        for r, (l, _) in enumerate(L['sectors']):
            sf.T(d, (818, ROW0 + r * ROW_GAP - 8), str(l), font=f,
                 fill=sf.MINT if l in L['protected'] else '#6f9a91')
        t = '47 of 125'
        sf.T(d, (1139 - d.textlength(t, font=f), ROW0 - 30), t, font=f, fill=sf.MINT)


sf.panel_labels = panel_labels


def main():
    out = Path(sys.argv[1])
    keys = sys.argv[2:]
    specs = json.loads(TEXTS.read_text(encoding='utf-8'))
    for key, L in specs.items():
        if key.startswith('_') or (keys and key not in keys):
            continue
        path = sf.render(key, L, out / L['repo'] / L['folder'] / L['file'])
        with Image.open(path) as im:
            assert im.size == (1200, 630) and im.mode == 'RGB', (key, im.size, im.mode)
        print(path)


if __name__ == '__main__':
    main()
