import { Kernel, sha256 } from './callosum-kernel.js';
const ENGINE = new URL('../Time/engine/', import.meta.url).href;
const [L, N, CK, SIM, { Carrier }, PI, CERT] = await Promise.all(['linalg.js', 'node.js', 'clocks.js', 'sim.js', 'carrier.js', 'rational-pi.js', 'certificate.js'].map(f => import(ENGINE + f)));
const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const kernel = new Kernel(); let stage = 0;                 // 1: exact part loaded, 2: real part loaded
const S = 1000000000n, car = new Carrier();

// ── provenance bus: every crossing is a link in one hash chain ─────────────────
const chain = [];
const canon = x => Array.isArray(x) ? '[' + x.map(canon).join(',') + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}' : JSON.stringify(typeof x === 'bigint' ? String(x) : x);
let chaining = Promise.resolve();
function record(entry) {
  return chaining = chaining.then(async () => {
    const body = { schema: 'callosum-crossing/1', n: chain.length + 1, at: new Date().toISOString(), ...entry, previous: chain.at(-1)?.sha256 ?? null };
    chain.push({ ...body, sha256: await sha256(canon(body)) });
    const li = document.createElement('li'), t = document.createElement('b'), d = document.createElement('span'), h = document.createElement('code');
    t.className = 'tag ' + (entry.verdict === 'refused' ? 'no' : entry.tag); t.textContent = entry.verdict === 'refused' ? 'refused' : entry.tag;
    d.textContent = entry.title; h.textContent = chain.at(-1).sha256.slice(0, 10); li.append(t, d, h); $('log').prepend(li); $('count').textContent = chain.length; $('export').disabled = false;
  });
}
function pulse(fiber, ok = true) {
  const path = $('f' + fiber); if (!path) return;
  path.classList.add('on'); setTimeout(() => path.classList.remove('on'), 1500);
  if (still) return;
  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'), len = path.getTotalLength(), t0 = performance.now(); dot.setAttribute('r', 9); dot.setAttribute('class', 'spark'); $('sparks').append(dot);
  (function go(t) { let u = Math.min(1, (t - t0) / 1100); const v = ok ? u : u < .6 ? u : 1.2 - u; const p = path.getPointAtLength(len * v); dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y); u < 1 ? requestAnimationFrame(go) : dot.remove(); })(t0);
}
function verdict(id, state, text) { const e = $(id); e.dataset.s = state; e.textContent = text; }
const secs = ms => (ms / 1000).toFixed(1) + ' s';

// ── a claim crosses: engine proposes, kernel disposes ──────────────────────────
async function cross({ box, fiber, title, engine, payload, need = 1, statement, tactics, done = 'Proved by Coq' }) {
  if (stage < need) { verdict(box, 'wait', stage || kernel.worker ? 'The kernel is still learning its theorems' : 'Computed. Wake the kernel to check it'); return null; }
  verdict(box, 'busy', 'Coq is checking'); pulse(fiber);
  const parts = Array.isArray(statement) ? statement : [statement]; let ms = 0, r;
  for (const s of parts) { r = await kernel.claim(s, tactics); ms += r.ms; if (!r.ok) break; }
  verdict(box, r.ok ? 'yes' : 'no', r.ok ? `${done} in ${secs(ms)}` : 'Refused by Coq');
  if (!r.ok) pulse(fiber, false);
  record({ title, engine, fiber, tag: r.ok ? 'E0' : 'E1', verdict: r.ok ? 'proved' : 'refused', kernel: 'Coq via jsCoq 0.17.1', ms, payload, statement: parts });
  return r.ok;
}
// newest request wins, so a moving slider never queues stale work
const latest = fn => { let busy = false, again = false; const run = async () => { if (busy) { again = true; return; } busy = true; try { do { again = false; await fn(() => again); } while (again); } finally { busy = false; } }; return run; };

