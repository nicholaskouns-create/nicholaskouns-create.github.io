/* AETHERIS · KernelOS — interface. All computation lives in core.js. */
(function () {
  'use strict';
  const Core = window.AetherisCore;
  const $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search);

  // Spectral Folio: instrument screens are deep-teal fields with mint and apricot traces.
  const COL = {
    screen: '#103b3c', paper: '#f6f4ed', mint: '#99f4cc', apricot: '#ffad68',
    grid: 'rgba(153,244,204,0.16)', text: 'rgba(246,244,237,0.8)', textDim: 'rgba(246,244,237,0.55)',
    ok: '#0f6a5f', bad: '#9b2c1c',
  };
  const MONO = 'ui-monospace, "SFMono-Regular", Consolas, monospace';

  const fmt = {
    sci(x, d = 2) {
      if (x === null || x === undefined || !Number.isFinite(x)) return '—';
      if (x === 0) return '0';
      const [m, e] = Math.abs(x).toExponential(d).split('e');
      const k = parseInt(e, 10);
      return (x < 0 ? '−' : '') + m + '×10<sup>' + (k < 0 ? '−' : '') + Math.abs(k) + '</sup>';
    },
    sciText(x, d = 2) {
      if (!Number.isFinite(x)) return '—';
      return x === 0 ? '0' : x.toExponential(d).replace('e+', 'e').replace('-', '−');
    },
    fix(x, d = 3) { return Number.isFinite(x) ? (x < 0 ? '−' : '') + Math.abs(x).toFixed(d) : '—'; },
    int(n) { return n.toLocaleString('en-US'); },
    short(h) { return h ? h.slice(0, 10) + '…' + h.slice(-6) : '—'; },
  };

  const state = {
    ready: false,
    running: query.get('pause') !== '1',
    spf: Math.max(1, Math.min(12, parseInt(query.get('spf') || '3', 10) || 3)),
    view: ['field', 'surface', 'bloch'].includes(query.get('view')) ? query.get('view') : 'field',
    spec: ['re', 'im', 'c'].includes(query.get('spec')) ? query.get('spec') : 're',
    gain: 1, scale: 0.02,
    run: new Core.Run(),
    bundle: null,
    energy: [],
    obs: null, minEig: null, lastObs: 0, lastHeavy: 0,
    trails: [[], [], []],
    excHist: [],
    driveAvg: [0, 0, 0],
    liouville: null,
    model: null, modelKey: '',
    contraction: null,
    chain: [], cert: null,
    frame: 0, ptClock: 0, lastNow: 0,
  };

  /* ───────── canvas helpers ───────── */

  function prep(canvas) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  // Stage titles share the top edge with the HTML evidence tag. Wrap at the · separators so the first
  // line clears the tag and later lines use the full width. 'E_z' is drawn with a subscript z.
  function stageTitle(ctx, w, parts) {
    const tagLeft = $('stage-tag').getBoundingClientRect().left - $('field-canvas').getBoundingClientRect().left;
    const FONT = `500 10px ${MONO}`, SUB = `500 8px ${MONO}`;
    const pieces = (s) => s.split(/(E_z)/).filter(Boolean);
    const measure = (s) => pieces(s).reduce((a, r) => {
      ctx.font = FONT;
      if (r !== 'E_z') return a + ctx.measureText(r).width;
      const e = ctx.measureText('E').width; ctx.font = SUB;
      return a + e + ctx.measureText('z').width + 1;
    }, 0);
    const room = (i) => (i === 0 ? tagLeft - 22 : w - 24);
    const lines = [];
    for (const p of parts) {
      const L = lines.length - 1;
      if (L >= 0 && measure(`${lines[L]} · ${p}`) <= room(L)) lines[L] = `${lines[L]} · ${p}`;
      else lines.push(p);
    }
    ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(246,244,237,0.72)';
    lines.forEach((line, i) => {
      let x = 12; const y = 20 + 14 * i;
      for (const r of pieces(line)) {
        ctx.font = FONT;
        if (r !== 'E_z') { ctx.fillText(r, x, y); x += ctx.measureText(r).width; continue; }
        ctx.fillText('E', x, y); x += ctx.measureText('E').width;
        ctx.font = SUB; ctx.fillText('z', x, y + 3); x += ctx.measureText('z').width + 1;
      }
    });
    ctx.font = FONT;
  }

  function mix(a, b, t) {
    const pa = a.match(/\w\w/g).map((x) => parseInt(x, 16)), pb = b.match(/\w\w/g).map((x) => parseInt(x, 16));
    return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
  }

  function buildLUT() {
    const stops = [[-1, [217, 255, 240]], [-0.62, [153, 244, 204]], [-0.26, [47, 128, 112]], [0, [16, 59, 60]], [0.26, [120, 92, 62]], [0.62, [255, 173, 104]], [1, [255, 228, 196]]];
    const lut = new Uint8ClampedArray(512 * 3);
    for (let i = 0; i < 512; i++) {
      const v = i / 511 * 2 - 1;
      let k = 0;
      while (k < stops.length - 2 && v > stops[k + 1][0]) k++;
      const [v0, c0] = stops[k], [v1, c1] = stops[k + 1];
      const t = Math.min(1, Math.max(0, (v - v0) / (v1 - v0)));
      const s = t * t * (3 - 2 * t);
      for (let c = 0; c < 3; c++) lut[i * 3 + c] = c0[c] + (c1[c] - c0[c]) * s;
    }
    return lut;
  }
  const LUT = buildLUT();

  /* ───────── field views ───────── */

  let off = null, offCtx = null, img = null;

  function updateScale() {
    const f = state.run.field, N = f.N, L = f.pml, M = f.M;
    let mx = 0;
    for (let y = 0; y < N; y++) {
      const r = (y + L) * M + L;
      for (let x = 0; x < N; x++) {
        if (Math.abs(x - f.sx) < 5 && Math.abs(y - f.sy) < 5) continue;
        const v = Math.abs(f.ez[r + x]);
        if (v > mx) mx = v;
      }
    }
    mx = Math.max(mx, 1e-6);
    state.scale = mx > state.scale ? 0.75 * state.scale + 0.25 * mx : 0.992 * state.scale + 0.008 * mx;
  }

  function drawField() {
    const canvas = $('field-canvas');
    const f = state.run.field, N = f.N, L = f.pml, M = f.M;
    if (!off || off.width !== N) {
      off = document.createElement('canvas');
      off.width = off.height = N;
      offCtx = off.getContext('2d');
      img = offCtx.createImageData(N, N);
    }
    const inv = state.gain / state.scale, data = img.data;
    for (let y = 0; y < N; y++) {
      const r = (y + L) * M + L;
      for (let x = 0; x < N; x++) {
        let v = f.ez[r + x] * inv;
        v = v > 1 ? 1 : v < -1 ? -1 : v;
        v = v < 0 ? -Math.pow(-v, 0.55) : Math.pow(v, 0.55);
        const li = ((v + 1) * 255.5) | 0, o = (y * N + x) * 4;
        data[o] = LUT[li * 3]; data[o + 1] = LUT[li * 3 + 1]; data[o + 2] = LUT[li * 3 + 2]; data[o + 3] = 255;
      }
    }
    offCtx.putImageData(img, 0, 0);
    const { ctx, w, h } = prep(canvas);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, w, h);
    const cw = w / N, ch = h / N;
    // downstream medium
    if (f.material !== 'vacuum') {
      ctx.fillStyle = 'rgba(255,173,104,0.07)';
      ctx.fillRect((f.xb + f.barrierT) * cw, 0, w - (f.xb + f.barrierT) * cw, h);
      ctx.fillStyle = 'rgba(255,173,104,0.9)';
      ctx.font = `500 10px ${MONO}`;
      ctx.fillText(Core.MATERIALS[f.material].label, (f.xb + f.barrierT) * cw + 8, 16);
    }
    // barrier
    if (f.geometry !== 'open') {
      ctx.fillStyle = 'rgba(246,244,237,0.95)';
      let y0 = -1;
      for (let y = 0; y <= N; y++) {
        const pec = y < N && f.pec[(y + L) * M + f.xb + L];
        if (pec && y0 < 0) y0 = y;
        if (!pec && y0 >= 0) { ctx.fillRect(f.xb * cw, y0 * ch, f.barrierT * cw, (y - y0) * ch); y0 = -1; }
      }
    }
    // detector line and probes
    const xd = (f.xd + 0.5) * cw;
    ctx.save();
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = 'rgba(153,244,204,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(xd, 0); ctx.lineTo(xd, h); ctx.stroke();
    ctx.restore();
    ctx.font = `600 10px ${MONO}`;
    f.probeCells().forEach(([px, py], k) => {
      const X = (px + 0.5) * cw, Y = (py + 0.5) * ch, s = 5;
      ctx.beginPath(); ctx.moveTo(X, Y - s); ctx.lineTo(X + s, Y); ctx.lineTo(X, Y + s); ctx.lineTo(X - s, Y); ctx.closePath();
      ctx.fillStyle = COL.screen; ctx.fill();
      ctx.strokeStyle = COL.apricot; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = 'rgba(255,173,104,0.95)';
      ctx.fillText('q' + k, X + 8, Y + 3.5);
    });
    // source
    const sx = (f.sx + 0.5) * cw, sy = (f.sy + 0.5) * ch;
    const pulse = (performance.now() / 900) % 1;
    ctx.strokeStyle = `rgba(153,244,204,${0.75 * (1 - pulse)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(sx, sy, 5 + 14 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = COL.mint;
    ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fill();
  }

  function drawSurface() {
    const { ctx, w, h } = prep($('field-canvas'));
    const f = state.run.field, N = f.N, L = f.pml, M = f.M;
    ctx.fillStyle = COL.screen; ctx.fillRect(0, 0, w, h);
    const inv = state.gain / state.scale;
    const stride = N > 100 ? 3 : 2;
    const pts = [];
    for (let r = 0; r < N; r += stride) {
      const t = r / (N - 1), s = 0.56 + 0.44 * t;
      const yb = h * (0.17 + 0.72 * t), amp = h * 0.08 * s;
      pts.length = 0;
      for (let x = 0; x < N; x += stride) {
        let v = f.ez[(r + L) * M + x + L] * inv;
        v = v > 1.6 ? 1.6 : v < -1.6 ? -1.6 : v;
        v = v < 0 ? -Math.pow(-v, 0.55) : Math.pow(v, 0.55);
        pts.push([w / 2 + (x / (N - 1) - 0.5) * w * 0.9 * s, yb - v * amp, v]);
      }
      ctx.beginPath();
      ctx.moveTo(pts[0][0], h);
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.lineTo(pts[pts.length - 1][0], h);
      ctx.closePath();
      ctx.fillStyle = COL.screen;
      ctx.fill();
      ctx.lineWidth = 0.6 + 0.9 * t;
      for (let i = 1; i < pts.length; i++) {
        const v = 0.5 * (pts[i - 1][2] + pts[i][2]), a = 0.25 + 0.75 * t;
        ctx.strokeStyle = v > 0.06 ? `rgba(255,173,104,${a * Math.min(1, 0.35 + v)})` : v < -0.06 ? `rgba(153,244,204,${a * Math.min(1, 0.35 - v)})` : `rgba(246,244,237,${a * 0.45})`;
        ctx.beginPath(); ctx.moveTo(pts[i - 1][0], pts[i - 1][1]); ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
      }
      if (f.geometry !== 'open' && f.pec[(r + L) * M + f.xb + L]) {
        const X = w / 2 + (f.xb / (N - 1) - 0.5) * w * 0.9 * s;
        ctx.strokeStyle = `rgba(246,244,237,${0.3 + 0.6 * t})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(X, yb); ctx.lineTo(X, yb - 7 * s); ctx.stroke();
      }
    }
    stageTitle(ctx, w, ['E_z HEIGHT FIELD', 'BARRIER MARKED IN WHITE']);
  }

  function drawBloch() {
    const { ctx, w, h } = prep($('field-canvas'));
    ctx.fillStyle = COL.screen; ctx.fillRect(0, 0, w, h);
    const obs = state.obs;
    if (!obs) return;
    const narrow = w < 480;
    const R = narrow ? Math.min(w * 0.115, h * 0.15) : Math.min(w * 0.125, h * 0.17);
    const cyS = h * (narrow ? 0.3 : 0.33);
    const centers = [[w * 0.2, cyS], [w * 0.5, cyS], [w * 0.8, cyS]];
    const az = -0.65, el = 0.32;
    const P = (cx, cy, x, y, z) => {
      const x1 = x * Math.cos(az) - y * Math.sin(az), y1 = x * Math.sin(az) + y * Math.cos(az);
      return [cx + R * x1, cy - R * (z * Math.cos(el) + y1 * Math.sin(el)), y1];
    };
    const probeY = state.run.field.probeY;
    const QCOL = [COL.mint, COL.apricot, COL.paper];
    obs.blochs.forEach((b, k) => {
      const [cx, cy] = centers[k];
      const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      g.addColorStop(0, '#1a5554'); g.addColorStop(1, '#0b2a2b');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(153,244,204,0.35)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(246,244,237,0.35)';
      for (const ring of ['eq', 'mer']) {
        ctx.beginPath();
        for (let i = 0; i <= 64; i++) {
          const th = i / 64 * Math.PI * 2;
          const p = ring === 'eq' ? P(cx, cy, Math.cos(th), Math.sin(th), 0) : P(cx, cy, Math.cos(th), 0, Math.sin(th));
          i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(246,244,237,0.28)';
      for (const [ax, ay, az2] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
        const a = P(cx, cy, -ax, -ay, -az2), c = P(cx, cy, ax, ay, az2);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
      }
      ctx.font = `500 10px ${MONO}`;
      ctx.fillStyle = COL.text;
      const top = P(cx, cy, 0, 0, 1), bot = P(cx, cy, 0, 0, -1);
      ctx.textAlign = 'center';
      ctx.fillText('|0⟩', top[0], cy - R - 6);
      ctx.fillText('|1⟩', bot[0], cy + R + 12);
      ctx.textAlign = 'left';
      const tr = state.trails[k];
      for (let i = 1; i < tr.length; i++) {
        const a = P(cx, cy, ...tr[i - 1]), c = P(cx, cy, ...tr[i]);
        ctx.strokeStyle = `rgba(153,244,204,${0.06 + 0.5 * i / tr.length})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
      }
      const tip = P(cx, cy, b[0], b[1], b[2]);
      ctx.strokeStyle = COL.mint; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
      ctx.fillStyle = COL.mint;
      ctx.beginPath(); ctx.arc(tip[0], tip[1], 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'center';
      ctx.font = `600 ${w < 480 ? 11 : 12}px ${MONO}`;
      ctx.fillStyle = QCOL[k];
      ctx.fillText(`q${k} · y = ${probeY[k].toFixed(2)}`, cx, cy + R + 26);
      ctx.font = `500 ${w < 480 ? 9.5 : 10.5}px ${MONO}`;
      ctx.fillStyle = COL.text;
      ctx.fillText(`|r| = ${Math.hypot(...b).toFixed(3)}`, cx, cy + R + 42);
      if (!narrow) ctx.fillText(`drive ${state.driveAvg[k].toFixed(4)}`, cx, cy + R + 56);
      ctx.textAlign = 'left';
    });
    // excited-state population per qubit over the recent run
    const hist = state.excHist;
    const top = h * 0.64, bottom = h - 40, left = 40, right = w - 14;
    ctx.font = `500 10px ${MONO}`; ctx.fillStyle = COL.textDim;
    ctx.fillText(`P(|1⟩) PER QUBIT · LAST ${fmt.int(hist.length * 3)} STEPS`, left, top - 12);
    ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
    for (const v of [0, 0.5, 1]) {
      const y = bottom - (bottom - top) * v;
      ctx.beginPath(); ctx.moveTo(left, y + 0.5); ctx.lineTo(right, y + 0.5); ctx.stroke();
      ctx.fillText(v.toFixed(1), 10, y + 3);
    }
    if (hist.length > 1) {
      const n = 240;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        hist.forEach((e, i) => {
          const x = left + (right - left) * (i + n - hist.length) / (n - 1), y = bottom - (bottom - top) * e[k];
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.strokeStyle = QCOL[k]; ctx.lineWidth = 1.6; ctx.stroke();
      }
      const last = hist[hist.length - 1];
      const yOf = (v) => bottom - (bottom - top) * v;
      ctx.font = `600 10.5px ${MONO}`; ctx.textAlign = 'right';
      const mirror = Math.abs(last[0] - last[2]) < 0.01;
      const labels = mirror ? [[1, 'q1'], [0, 'q0 = q2 (mirror)']] : [[0, 'q0'], [1, 'q1'], [2, 'q2']];
      for (const [k, text] of labels) { ctx.fillStyle = QCOL[k]; ctx.fillText(text, right - 2, yOf(last[k]) - 6); }
      ctx.textAlign = 'left';
    }
    stageTitle(ctx, w, ['BLOCH VECTORS', 'FRAME ROTATING AT ω']);
  }

  /* ───────── small charts ───────── */

  function drawEnergy() {
    const { ctx, w, h } = prep($('energy-chart'));
    const e = state.energy;
    if (e.length < 2) return;
    const mx = Math.max(...e) * 1.12 || 1;
    ctx.beginPath();
    e.forEach((v, i) => { const x = i / (e.length - 1) * w, y = h - 4 - (v / mx) * (h - 10); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.strokeStyle = COL.mint; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(153,244,204,0.25)'); g.addColorStop(1, 'rgba(153,244,204,0)');
    ctx.fillStyle = g; ctx.fill();
  }

  function drawScreen() {
    const { ctx, w, h } = prep($('screen-chart'));
    const f = state.run.field, N = f.N, I = f.intensity;
    let imax = 0;
    for (let y = 0; y < N; y++) imax = Math.max(imax, I[y]);
    const padB = 16, H = h - padB - 6;
    const X = (y) => (y + 0.5) / N * w, Y = (v) => 6 + H * (1 - v);
    ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, Y(0) + 0.5); ctx.lineTo(w, Y(0) + 0.5); ctx.stroke();
    for (const [a, b] of f.geometry === 'open' ? [] : f.slits) {
      ctx.fillStyle = 'rgba(246,244,237,0.08)';
      ctx.fillRect(X(a - 0.5), 6, X(b + 0.5) - X(a - 0.5), H);
    }
    const model = currentModel();
    if (model) {
      ctx.setLineDash([4, 4]); ctx.strokeStyle = COL.apricot; ctx.lineWidth = 1.4;
      ctx.beginPath(); for (let y = 0; y < N; y++) y ? ctx.lineTo(X(y), Y(model[y])) : ctx.moveTo(X(y), Y(model[y])); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (imax > 0) {
      ctx.beginPath(); for (let y = 0; y < N; y++) { const v = I[y] / imax; y ? ctx.lineTo(X(y), Y(v)) : ctx.moveTo(X(y), Y(v)); }
      ctx.strokeStyle = COL.mint; ctx.lineWidth = 1.7; ctx.stroke();
    }
    ctx.font = `500 9.5px ${MONO}`;
    f.probeY.forEach((fy, k) => {
      const x = X(Math.round(fy * N));
      ctx.fillStyle = COL.apricot;
      ctx.fillRect(x - 0.5, h - padB, 1, 5);
      ctx.fillText('q' + k, x - 6, h - 2);
    });
  }

  function currentModel() {
    const f = state.run.field;
    const key = [f.N, f.f, f.material, f.geometry, f.slitSep, f.slitWidth, f.sx, f.sy].join('|');
    if (key !== state.modelKey) { state.model = f.screenModel(); state.modelKey = key; }
    return state.model;
  }

  function drawSectors() {
    const canvas = $('sector-chart');
    const { ctx, w, h } = prep(canvas);
    const census = state.bundle && state.bundle.census;
    if (!census) return;
    const sec = census.sectors, n = sec.length;
    const padL = 6, padR = 6, padT = 42, padB = 34;
    const bw = (w - padL - padR) / n, maxD = 30;
    const xc = (i) => padL + bw * (i + 0.5);
    sec.forEach((s, i) => {
      const bh = (h - padT - padB) * s.dimension / maxD;
      const x = xc(i) - bw * 0.32, y = h - padB - bh;
      ctx.fillStyle = s.kept ? 'rgba(153,244,204,0.92)' : 'rgba(153,244,204,0.14)';
      ctx.strokeStyle = s.kept ? COL.mint : 'rgba(153,244,204,0.5)';
      ctx.lineWidth = 1;
      ctx.fillRect(x, y, bw * 0.64, bh);
      ctx.strokeRect(x + 0.5, y + 0.5, bw * 0.64 - 1, bh - 1);
      ctx.textAlign = 'center';
      ctx.fillStyle = s.kept ? COL.mint : COL.text;
      ctx.font = `600 11px ${MONO}`;
      ctx.fillText(String(s.dimension), xc(i), y - 5);
      ctx.fillStyle = s.kept ? COL.paper : COL.textDim;
      ctx.font = `500 11px ${MONO}`;
      ctx.fillText('λ=' + s.lambda, xc(i), h - padB + 14);
      ctx.fillStyle = COL.textDim;
      ctx.font = `10px ${MONO}`;
      ctx.fillText('J=' + s.J, xc(i), h - padB + 27);
    });
    // μ and μ ± σ markers (μ = 18 sits between λ = 12 and λ = 20)
    const lam = sec.map((s) => s.lambda);
    const at = (v) => { let i = 0; while (i < n - 2 && lam[i + 1] < v) i++; return xc(i) + (v - lam[i]) / (lam[i + 1] - lam[i]) * bw; };
    const mu = census.moments.mu.num, sg = census.moments.sigma;
    const y0 = 22;
    ctx.strokeStyle = COL.apricot; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(at(mu - sg), y0 + 7); ctx.lineTo(at(mu - sg), y0); ctx.lineTo(at(mu + sg), y0); ctx.lineTo(at(mu + sg), y0 + 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(at(mu), y0 - 4); ctx.lineTo(at(mu), y0 + 4); ctx.stroke();
    ctx.fillStyle = COL.apricot; ctx.font = `500 10.5px ${MONO}`;
    ctx.textAlign = 'center'; ctx.fillText(`μ = ${mu}`, at(mu), y0 - 8);
    const narrow = w < 480;
    ctx.textAlign = 'left'; ctx.fillText(narrow ? `μ−σ=${mu - sg}` : `μ − σ = ${mu - sg}`, Math.max(2, at(mu - sg) - (narrow ? 18 : 30)), y0 - 8);
    ctx.textAlign = 'right'; ctx.fillText(narrow ? `μ+σ=${mu + sg}` : `μ + σ = ${mu + sg}`, Math.min(w - 2, at(mu + sg) + (narrow ? 22 : 30)), y0 - 8);
    ctx.textAlign = 'left';
  }

  function stepContraction() {
    const b = state.bundle;
    if (!b) return;
    let c = state.contraction;
    const n = b.kernel.n, eps = b.census.eps_star.num / b.census.eps_star.den, K = b.kernel.K;
    if (!c || (c.pass >= 432 && c.hold <= 0)) {
      const seed = c ? c.seed + 1 : 471;
      c = state.contraction = { seed, x: Core.gaussVector(n, seed), kx: new Float64Array(n), kkx: new Float64Array(n), errs: [], pass: 0, e0: 0, hold: 150 };
    }
    if (c.pass >= 432) { c.hold--; return; }
    for (let s = 0; s < 3 && c.pass <= 432; s++) {
      Core.matvec(K, c.x, n, c.kx);
      const e = Math.hypot(...c.kx);
      if (!c.errs.length) c.e0 = e;
      c.errs.push(Math.log10(Math.max(e / c.e0, 1e-30)));
      if (c.pass === 432) { c.pass++; break; }
      Core.matvec(K, c.kx, n, c.kkx);
      for (let i = 0; i < n; i++) c.x[i] -= eps * c.kkx[i];
      c.pass++;
    }
    c.pass = Math.min(c.pass, 432);
  }

  function drawContraction() {
    const { ctx, w, h } = prep($('contraction-chart'));
    const c = state.contraction;
    const padL = 34, padB = 18, padT = 6, padR = 6;
    const ymin = -18;
    const X = (n) => padL + (w - padL - padR) * n / 432, Y = (v) => padT + (h - padT - padB) * (v / ymin);
    ctx.font = `10px ${MONO}`; ctx.fillStyle = COL.textDim; ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
    for (const v of [0, -5, -10, -15]) {
      ctx.beginPath(); ctx.moveTo(padL, Y(v) + 0.5); ctx.lineTo(w - padR, Y(v) + 0.5); ctx.stroke();
      ctx.fillText(v === 0 ? '0' : '−' + (-v), 4, Y(v) + 3);
    }
    for (const n of [0, 144, 288, 432]) ctx.fillText(String(n), Math.min(X(n) - 6, w - 24), h - 4);
    // theory slope n·log10(15/17), clipped
    const slope = Math.log10(15 / 17), nClip = ymin / slope;
    ctx.setLineDash([5, 5]); ctx.strokeStyle = COL.apricot; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(Math.min(432, nClip)), Y(Math.max(ymin, 432 * slope))); ctx.stroke();
    ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(246,244,237,0.45)';
    const floor = Math.log10(2.2e-16);
    ctx.beginPath(); ctx.moveTo(padL, Y(floor)); ctx.lineTo(w - padR, Y(floor)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COL.textDim; ctx.fillText('float64 floor', w - padR - 84, Y(floor) - 5);
    if (!c || c.errs.length < 2) return;
    ctx.beginPath();
    c.errs.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(Math.max(ymin, v))) : ctx.moveTo(X(i), Y(v))));
    ctx.strokeStyle = COL.mint; ctx.lineWidth = 1.8; ctx.stroke();
    const last = c.errs.length - 1;
    ctx.fillStyle = COL.mint;
    ctx.beginPath(); ctx.arc(X(last), Y(Math.max(ymin, c.errs[last])), 3, 0, Math.PI * 2); ctx.fill();
    $('pass-read').textContent = `pass ${Math.min(last, 432)} / 432 · seed ${c.seed}`;
  }

  function drawSpectrum() {
    const { ctx, w, h } = prep($('spec-chart'));
    const gamma = state.run.params.gamma;
    const padL = 34, padR = 10, padT = 10, padB = 22;
    ctx.font = `10px ${MONO}`;
    if (state.spec === 'c') {
      const L = state.liouville;
      if (!L) return;
      const ev = L.eigenvalues;
      const minRe = Math.min(...ev.map((z) => z.re)), maxIm = Math.max(...ev.map((z) => Math.abs(z.im)), 1e-3);
      const x0 = minRe * 1.1, x1 = -minRe * 0.08;
      const X = (v) => padL + (w - padL - padR) * (v - x0) / (x1 - x0), Y = (v) => padT + (h - padT - padB) * (0.5 - v / (2.3 * maxIm));
      ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(w - padR, Y(0)); ctx.moveTo(X(0), padT); ctx.lineTo(X(0), h - padB); ctx.stroke();
      const om = state.run.register.omega;
      ctx.fillStyle = COL.textDim;
      for (let k = -3; k <= 3; k++) {
        if (!k) continue;
        ctx.setLineDash([2, 5]); ctx.strokeStyle = 'rgba(246,244,237,0.22)';
        ctx.beginPath(); ctx.moveTo(padL, Y(k * om)); ctx.lineTo(w - padR, Y(k * om)); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillText(`${k > 0 ? '+' : '−'}${Math.abs(k)}ω`, 2, Y(k * om) + 3);
      }
      ev.forEach((z) => {
        const steady = Math.hypot(z.re, z.im) < 1e-9;
        ctx.fillStyle = steady ? COL.apricot : COL.mint;
        ctx.beginPath(); ctx.arc(X(z.re), Y(z.im), steady ? 4.5 : 2.6, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = COL.textDim;
      ctx.fillText(fmt.fix(minRe, 3), Math.max(2, X(minRe) - 18), h - 6);
      ctx.textAlign = 'center'; ctx.fillText('Re λ (decay rate)', (padL + w - padR) / 2, h - 6);
      ctx.textAlign = 'right'; ctx.fillText('0', X(0) + 3, h - 6);
      ctx.textAlign = 'left';
      ctx.fillStyle = COL.apricot;
      ctx.fillText('steady state', X(0) - 76, Y(0) - 8);
      return;
    }
    const re = state.spec === 're';
    const span = re ? 2.5 : 4; // |Re λ| ≤ 1; |Im λ| reaches √3 at γ = 2
    const X = (g) => padL + (w - padL - padR) * g / 2, Y = (v) => padT + (h - padT - padB) * (0.5 - v / span);
    ctx.fillStyle = 'rgba(255,173,104,0.08)';
    ctx.fillRect(X(1), padT, X(2) - X(1), h - padT - padB);
    ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(w - padR, Y(0)); ctx.stroke();
    for (const v of [-1, 1]) { ctx.fillStyle = COL.textDim; ctx.fillText(v > 0 ? '+1' : '−1', 6, Y(v) + 3); }
    for (const g of [0, 0.5, 1, 1.5, 2]) ctx.fillText(String(g), X(g) - 6, h - 6);
    ctx.setLineDash([3, 4]); ctx.strokeStyle = COL.apricot;
    ctx.beginPath(); ctx.moveTo(X(1), padT); ctx.lineTo(X(1), h - padB); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COL.apricot; ctx.fillText('EP', X(1) + 4, padT + 10);
    ctx.fillStyle = COL.textDim; ctx.textAlign = 'right'; ctx.fillText(`${re ? 'Re' : 'Im'} λ± vs γ/κ`, w - padR - 4, padT + 10); ctx.textAlign = 'left';
    const branch = (sign, color) => {
      ctx.beginPath();
      for (let i = 0; i <= 200; i++) {
        const g = 2 * i / 200;
        const d = 1 - g * g;
        const v = re ? (d > 0 ? sign * Math.sqrt(d) : 0) : (d < 0 ? sign * Math.sqrt(-d) : 0);
        i ? ctx.lineTo(X(g), Y(v)) : ctx.moveTo(X(g), Y(v));
      }
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
    };
    ctx.save(); ctx.beginPath(); ctx.rect(padL, padT, w - padL - padR, h - padT - padB); ctx.clip();
    branch(1, COL.mint); branch(-1, COL.apricot);
    ctx.restore();
    const sp = Core.ptSpectrum(gamma, 1);
    sp.eig.forEach((z, i) => {
      ctx.fillStyle = i ? COL.apricot : COL.mint;
      ctx.beginPath(); ctx.arc(X(Math.min(2, gamma)), Y(re ? z.re : z.im), 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = COL.screen; ctx.lineWidth = 1.5; ctx.stroke();
    });
  }

  function drawPTNorm() {
    const { ctx, w, h } = prep($('pt-chart'));
    const gamma = state.run.params.gamma, T = 40;
    const vals = [];
    for (let i = 0; i <= 240; i++) vals.push(Core.ptNorm(T * i / 240, gamma));
    const mx = Math.max(...vals);
    const logScale = mx > 60;
    const tr = (v) => (logScale ? Math.log10(v) : v);
    const lo = logScale ? Math.min(0, ...vals.map(Math.log10)) : 0, hi = tr(mx) * 1.08 || 1;
    const X = (i) => i / 240 * w, Y = (v) => h - 6 - (h - 14) * (tr(v) - lo) / (hi - lo);
    ctx.strokeStyle = COL.grid; ctx.beginPath(); ctx.moveTo(0, Y(1)); ctx.lineTo(w, Y(1)); ctx.stroke();
    ctx.beginPath(); vals.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
    ctx.strokeStyle = COL.apricot; ctx.lineWidth = 1.6; ctx.stroke();
    const tc = state.ptClock % T, ic = Math.round(tc / T * 240);
    ctx.fillStyle = COL.mint; ctx.beginPath(); ctx.arc(X(ic), Y(vals[ic]), 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.font = `10px ${MONO}`; ctx.fillStyle = COL.textDim;
    ctx.fillText(logScale ? 'log scale' : 'linear', w - 62, 11);
    $('pt-norm-read').innerHTML = `t = ${tc.toFixed(1)} · ‖ψ‖² = ${vals[ic] < 1e4 ? vals[ic].toFixed(3) : fmt.sci(vals[ic], 2)}`;
  }

  /* ───────── readouts ───────── */

  function buildPops() {
    const box = $('pops');
    box.innerHTML = '';
    for (let a = 0; a < 8; a++) {
      const row = document.createElement('div');
      row.className = 'bar';
      row.innerHTML = `<span class="lab">|${a.toString(2).padStart(3, '0')}⟩</span><span class="track"><span class="fill" id="pop-${a}"></span></span><span class="val" id="popv-${a}">—</span>`;
      box.appendChild(row);
    }
  }

  function refreshObservables(now) {
    const reg = state.run.register;
    state.obs = reg.observables();
    if (now - state.lastHeavy > 350) { state.minEig = reg.minEigenvalue(); state.lastHeavy = now; }
    state.obs.blochs.forEach((b, k) => { const tr = state.trails[k]; tr.push(b.slice()); if (tr.length > 120) tr.shift(); });
  }

  function updateReadouts() {
    const run = state.run, f = run.field, reg = run.register, o = state.obs, b = state.bundle;
    if (b) {
      const ok = b.projector.rank === 47 && b.census.kernel_dimension === 47;
      $('t-ker').textContent = `${b.census.kernel_dimension} / ${b.census.carrier_dimension}`;
      $('t-ker-ok').innerHTML = ok ? '<span class="ok">✓</span>' : '<span class="bad">✗</span>';
      $('t-omega').textContent = (b.census.kernel_dimension / b.census.carrier_dimension).toFixed(3);
      $('t-omega-sub').textContent = `${b.census.coherence_fraction.text} · canonical carrier`;
      $('t-res').innerHTML = fmt.sci(b.projector.residual);
      $('t-res-ok').innerHTML = b.projector.residual <= 1e-8 ? '<span class="ok">✓</span>' : '<span class="bad">✗</span>';
      $('t-rho').textContent = `ρ = ${b.contraction.rate.toFixed(5)}`;
      $('t-rho-ok').innerHTML = Math.abs(b.contraction.rate - 15 / 17) <= 1e-3 ? '<span class="ok">✓</span>' : '<span class="bad">✗</span>';
    }
    if (o) {
      $('t-purity').textContent = o.purity.toFixed(4);
      $('q-purity').textContent = o.purity.toFixed(4);
      $('q-entropy').textContent = `${o.entropy0.toFixed(3)} bits`;
      $('q-conc').textContent = o.concurrence01.toFixed(4);
      $('q-trace').innerHTML = fmt.sci(Math.abs(o.trace - 1), 1);
      $('q-herm').innerHTML = o.hermiticity < 1e-300 ? '0' : fmt.sci(o.hermiticity, 1);
      o.pops.forEach((p, a) => {
        $('pop-' + a).style.width = (100 * Math.max(0, Math.min(1, p))).toFixed(2) + '%';
        $('popv-' + a).textContent = p.toFixed(3);
      });
    }
    if (state.minEig !== null) $('q-mineig').innerHTML = Math.abs(state.minEig) < 1e-13 ? '≈ 0' : fmt.sci(state.minEig, 1);
    $('q-drive').textContent = state.driveAvg.map((v) => v.toFixed(4)).join(' · ');
    $('t-t1t2').textContent = `${reg.T1} / ${reg.T2}`;
    $('t-tphi').innerHTML = reg.gammaPhi > 0 ? `T<sub>φ</sub>&nbsp;=&nbsp;${(1 / reg.gammaPhi).toFixed(1)} · γ<sub>φ</sub>&nbsp;=&nbsp;${reg.gammaPhi.toFixed(4)}` : 'T<sub>φ</sub>&nbsp;=&nbsp;∞ · T₂&nbsp;=&nbsp;2T₁ limit';
    $('t-step').textContent = `step\u00a0${fmt.int(run.step)} · t\u00a0=\u00a0${f.time.toFixed(1)}`;
    const cfl = f.courant();
    $('t-cfl').textContent = cfl.toFixed(3);
    $('t-cfl-ok').innerHTML = cfl < 1 ? '<span class="ok">✓</span>' : '<span class="bad">✗</span>';
    $('energy').innerHTML = fmt.sci(f.energy(), 3);
    $('scale-read').innerHTML = `±${fmt.sci(state.scale / state.gain, 1)} · display sign(E)|E|<sup>0.55</sup>`;
    const model = currentModel();
    if (model) {
      let imax = 0;
      for (const v of f.intensity) imax = Math.max(imax, v);
      const r = imax > 0 ? Core.pearson(Array.from(f.intensity, (v) => v / imax), model, 4, f.N - 4) : NaN;
      const settled = f.accumSteps >= 600;
      $('corr').innerHTML = Number.isFinite(r) ? `r = ${r.toFixed(4)}${settled ? '' : ' <span class="warn">settling</span>'}` : 'r = —';
    } else {
      $('corr').textContent = 'model n/a';
    }
    const sp = Core.ptSpectrum(run.params.gamma, 1);
    $('pt-ratio').textContent = run.params.gamma.toFixed(3);
    $('pt-eig').textContent = sp.phase === 'unbroken' ? `±${sp.eig[0].re.toFixed(4)}` : sp.phase === 'broken' ? `±${sp.eig[0].im.toFixed(4)}i` : '0 (double)';
    const ph = $('pt-phase');
    ph.textContent = sp.label;
    ph.className = 'phase' + (sp.phase === 'unbroken' ? '' : ' ' + sp.phase);
    if (state.liouville) {
      $('l0-gap').textContent = state.liouville.gap.toFixed(4);
      $('l0-time').textContent = state.liouville.gap > 0 ? (1 / state.liouville.gap).toFixed(1) : '∞';
    }
    const statusText = !state.ready ? 'Initializing' : state.running ? 'Running' : 'Paused';
    $('status-text').textContent = statusText;
    $('status').className = 'pill' + (!state.ready ? ' init' : state.running ? '' : ' paused');
    $('f-status').textContent = statusText.toLowerCase();
    $('f-grid').textContent = `grid ${f.N}²`;
    if (!state.cert) {
      const next = Core.CHECKPOINT - (run.step % Core.CHECKPOINT);
      $('pp-status').textContent = `Awaiting numerical witness · first checkpoint in ${fmt.int(next)} steps`;
    }
  }

  function updateCaption() {
    const f = state.run.field;
    const geo = Core.GEOMETRIES[f.geometry].label.toLowerCase();
    const mat = Core.MATERIALS[f.material].label.split(' · ')[0].toLowerCase();
    $('field-caption').innerHTML = `2D Yee lattice · E<sub>z</sub> polarization (TM<sub>z</sub>: E<sub>z</sub>, H<sub>x</sub>, H<sub>y</sub>) · ${f.N} × ${f.N} + ${f.pml}-cell PML · ${geo}${f.geometry === 'open' ? '' : `, d&nbsp;=&nbsp;${f.slitSep}, a&nbsp;=&nbsp;${f.slitWidth}`} · ${mat} downstream · source (${(f.sx / f.N).toFixed(2)},&nbsp;${(f.sy / f.N).toFixed(2)})`;
    const domain = f.huygensDomain();
    $('screen-formula').textContent = f.geometry === 'open' ? 'open field: no slit model to compare'
      : `simulation (mint) vs Huygens slit model (apricot, dashed)${domain ? ` · ${domain}: shown, not judged` : ''}`;
    $('energy').nextElementSibling.innerHTML = `U = ½ Σ (εE<sub>z</sub>² + H<sub>x</sub>² + H<sub>y</sub>²) over the ${f.N}² interior`;
  }

  function refreshLiouville() {
    clearTimeout(refreshLiouville.t);
    refreshLiouville.t = setTimeout(() => { state.liouville = state.run.register.liouvillianSpectrum(); }, 60);
  }

  /* ───────── passport ───────── */

  function issue(kind) {
    const parentCertificate = state.chain.length ? state.chain[state.chain.length - 1].cert : null;
    const cert = Core.certify(state.run, state.bundle, { parentCertificate, surface: location.hostname || 'local' });
    state.chain.push({ kind, step: state.run.step, cert });
    state.cert = cert;
    renderPassport();
    return cert;
  }

  function renderPassport() {
    const cert = state.cert;
    if (!cert) return;
    const ok = cert.status === 'PASS';
    const head = state.chain[state.chain.length - 1];
    const st = $('pp-status');
    st.className = 'passport-status ' + (ok ? 'ok' : 'bad');
    st.textContent = `${ok ? '✓ Witnessed' : '✗ Failed'} · ${head.kind === 'sealed' ? 'sealed' : 'checkpoint'} at step\u00a0${fmt.int(head.step)} · ${cert.receipts.length}\u00a0receipts · ${cert.status}`;
    $('pp-digest').textContent = cert.certificate_digest;
    const key = {
      'kartekeya.e47': (r) => `dim ker K = ${r.checks.find((c) => c.name === 'kernel_dimension').observed} · μ, σ² = 18, 144`,
      'e47.projector': (r) => `tr P = ${Core.toPlain(r.checks[1].observed).toFixed(10)}`,
      'e47.contraction': (r) => `ρ = ${Core.toPlain(r.checks[0].observed).toFixed(6)} vs 15/17`,
      'waveforge.fdtd': (r) => {
        const m = Core.toPlain(r.measurements), checks = Core.toPlain(r.checks);
        const gauss = checks.find((c) => c.name === 'magnetic_gauss_law'), judged = checks.some((c) => c.name === 'screen_matches_huygens_model');
        return `CFL ${m.cfl_number.toFixed(3)}${gauss ? ` · ∇·H ${fmt.sci(gauss.observed, 1)}` : ''}${m.screen_model_correlation === null ? '' : ` · r ${m.screen_model_correlation.toFixed(3)}${judged ? '' : ', not judged'}`}`;
      },
      'register.lindblad': (r) => { const m = Core.toPlain(r.measurements); return `Tr ρ² ${m.purity.toFixed(4)} · C₀₁ ${m.concurrence_q0_q1.toFixed(3)}`; },
      'spectrum.pt': (r) => Core.toPlain(r.measurements).phase.toLowerCase().replace(/\bpt\b/, 'PT'),
      'citadel.passport': (r) => (r.measurements.parent_certificate ? `parent ${fmt.short(r.measurements.parent_certificate)}` : 'genesis · no parent'),
    };
    $('pp-receipts').innerHTML = cert.receipts.map((r) => {
      const cls = r.evidence_class.toLowerCase();
      let detail = '';
      try { detail = key[r.module] ? key[r.module](r) : ''; } catch (e) { detail = ''; }
      return `<li><span><span class="m">${r.module}</span><span class="d">${detail}</span></span><span class="ev ${cls}">${r.evidence_class}</span><span class="ev ${r.status === 'PASS' ? 'pass' : 'fail'}">${r.status}</span></li>`;
    }).join('');
    $('pp-chain').innerHTML = state.chain.slice(-6).map((c, i, arr) => `<span class="${i === arr.length - 1 ? 'head' : ''}" title="${c.cert.certificate_digest}">#${state.chain.length - arr.length + i + 1} · ${c.kind === 'sealed' ? 'seal' : 'step'} ${fmt.int(c.step)} · ${c.cert.certificate_digest.slice(0, 8)}</span>`).join('');
    ['download', 'copy', 'verify'].forEach((id) => { $(id).disabled = false; });
  }

  function passportDocument() {
    const cert = state.cert;
    return {
      kind: 'citadel.passport',
      title: 'AETHERIS / KernelOS · Citadel passport',
      app_version: Core.APP_VERSION,
      sealed_utc: new Date().toISOString(),
      page: location.origin + location.pathname,
      step: state.chain[state.chain.length - 1].step,
      chain: state.chain.map((c) => ({ kind: c.kind, step: c.step, certificate_digest: c.cert.certificate_digest, status: c.cert.status })),
      verify: 'digest_data({k: v for k, v in certificate.items() if k != "certificate_digest"}) == certificate["certificate_digest"]; digest_data({k: input_packet[k] for k in ("schema", "kind", "payload", "metadata", "parent_digest", "producer")}) == certificate["input_digest"]  (src/aetheris/model.py)',
      input_packet: cert.input_packet,
      certificate: cert,
    };
  }

  function toast(msg, bad) {
    const t = $('pp-toast');
    t.textContent = msg;
    t.style.color = bad ? COL.bad : COL.ok;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { t.textContent = ''; }, 4200);
  }

  /* ───────── controls ───────── */

  function fillSelect(id, entries, value) {
    const el = $(id);
    el.innerHTML = Object.entries(entries).map(([k, v]) => `<option value="${k}"${k === value ? ' selected' : ''}>${v.label}</option>`).join('');
  }

  function syncDeck() {
    const p = state.run.params;
    $('p-material').value = p.material;
    $('p-dimensions').value = String(p.dimensions);
    $('p-geometry').value = p.geometry;
    $('p-init').value = p.init;
    for (const [k, d] of [['f', 4], ['g', 2], ['slitSep', 0], ['slitWidth', 0], ['gamma', 2], ['J', 3], ['T1', 0], ['T2', 0]]) {
      $('p-' + k).value = p[k];
      $('o-' + k).textContent = d === 4 ? Number(p[k]).toFixed(4).replace(/0$/, '') : Number(p[k]).toFixed(d);
    }
    $('p-T2').max = String(Math.min(800, 2 * p.T1));
    const disabled = p.geometry === 'open';
    $('p-slitSep').disabled = disabled || p.geometry === 'single';
    $('p-slitWidth').disabled = disabled;
  }

  function setParam(key, raw) {
    const numeric = !['material', 'geometry', 'init'].includes(key);
    const value = numeric ? Number(raw) : raw;
    const reset = state.run.set(key, value);
    if (reset) afterReset();
    if (['T1', 'T2', 'J'].includes(key)) refreshLiouville();
    syncDeck();
  }

  function afterReset() {
    state.energy = [];
    state.trails = [[], [], []];
    state.excHist = [];
    state.scale = 0.02;
    state.modelKey = '';
    state.obs = state.run.register.observables();
    state.minEig = state.run.register.minEigenvalue();
    updateCaption();
    refreshLiouville();
  }

  function wire() {
    fillSelect('p-material', Core.MATERIALS, 'vacuum');
    fillSelect('p-geometry', Core.GEOMETRIES, 'double');
    fillSelect('p-init', Core.INITIAL_STATES, 'w');
    for (const id of ['material', 'dimensions', 'geometry', 'init']) $('p-' + id).addEventListener('change', (e) => setParam(id, e.target.value));
    for (const id of ['f', 'slitSep', 'slitWidth']) {
      $('p-' + id).addEventListener('input', (e) => { $('o-' + id).textContent = e.target.value; });
      $('p-' + id).addEventListener('change', (e) => setParam(id, e.target.value));
    }
    for (const id of ['g', 'gamma', 'J', 'T1', 'T2']) $('p-' + id).addEventListener('input', (e) => setParam(id, e.target.value));

    $('play').addEventListener('click', () => {
      state.running = !state.running;
      $('play').textContent = state.running ? 'Pause' : 'Play';
      $('play').setAttribute('aria-pressed', String(state.running));
      updateReadouts();
    });
    $('pulse').addEventListener('click', () => state.run.pulse());
    $('reset').addEventListener('click', () => { state.run.reset(state.run.params); afterReset(); syncDeck(); });
    $('gain-up').addEventListener('click', () => { state.gain = Math.min(8, state.gain * 1.5); });
    $('gain-down').addEventListener('click', () => { state.gain = Math.max(0.2, state.gain / 1.5); });

    document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
      state.view = b.dataset.view;
      document.querySelectorAll('[data-view]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      $('stage-hint').innerHTML = state.view === 'field' ? 'Tap the field to reposition the source.' : state.view === 'surface' ? 'Height = E<sub>z</sub>. Same simulation, seen obliquely.' : 'Vector length |r|: 1 pure, 0 fully mixed.';
      $('stage-tag').textContent = 'E2 · simulation';
    }));
    document.querySelectorAll('[data-spec]').forEach((b) => b.addEventListener('click', () => {
      state.spec = b.dataset.spec;
      document.querySelectorAll('[data-spec]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      $('spec-formula').innerHTML = state.spec === 'c'
        ? 'L₀ρ&nbsp;=&nbsp;−i[H₀,&nbsp;ρ] + Σ<sub>k</sub> (D[√(1/T₁)&nbsp;σ<sub>−</sub><sup>k</sup>] + D[√(γ<sub>φ</sub>/2)&nbsp;σ<sub>z</sub><sup>k</sup>])ρ · 64 eigenvalues, lab frame, drive off'
        : 'λ<sub>±</sub>&nbsp;=&nbsp;±√(κ²&nbsp;−&nbsp;γ²) · H&nbsp;=&nbsp;[[iγ,&nbsp;κ],&nbsp;[κ,&nbsp;−iγ]], κ&nbsp;=&nbsp;1';
    }));
    if (state.view !== 'field') document.querySelector(`[data-view="${state.view}"]`).click();
    if (state.spec !== 're') document.querySelector(`[data-spec="${state.spec}"]`).click();

    $('field-canvas').addEventListener('pointerdown', (e) => {
      if (state.view !== 'field' || !state.ready) return;
      const r = e.currentTarget.getBoundingClientRect();
      const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      state.run.moveSource(fx, fy);
      updateCaption();
    });

    $('seal').addEventListener('click', () => {
      if (!state.bundle) return;
      const cert = issue('sealed');
      toast(`Sealed at step ${fmt.int(state.run.step)} · ${cert.status} · ${fmt.short(cert.certificate_digest)}`, cert.status !== 'PASS');
    });
    $('download').addEventListener('click', () => {
      if (!state.cert) return;
      const text = Core.prettyJSON(passportDocument()) + '\n';
      const blob = new Blob([text], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `aetheris-passport-step${state.chain[state.chain.length - 1].step}-${state.cert.certificate_digest.slice(0, 12)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('Passport JSON downloaded. The Python snippet below recomputes its digest.');
    });
    $('copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(state.cert.certificate_digest); toast('Digest copied.'); }
      catch (e) {
        const range = document.createRange(); range.selectNodeContents($('pp-digest'));
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        toast('Digest selected; copy it from the highlighted text.');
      }
    });
    $('verify').addEventListener('click', () => {
      const ok = Core.verifyCertificate(state.cert);
      toast(ok ? '✓ Digest reproduces: SHA-256 over the canonical certificate record.' : '✗ Digest does not reproduce.', !ok);
    });

    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input,select,textarea,button')) return;
      if (e.code === 'Space') { e.preventDefault(); $('play').click(); }
      if (e.key === 'p' || e.key === 'P') $('pulse').click();
    });

    const links = [...document.querySelectorAll('.tabs a')];
    const owners = { runtime: ['runtime', 'kernel'], field: ['field'], deck: ['deck'], quantum: ['spectrum', 'quantum'], passports: ['passports'] };
    const secOf = (id) => Object.keys(owners).find((k) => owners[k].includes(id)) || null;
    let lastClicked = secOf(location.hash.slice(1));
    const markTabs = () => {
      const top = document.querySelector('.top').getBoundingClientRect().bottom;
      const line = top + 56;
      // The last sections cannot scroll up to the line, so at the page end every visible section counts.
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      const hits = [];
      for (const l of links) for (const id of owners[l.dataset.sec]) {
        const r = $(id).getBoundingClientRect();
        if ((r.top <= line && r.bottom > line) || (atEnd && r.top < innerHeight && r.bottom > top)) hits.push({ sec: l.dataset.sec, top: r.top, left: r.left });
      }
      // On wide screens two columns cross the line at once. Light one tab: the section navigated to,
      // else the row entered last, in reading order.
      let pick = atEnd ? hits.find((h) => h.sec === lastClicked) : null;
      if (!pick && hits.length) {
        const rowTop = Math.max(...hits.map((h) => h.top));
        const row = hits.filter((h) => h.top >= rowTop - 48).sort((a, b) => a.left - b.left);
        pick = row.find((h) => h.sec === lastClicked) || row[0];
      }
      links.forEach((l) => l.classList.toggle('on', !!pick && l.dataset.sec === pick.sec));
    };
    links.forEach((l) => l.addEventListener('click', () => { lastClicked = l.dataset.sec; }));
    window.addEventListener('hashchange', () => { lastClicked = secOf(location.hash.slice(1)) || lastClicked; markTabs(); });
    // Scrolling by hand ends the navigation intent.
    const forget = () => { lastClicked = null; };
    window.addEventListener('wheel', forget, { passive: true });
    window.addEventListener('touchmove', forget, { passive: true });
    window.addEventListener('keydown', (e) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) forget(); });
    window.addEventListener('scroll', markTabs, { passive: true });
    window.addEventListener('resize', markTabs);
    markTabs();
  }

  /* ───────── loop ───────── */

  function advance(n) {
    const run = state.run;
    for (let i = 0; i < n; i++) {
      run.advance(1);
      const p = run.field.probeValues();
      for (let k = 0; k < 3; k++) state.driveAvg[k] += 0.02 * (Math.abs(run.register.g * p[k]) - state.driveAvg[k]);
      if (run.step % 3 === 0) {
        const rr = run.register.rr, e = [0, 0, 0];
        for (let a = 0; a < 8; a++) { const pa = rr[a * 9]; if (a & 4) e[0] += pa; if (a & 2) e[1] += pa; if (a & 1) e[2] += pa; }
        state.excHist.push(e);
        if (state.excHist.length > 240) state.excHist.shift();
      }
      if (run.step % Core.CHECKPOINT === 0) issue('checkpoint');
    }
  }

  function frame(now) {
    const dt = state.lastNow ? Math.min(0.1, (now - state.lastNow) / 1000) : 0;
    state.lastNow = now;
    state.frame++;
    if (state.ready && state.running) {
      advance(state.spf);
      state.ptClock += dt * 4;
      if (state.frame % 4 === 0) { state.energy.push(state.run.field.energy()); if (state.energy.length > 240) state.energy.shift(); }
    }
    if (state.ready) {
      updateScale();
      if (state.view === 'field') drawField(); else if (state.view === 'surface') drawSurface(); else drawBloch();
      if (state.running) stepContraction();
      if (now - state.lastObs > 120) { refreshObservables(now); updateReadouts(); state.lastObs = now; }
      if (state.frame % 3 === 0) { drawEnergy(); drawScreen(); drawContraction(); drawPTNorm(); }
      if (state.frame % 6 === 0) { drawSpectrum(); drawSectors(); }
    }
    requestAnimationFrame(frame);
  }

  function init() {
    $('app-version').textContent = Core.APP_VERSION;
    $('f-version').textContent = Core.APP_VERSION;
    buildPops();
    wire();
    syncDeck();
    updateCaption();
    updateReadouts();
    requestAnimationFrame(() => setTimeout(() => {
      state.bundle = Core.kernelBundle();
      state.liouville = state.run.register.liouvillianSpectrum();
      $('k-moments').textContent = `μ = ${state.bundle.census.moments.mu.text}, σ = ${state.bundle.census.moments.sigma} ⇒ μ − σ = ${state.bundle.census.selector_roots[0]}, μ + σ = ${state.bundle.census.selector_roots[1]}`;
      $('k-kernel').textContent = `K = (C − 6)(C − 30) · dim ker K = ${state.bundle.census.kept_dimensions.join(' + ')} = ${state.bundle.census.kernel_dimension}`;
      const cf = state.bundle.census.projector_closed_form;
      $('k-proj').innerHTML = `P<sub>47</sub> = C(C−2)(C−12)(C−20)(C−${cf.shift_text})(C−42)/${cf.denominator_text}`;
      $('k-proj-check').innerHTML = `tr P = ${state.bundle.projector.trace.toFixed(10)} · ‖P² − P‖ = ${fmt.sci(state.bundle.projector.idempotence, 1)}`;
      $('k-rate').textContent = `ρ = ${state.bundle.contraction.rate.toFixed(6)} (15/17 = ${(15 / 17).toFixed(6)})`;
      state.obs = state.run.register.observables();
      state.minEig = state.run.register.minEigenvalue();
      const ff = parseInt(query.get('steps') || '0', 10);
      if (ff > 0) advance(Math.min(ff, 24000));
      state.ready = true;
      $('play').textContent = state.running ? 'Pause' : 'Play';
      updateReadouts();
      drawSectors();
      drawSpectrum();
    }, 30));
    requestAnimationFrame(frame);
  }

  window.AETHERIS = {
    core: Core,
    get state() { return state; },
    get ready() { return state.ready; },
    advance(n) { advance(n); },
    seal() { return issue('sealed'); },
    passport() { return state.cert ? Core.prettyJSON(passportDocument()) : null; },
  };

  init();
})();