// ── exact arithmetic on the engine side ───────────────────────────────────────
const step = ([a, b], [p, q, p2, q2]) => [a * p / q, b * p2 / q2 + 1n];
function trace(rate, n, s = [S, S]) { const out = []; for (let i = 0; i < n; i++) out.push(s = step(s, rate)); return out; }
const pairs = l => '[' + l.map(([a, b]) => `(${a}, ${b})`).join('; ') + ']';
const inside = (rows, scale = S) => `forallb (within ${scale}) [${rows.map(([t, f]) => `((${t[0]}, ${t[1]}), (${f[0]}, ${f[1]}))`).join('; ')}] = true`;
const LAZY = ['lazy; reflexivity.'];

// ── plots ─────────────────────────────────────────────────────────────────────
const W = 640, H = 330, M = { l: 66, r: 14, t: 14, b: 36 };
function plot(el, { xmax, pts, dots, xlab, proved, ticks }) {
  const x = v => M.l + v / xmax * (W - M.l - M.r), y = v => M.t + (1 - v) * (H - M.t - M.b);
  let s = ''; for (const g of [0, .25, .5, .75, 1]) s += `<line class="grid" x1="${M.l}" x2="${W - M.r}" y1="${y(g)}" y2="${y(g)}"/><text x="${M.l - 8}" y="${y(g) + 5}" text-anchor="end">${g}</text>`;
  for (const t of ticks) s += `<text x="${x(t)}" y="${H - 12}" text-anchor="middle">${t}</text>`;
  const up = pts.map(p => `${x(p[0]).toFixed(1)},${y(p[2]).toFixed(1)}`), lo = pts.map(p => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).reverse();
  s += `<polygon class="band${proved ? ' proved' : ''}" points="${up.concat(lo).join(' ')}"/>`;
  for (const d of dots) s += `<circle class="dot${proved ? ' proved' : ''}" cx="${x(d[0]).toFixed(1)}" cy="${y(d[1]).toFixed(1)}" r="4.5"/>`;
  s += `<text x="${W - M.r}" y="${H - 12}" text-anchor="end" class="ax">${xlab}</text>`; el.innerHTML = s;
}
const num = (a, b = S) => Number(a) / Number(b);

// 1 · the contraction
const norms = CK.contractionNorms(car, Array.from({ length: 40 }, (_, i) => i + 1));
let wrongDecay = false;
const decay = latest(async stale => {
  const n = +$('n').value; $('nv').textContent = n;
  const rate = [15n, 17n, 15n, 17n], t = trace(rate, n), f = t.map((_, i) => norms[i + 1]);
  if (wrongDecay) f[Math.floor(n / 2)] *= 1.0001;
  const draw = proved => plot($('p1'), { xmax: n, pts: [[0, 1, 1], ...t.map((p, i) => [i + 1, num(p[0]), num(p[1])])], dots: f.map((v, i) => [i + 1, v]), xlab: 'steps', proved, ticks: [0, Math.round(n / 4), Math.round(n / 2), Math.round(n * 3 / 4)] });
  draw(false); await new Promise(r => setTimeout(r, 250)); if (stale()) return;
  const ok = await cross({ box: 'v1', fiber: 2, need: 2, title: `Decay plot, ${n} steps${wrongDecay ? ', one value altered' : ''}`, engine: 'Quantum Clock, spectral norms of Γⁿ − P₄₇ on 125 states', payload: { rate, scale: S, tube: t, engine: f.map(v => PI.str(PI.fromDouble(v))) },
    statement: [`trace 15 17 15 17 ${n}%nat (${S}, ${S}) = ${pairs(t)}`, inside(t.map((p, i) => [p, PI.fromDouble(f[i])]))], tactics: LAZY, done: `All ${n} points proved` });
  if (ok && !stale()) draw(true);
});

// 2 · the Lindblad clock
const G = L.cfromRows([[0, 1], [0, 0]]), LB = N.liouvillian(L.cmat(2), [G]);
const excited = t => { const r = L.cmat(2); r.re[3] = 1; return N.applySuper(L.cexpm(L.cscale(LB, t)), r).re[3]; };
const clock = latest(async stale => {
  const k = [4, 8, 16, 32][+$('N').value], T = 4, n = k * T; $('Nv').textContent = '1/' + k;
  const NN = BigInt(k), rate = [NN - 1n, NN, NN, NN + 1n], t = trace(rate, n), at = Array.from({ length: 16 }, (_, i) => (i + 1) * k / 4), f = at.map(i => excited(i / k));
  const draw = proved => plot($('p2'), { xmax: T, pts: [[0, 1, 1], ...t.map((p, i) => [(i + 1) / k, num(p[0]), num(p[1])])], dots: at.map((i, j) => [i / k, f[j]]), xlab: 'time', proved, ticks: [0, 1, 2, 3] });
  const w = Math.max(...t.map(p => num(p[1] - p[0]))); $('w2').textContent = '±' + (w / 2).toFixed(4); draw(false); await new Promise(r => setTimeout(r, 250)); if (stale()) return;
  const parts = []; let s = [S, S]; for (let i = 0; i < n; i += 16) { const c = t.slice(i, i + 16); parts.push(`trace ${k - 1} ${k} ${k} ${k + 1} ${c.length}%nat (${s[0]}, ${s[1]}) = ${pairs(c)}`); s = c.at(-1); }
  parts.push(inside(at.map((i, j) => [t[i - 1], PI.fromDouble(f[j])])));
  const ok = await cross({ box: 'v2', fiber: 3, need: 2, title: `Lindblad clock, step 1/${k}`, engine: 'Quantum Clock, matrix exponential of the Liouvillian', payload: { rate, scale: S, tube: t, engine: f.map(v => PI.str(PI.fromDouble(v))) }, statement: parts, tactics: LAZY, done: `Tube of ${n} steps proved` });
  if (ok && !stale()) draw(true);
});

// 3 · retention, with π crossing as an interval
const TEN = 10n ** 12n, sq = f => PI.mul(f, f);
const dec = (n, d = 12) => { const s = String(n).padStart(d + 1, '0'); return s.slice(0, -d) + '.' + s.slice(-d); };
const keep = latest(async stale => {
  const c = +$('c').value, g = +$('g').value; $('cv').textContent = (c / 10).toFixed(1); $('gv').textContent = (g / 10).toFixed(1);
  const { H: Hb, R } = N.branch(1, { omega: Math.PI / 4, c: c / 10, gamma: g / 10, clock: 'matched' }), st = N.countingStats(Hb, [R], 0), q = st.steady.re[3];
  const four = PI.frac(4 * c * c, 100), base = PI.frac(g * g + 8 * c * c, 100), y = p => PI.add(base, PI.div(sq(p), [64n, 1n])), fl = ([a, b]) => a * TEN / b;
  const lo = fl(PI.div(four, y([31416n, 10000n]))), hi = fl(PI.div(four, y([314159n, 100000n]))) + 1n;
  const rlo = TEN - hi, rhi = TEN - lo, a = dec(rlo), b = dec(rhi); let i = 0; while (a[i] === b[i]) i++;
  $('ret').textContent = (100 * (1 - q)).toFixed(6) + '%'; $('iv').textContent = `${a.slice(0, i + 2)} < kept < ${b.slice(0, i + 1)}${+b[i + 1] < 9 ? +b[i + 1] + 1 : b[i + 1] + '…'}`; $('fano').textContent = st.fano.toFixed(6);
  await new Promise(r => setTimeout(r, 250)); if (stale()) return;
  const Q = PI.fromDouble(q), rr = x => `(${x} / ${TEN})`;
  await cross({ box: 'v3', fiber: 3, need: 2, title: `Retention at c = ${c / 10}, γ = ${g / 10}`, engine: 'Quantum Clock steady state; enclosure from exact fractions', payload: { c: `${c}/10`, gamma: `${g}/10`, leak: [lo, hi], scale: TEN, engine: PI.str(Q) },
    statement: [`(${rr(lo)} < leak (${c} / 10) (${g} / 10) (PI / 16) < ${rr(hi)})%R`], tactics: ['apply leak_enclose; unfold y0, y1; lra.'], done: 'Enclosure proved' }).then(async ok => {
    if (!ok || stale()) return; const r = await kernel.claim(inside([[[lo, hi], Q]], TEN), LAZY);
    if (!r.ok) verdict('v3', 'no', 'Enclosure proved; the engine’s value falls outside it'); else verdict('v3', 'yes', $('v3').textContent + ', engine inside');
  });
});

// 4 · rational π
const pie = latest(async stale => {
  const n = +$('d').value, br = PI.piBracket(n); $('dv').textContent = n; $('pl').textContent = PI.radix(br.lower, 10, 9); $('pu').textContent = PI.radix(br.upper, 10, 9);
  await new Promise(r => setTimeout(r, 250)); if (stale()) return;
  const r = ([a, b]) => `(${a} / ${b})`;
  await cross({ box: 'v4', fiber: 3, need: 2, title: `Euler bracket for π at depth ${n}`, engine: 'Time / rational-pi.js', payload: { depth: n, lower: PI.str(br.lower), upper: PI.str(br.upper) }, statement: `(${r(br.lower)} < PI < ${r(br.upper)})%R`, tactics: ['pose proof pi_bounds; split; lra.'], done: 'π proved inside' });
});

// 5 · the finite core
async function core() {
  const lam = [0, 2, 6, 12, 20, 30, 42], mult = lam.map(l => { const P = car.projector(l); return Math.round(L.rtrace(P)); }), tp = CK.modsyncTransientPeriod(CK.modsyncOrbit());
  $('mult').textContent = mult.join(' + ') + ' = ' + mult.reduce((a, b) => a + b); $('per').textContent = tp.period;
  await cross({ box: 'v5', fiber: 2, need: 1, title: 'Sector sizes and the 47', engine: 'Quantum Clock, traces of seven spectral projectors', payload: { eigenvalues: lam, sizes: mult }, statement: [`map dimJ spins = [${mult.join('; ')}]`, `total kept = ${mult[2] + mult[5]}`], tactics: LAZY, done: '25 + 22 = 47 proved' });
  await cross({ box: 'v6', fiber: 2, need: 1, title: 'Period of z ↦ z² mod 5875', engine: 'Quantum Clock, synchronisation orbit', payload: { transient: tp.mu, period: tp.period }, statement: `${tp.period - 1} = 20 * 10 + 19 /\\ sq (sq 2) = start /\\ snd before = true /\\ sq (fst before) = start`, tactics: ['split.', '-', 'lazy; reflexivity.', '-', 'exact period220.'], done: 'First return at 220 proved' });
}

// 9 · relational time: the step number recovered from the distance alone
const spot = c => 1 - ((c - 6) * (c - 30)) ** 2 / 99144, back = car.functionOfC(c => 1 / spot(c)), slow = car.basis(12);
const size = v => Math.hypot(...v), TAU = d => Math.log(d) / Math.log(15 / 17);
const run = (() => { let v = new Float64Array(125); for (let i = 0; i < 125; i++) for (let k = 0; k < 28; k++) v[i] += slow.a[i * 28 + k] * Math.cos(k * k + 1); const s = size(v); v = v.map(x => x / s);
  const d = { 0: 1 }; let a = v, b = v; for (let n = 1; n <= 12; n++) { a = L.rmatvec(car.Gamma, a); b = L.rmatvec(back, b); d[n] = size(a); d[-n] = size(b); } return d; })();
const real = l => `Forall (fun x => (Rabs (tau (IZR (fst (snd x)) / IZR (snd (snd x))) - IZR (fst x)) < / 10000000)%R) [${l.map(([n, d]) => { const [a, b] = PI.fromDouble(d); return `(${n}, (${a}, ${b}))`; }).join('; ')}]`;
let cards = [], placed = false;
function bars(proved) {
  const w = 620 / cards.length; $('p5').innerHTML = cards.map((d, i) => { const n = TAU(d), hh = 24 + (12 - n) / 24 * 236, x = 10 + i * w; return `<rect class="bar${proved ? ' proved' : ''}" x="${x + 6}" width="${w - 12}" y="${284 - hh}" height="${hh}" rx="4"/><text x="${x + w / 2}" y="314" text-anchor="middle">${placed ? Math.round(n) : '?'}</text>`; }).join('');
  $('p5').setAttribute('aria-label', placed ? 'Nine states in recovered order, steps ' + cards.map(d => Math.round(TAU(d))).join(', ') : 'Nine shuffled states shown by their distance');
}
function shuffle() { const all = Object.values(run); for (let i = all.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [all[i], all[k]] = [all[k], all[i]]; } cards = all.slice(0, 9); placed = false; bars(false); verdict('v9', 'wait', 'Shuffled'); }
const order = latest(async stale => {
  const mine = cards = [...cards].sort((a, b) => b - a); placed = true; bars(false); const read = mine.map(d => [Math.round(TAU(d)), d]);
  const ok = await cross({ box: 'v9', fiber: 5, need: 2, title: 'Nine shuffled states put back in order', engine: 'Quantum Clock, distance in the slowest sector', payload: { distances: mine.map(v => PI.str(PI.fromDouble(v))), steps: read.map(x => x[0]) }, statement: real(read), tactics: ['apply reads_all; lazy; reflexivity.'], done: 'All nine readings proved' });
  if (ok && !stale() && mine === cards) bars(true);
});

// 10 · one unchanging state: clock x ledger x three sectors (C = 6, 30 and 12)
const still3 = (() => {
  const T = 25, c3 = [6, 30, 12].map(c => { const P = car.projector(c), n = L.rtrace(P); return { e: L.rtrace(L.rmul(car.C, P)) / n / 6, g: L.rtrace(L.rmul(car.Gamma, P)) / n }; });
  const zero = () => Array.from({ length: T * 3 }, () => [0, 0]), at = (f, c) => f * 3 + c;
  // one step: turn by the energy, scale by Γ, file the rest under the step's number. dir = -1 is its inverse.
  const U = (x, s, dir) => { const y = zero(); c3.forEach(({ e, g }, c) => { const r = Math.sqrt(Math.max(0, 1 - g * g)), th = -dir * 2 * Math.PI * e / 48, C = Math.cos(th), S = Math.sin(th), turn = ([a, b]) => [a * C - b * S, a * S + b * C];
    for (let f = 0; f < T; f++) { const a = x[at(0, c)], b = x[at(s, c)]; y[at(f, c)] = turn(f === 0 ? [g * a[0] + r * b[0], g * a[1] + r * b[1]] : f === s ? [r * a[0] - g * b[0], r * a[1] - g * b[1]] : x[at(f, c)]); } }); return y; };
  const k = 1 / Math.sqrt(3 * T), first = zero(); for (let c = 0; c < 3; c++) first[c] = [k, 0];
  const whole = [first]; for (let s = 1; s < T; s++) whole.push(U(whole[s - 1], s, 1));
  const force = W => { const y = W.map(zero); for (let s = 1; s < T; s++) { const f = U(W[s - 1], s, 1), b = U(W[s], s, -1); for (let i = 0; i < T * 3; i++) for (const q of [0, 1]) { y[s][i][q] += (W[s][i][q] - f[i][q]) / 2; y[s - 1][i][q] += (W[s - 1][i][q] - b[i][q]) / 2; } } return Math.hypot(...y.flat(2)); };
  const cut = whole.map(() => first), read = (W, t) => { const [a, b, c] = W[t], deg = Math.atan2(a[1] * b[0] - a[0] * b[1], a[0] * b[0] + a[1] * b[1]) * 180 / Math.PI; return { deg: (Math.round(deg * 1e6) / 1e6 + 360) % 360, d: Math.hypot(...c) / k }; };
  return { on: { W: whole, still: force(whole) }, off: { W: cut, still: force(cut) }, read };
})();
let linked = true;
const dial = latest(async stale => {
  const t = +$('r').value, side = linked ? still3.on : still3.off, { deg, d } = still3.read(side.W, t), n = TAU(d), P = (r, a) => [180 + r * Math.sin(a * Math.PI / 180), 180 - r * Math.cos(a * Math.PI / 180)].map(v => v.toFixed(1)).join(' ');
  $('rv').textContent = t; $('ha').textContent = deg.toFixed(0) + '°'; $('fa').textContent = Math.abs(n).toFixed(6); $('hs').textContent = side.still < 1e-12 ? 'none (' + side.still.toExponential(0) + ')' : side.still.toFixed(2) + ', no longer still';
  const arc = d * 359.9; let s = `<circle class="rim" cx="180" cy="180" r="158"/><path class="fade" d="M${P(158, 0)}A158 158 0 ${arc > 180 ? 1 : 0} 1 ${P(158, arc)}"/><circle class="stay" cx="180" cy="180" r="140"/>`;
  for (let i = 0; i < 12; i++) s += `<path class="tick" d="M${P(122, i * 30)}L${P(133, i * 30)}"/>`; $('p6').innerHTML = s + `<path class="hand" d="M180 180L${P(108, deg)}"/><circle cx="180" cy="180" r="9" fill="#8c471c"/>`;
  $('p6').setAttribute('aria-label', `Hand at ${deg.toFixed(0)} degrees, fading ring at ${(100 * d).toFixed(0)} percent`);
  if (!linked) { verdict('v10', 'wait', 'Without the link, every reading looks the same'); return; }
  await new Promise(r => setTimeout(r, 250)); if (stale()) return;
  await cross({ box: 'v10', fiber: 5, need: 2, title: `The still state at reading ${t}`, engine: 'Quantum Clock spectrum; history state of 25 readings', payload: { reading: t, degrees: deg, fade: PI.str(PI.fromDouble(d)), residual: side.still.toExponential(3) },
    statement: [`degrees ${t} = ${Math.round(deg)}`, real([[t, d]]), `(tau (sqrt (1 - filed ${t}%nat)) = INR ${t}%nat)%R`], tactics: [`first [lazy; reflexivity | apply reads_all; lazy; reflexivity | apply one_state].`], done: 'Hand, fade and ledger proved' });
});

// 6 · any other engine, through a packet
const RATE = { '15/17': [15n, 17n, 15n, 17n] };
async function packet() {
  try {
    const p = JSON.parse($('pk').value), big = v => { if (!/^\d{1,40}$/.test(String(v))) throw Error('values must be whole numbers written as text'); return BigInt(v); };
    if (p.schema !== 'callosum-packet/1' || !Array.isArray(p.tube) || !p.tube.length || p.tube.length > 40) throw Error('expected a callosum-packet/1 with 1 to 40 pairs');
    const rate = p.rate.map(big), s = big(p.scale), t = p.tube.map(x => x.map(big)); if (rate.length !== 4 || !rate[1] || !rate[3] || t.some(x => x.length !== 2)) throw Error('the rate needs four numbers and each entry two');
    await cross({ box: 'v7', fiber: 1, need: 1, title: `Packet from ${String(p.engine || 'another engine').slice(0, 60)}`, engine: String(p.engine || 'unnamed').slice(0, 120), payload: p, statement: `trace ${rate.join(' ')} ${t.length}%nat (${s}, ${s}) = ${pairs(t)}`, tactics: LAZY, done: `${t.length} imported values proved` });
  } catch (e) { verdict('v7', 'no', 'Unreadable packet: ' + e.message); }
}
const sample = () => JSON.stringify({ schema: 'callosum-packet/1', engine: 'this page', rate: ['15', '17', '15', '17'], scale: String(S), tube: trace(RATE['15/17'], 6).map(x => x.map(String)) }, null, 1);
const WL = `(* Wolfram Language: compute 20 steps exactly and write a packet for the kernel. *)
s = 10^9;
step[{lo_, hi_}] := {Quotient[15 lo, 17], Quotient[15 hi, 17] + 1};
tube = Rest[NestList[step, {s, s}, 20]];
pair[{a_, b_}] := "[\\"" <> ToString[a] <> "\\",\\"" <> ToString[b] <> "\\"]";
packet = "{\\"schema\\":\\"callosum-packet/1\\",\\"engine\\":\\"Wolfram Language\\",\\"rate\\":[\\"15\\",\\"17\\",\\"15\\",\\"17\\"],\\"scale\\":\\"" <>
  ToString[s] <> "\\",\\"tube\\":[" <> StringRiffle[pair /@ tube, ","] <> "]}";
Print[packet]
`;
const save = (name, body, type = 'text/plain') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

// 7 · the clock's own certificate, and the compiler record
$('cert').onclick = async () => { $('cert').disabled = true; $('certo').textContent = 'Running 48 checks'; await new Promise(r => setTimeout(r, 40));
  try { const golden = await (await fetch(ENGINE + '../data/golden.json')).json(), r = await CERT.runCertificate({ golden }); const by = {}; for (const c of r.checks) { const k = c.evidence || c.class || c.cls || 'E1'; by[k] = (by[k] || 0) + 1; }
    $('certo').textContent = r.status + ' in ' + secs(r.elapsed_ms); record({ title: `Clock certificate, ${r.status}`, engine: r.engine, fiber: 4, tag: 'E1', verdict: 'computed', payload: { id: r.certificate_code, digest: r.digest, passed: r.passed, total: r.total } }); pulse(4); } catch (e) { $('certo').textContent = 'Could not run: ' + e.message; } $('cert').disabled = false; };
fetch('../Identity/site/proof/research-campaign/results.json').then(r => r.ok ? r.json() : null).then(d => { if (!d) return; let p = 0, na = 0, bad = 0; for (const k of Object.values(d.results)) for (const v of Object.values(k)) { if (v === 'pass') p++; else if (/fail/.test(v)) bad++; else na++; } $('camp').textContent = `${p} passed, ${na} not applicable, ${bad} failed`; $('campd').textContent = d.date; $('campl').href = d.run; record({ title: `Research campaign, ${p} stages passed`, engine: 'GitHub Actions: Python, Lean, Coq, quantum, Lie', fiber: 4, tag: 'E1', verdict: 'imported', payload: { run: d.run, date: d.date, source_commit: d.source_commit } }); }).catch(() => {});

// 8 · Lean, through LATENT's installed runtime
let lean = null;
async function leanReady() { if (!crossOriginIsolated) return false; try { return (await fetch('./runtime-manifest.json', { method: 'HEAD' })).ok || (await fetch('./node_modules/lean4.js/src/lean4.js', { method: 'HEAD' })).ok; } catch { return false; } }
$('lean').onclick = async () => { $('lean').disabled = true; try {
    if (!await leanReady()) { verdict('v8', 'wait', 'Preparing'); const b = await import('./runtime-install.js'); const s = { set textContent(v) { verdict('v8', 'wait', v); } }; await b.bootstrap(s); if (!await leanReady()) { verdict('v8', 'wait', 'Install the proof runtime in LATENT once, then return here'); $('leanlink').hidden = false; return; } }
    verdict('v8', 'busy', 'Lean is checking. This takes a few minutes'); pulse(2); const code = await (await fetch('./Callosum.lean')).text(), t = performance.now(); const { Lean4 } = await import('./node_modules/lean4.js/src/lean4.js');
    lean ||= new Lean4({ basePath: new URL('./lean-wasm', location.href).href, timeout: 900000 }); await lean.init(); const r = await lean.run(code, { flags: ['--json'] }), ok = r.exitCode === 0;
    verdict('v8', ok ? 'yes' : 'no', ok ? `Lean accepts all four theorems, ${secs(performance.now() - t)}` : 'Lean refused the file'); record({ title: 'Lean checks the same tube', engine: 'Lean 4 (lean4.js 0.0.2)', fiber: 2, tag: ok ? 'E0' : 'E1', verdict: ok ? 'proved' : 'refused', payload: { source_sha256: await sha256(code) } });
  } catch (e) { verdict('v8', 'no', e.message); } finally { $('lean').disabled = false; } };

// ── waking the kernel ─────────────────────────────────────────────────────────
$('wake').onclick = async () => {
  $('wake').disabled = true; const bar = $('bar'), say = t => { $('state').textContent = t; }, t0 = performance.now();
  try {
    await kernel.boot(say); const src = await (await fetch('./Callosum.v')).text(), cut = src.indexOf('Require Import Reals'), a = src.slice(0, cut), b = src.slice(cut);
    say('Proving the exact part'); await kernel.load(a, (i, n) => { bar.style.width = 30 * i / n + '%'; }); stage = 1; await core(); await packet(); say('Proving the real part');
    await kernel.load(b, (i, n, s) => { bar.style.width = 30 + 70 * i / n + '%'; const m = /^(?:Theorem|Lemma) (\w+)/.exec(s); if (m) say('Proving ' + m[1].replaceAll('_', ' ')); }); await kernel.load('Open Scope Z_scope.');
    stage = 2; bar.style.width = '100%'; document.body.classList.add('awake'); $('wake').hidden = true; say(`Awake. ${(src.match(/^(Theorem|Lemma) /gm) || []).length} theorems proved on this device in ${secs(performance.now() - t0)}`);
    record({ title: 'Theorem file proved', engine: 'Callosum.v', fiber: 2, tag: 'E0', verdict: 'proved', payload: { source_sha256: await sha256(src) } });
    decay(); clock(); keep(); pie(); dial(); if (placed) order();
  } catch (e) { say(e.message + '. Try again, or install the runtime in LATENT.'); $('wake').disabled = false; $('wake').hidden = false; }
};
$('n').oninput = decay; $('N').oninput = clock; $('c').oninput = $('g').oninput = keep; $('d').oninput = pie;
$('alter').onclick = () => { wrongDecay = !wrongDecay; $('alter').setAttribute('aria-pressed', wrongDecay); $('alter').textContent = wrongDecay ? 'Restore the true value' : 'Alter one value by 0.01%'; decay(); };
$('r').oninput = dial; $('order').onclick = order; $('shuffle').onclick = shuffle;
$('cut').onclick = () => { linked = !linked; $('cut').setAttribute('aria-pressed', !linked); $('cut').textContent = linked ? 'Cut the link to the clock' : 'Restore the link'; dial(); };
$('send').onclick = packet; $('pk').value = sample(); $('wl').onclick = () => save('callosum-packet.wl', WL);
$('export').onclick = () => save('callosum-receipt.json', JSON.stringify({ schema: 'callosum-receipt/1', crossings: chain }, (k, v) => typeof v === 'bigint' ? String(v) : v, 1), 'application/json');
decay(); clock(); keep(); pie(); core(); shuffle(); dial();
window.callosum = { chain, kernel, WL, get stage() { return stage; } };
