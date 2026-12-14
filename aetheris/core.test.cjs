// AETHERIS · KernelOS core tests.   Run: node --test aetheris/core.test.cjs   (Node 22+)
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { join } = require('node:path');
const C = require('./core.js');

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} |${a} − ${b}| > ${tol}`);
const plain = (v) => (v instanceof C.PyFloat ? v.v : v);

/* ── canonical encoding: byte-compatible with src/aetheris/model.py digest_data ── */

test('SHA-256 matches FIPS 180-4 vectors and node:crypto', () => {
  assert.equal(C.sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(C.sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  let long = '';
  for (let i = 0; i < 100000; i++) long += String.fromCharCode(32 + ((i * 7919) % 900));
  assert.equal(C.sha256Hex(long), createHash('sha256').update(long, 'utf8').digest('hex'));
});

test('float repr is CPython repr (vectors produced by Python 3)', () => {
  const vectors = [
    [0.1, '0.1'], [1e-05, '1e-05'], [1e16, '1e+16'], [1e15, '1000000000000000.0'], [47, '47.0'], [-0, '-0.0'],
    [0.30000000000000004, '0.30000000000000004'], [5e-324, '5e-324'], [1.7976931348623157e308, '1.7976931348623157e+308'],
    [123456789, '123456789.0'], [0.0001, '0.0001'], [15 / 17, '0.8823529411764706'], [1 / 99144, '1.0086339062373921e-05'],
    [47 / 125, '0.376'], [2.5e-08, '2.5e-08'], [-1234.5, '-1234.5'], [6.02214076e23, '6.02214076e+23'], [1e21, '1e+21'],
    [1 / 3, '0.3333333333333333'],
  ];
  for (const [x, want] of vectors) assert.equal(C.pyFloatRepr(x), want, String(x));
});

test('canonical JSON equals json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False)', () => {
  const obj = { b: [1, C.F(2), { z: null, a: true }], a: 'Ω = 47/125 · ψ', c: 1e-05, d: { y: C.F(-0), x: 15 / 17 } };
  const want = '{"a":"Ω = 47/125 · ψ","b":[1,2.0,{"a":true,"z":null}],"c":1e-05,"d":{"x":0.8823529411764706,"y":-0.0}}';
  assert.equal(C.canonicalJSON(obj), want);
  assert.equal(C.digestData(obj), '354ce054850247da6cf71462348cd951b44a9993a516fe6476bcb0243f8eec96');
  assert.equal(C.canonicalJSON({ v: C.F(NaN) }), '{"v":{"__float__":"nan"}}');
});

/* ── deterministic elementary functions ── */

test('deterministic sin/cos/exp/log stay within ~2 ulp of the engine and hit exact anchors', () => {
  const ulp = (a, b) => (a === b ? 0 : Math.abs(a - b) / (Math.max(Math.abs(a), Math.abs(b)) * 2.220446049250313e-16));
  const rnd = C.mulberry32(2026);
  let worst = 0, worstAbs = 0;
  for (let i = 0; i < 50000; i++) {
    const x = (rnd() * 2 - 1) * 1500;
    worstAbs = Math.max(worstAbs, Math.abs(C.DM.sin(x) - Math.sin(x)), Math.abs(C.DM.cos(x) - Math.cos(x)));
    const y = (rnd() * 2 - 1) * 50;
    worst = Math.max(worst, ulp(C.DM.exp(y), Math.exp(y)));
    const z = Math.exp((rnd() * 2 - 1) * 200);
    worst = Math.max(worst, ulp(C.DM.log(z), Math.log(z)));
  }
  assert.ok(worst <= 3, `exp/log worst ${worst} ulp`);
  assert.ok(worstAbs <= 4e-16, `sin/cos worst |Δ| ${worstAbs}`);
  assert.equal(C.DM.exp(0), 1);
  assert.equal(C.DM.log(1), 0);
  assert.equal(C.DM.sin(0), 0);
  assert.equal(C.DM.cos(0), 1);
  close(C.DM.asin(0.5), Math.PI / 6, 1e-15);
});

/* ── 125 → 47 ── */

const bundle = C.kernelBundle();

test('exact census (E0): sectors, moments, selector, kernel, contraction constants', () => {
  const c = bundle.census;
  assert.equal(c.carrier_dimension, 125);
  assert.deepEqual(c.sectors.map((s) => s.lambda), [0, 2, 6, 12, 20, 30, 42]);
  assert.deepEqual(c.sectors.map((s) => s.spin_multiplicity), [1, 3, 5, 4, 3, 2, 1]);
  assert.deepEqual(c.sectors.map((s) => s.dimension), [1, 9, 25, 28, 27, 22, 13]);
  assert.equal(c.moments.mu.text, '18');
  assert.equal(c.moments.variance.text, '144');
  assert.deepEqual(c.selector_roots, [6, 30]);
  assert.equal(c.kernel_dimension, 47);
  assert.equal(c.coherence_fraction.text, '47/125');
  assert.deepEqual(c.k2_spectrum, [0, 11664, 12544, 19600, 32400, 186624]);
  assert.equal(c.k_spectral_norm, 432);
  assert.equal(c.eps_star.text, '1/99144');
  assert.equal(c.rho_star.text, '15/17');
  assert.equal(c.projector_closed_form.shift, 31);
  assert.equal(c.projector_closed_form.denominator, 1814400);
});

test('float64 projector (E1): rank 47, idempotent, annihilated by K, equals the Lagrange sum P6 + P30', () => {
  const p = bundle.projector;
  close(p.trace, 47, 1e-9, 'trace');
  assert.ok(p.idempotence < 1e-10, `idempotence ${p.idempotence}`);
  assert.ok(p.residual < 1e-12, `residual ${p.residual}`);
  assert.ok(p.symmetry < 1e-12 && p.commutator < 1e-12);
  const { n, C: Cas, P } = bundle.kernel;
  const lambdas = [0, 2, 6, 12, 20, 30, 42];
  const sector = (l) => {
    let M = null;
    for (const m of lambdas) {
      if (m === l) continue;
      const F = Cas.map((v, i) => (v - (i % (n + 1) === 0 ? m : 0)) / (l - m));
      M = M ? C.matmul(M, F, n) : F;
    }
    return M;
  };
  const traces = [], P6 = sector(6), P30 = sector(30);
  for (const l of lambdas) { const S = sector(l); let t = 0; for (let i = 0; i < n; i++) t += S[i * n + i]; traces.push(Math.round(t * 1e6) / 1e6); }
  assert.deepEqual(traces, [1, 9, 25, 28, 27, 22, 13]);
  let diff = 0;
  for (let i = 0; i < n * n; i++) diff = Math.max(diff, Math.abs(P[i] - P6[i] - P30[i]));
  assert.ok(diff < 1e-9, `closed form vs Lagrange ${diff}`);
});

test('contraction Γ* = I − K²/99144 converges at 15/17 per pass', () => {
  close(bundle.contraction.rate, 15 / 17, 1e-4, 'rate');
  assert.ok(bundle.contraction.errs[240] < 1e-12);
});

/* ── waveforge.fdtd ── */

test('Yee lattice: CFL margin, bounded energy, PML absorption', () => {
  const w = new C.Waveforge({ geometry: 'open', amp: 0 });
  assert.ok(w.courant() < 1);
  const { M, pml: L } = w;
  for (let y = 0; y < w.N; y++) for (let x = 0; x < w.N; x++) {
    const r2 = (x - 48) ** 2 + (y - 48) ** 2, v = Math.exp(-r2 / 18), i = (y + L) * M + x + L;
    w.ez[i] = v; w.ezx[i] = v / 2; w.ezy[i] = v / 2;
  }
  const e0 = w.energy();
  let peak = e0;
  for (let n = 0; n < 1600; n++) { w.step(); peak = Math.max(peak, w.energy()); }
  assert.ok(peak < 1.5 * e0, `energy grew: ${peak} vs ${e0}`);
  assert.ok(w.energy() < 1e-3 * e0, `PML left ${w.energy() / e0} of the initial energy`);
});

test('double slit: mirror symmetry and agreement with the Huygens slit model', () => {
  const run = new C.Run();
  run.advance(2400);
  const f = run.field, N = f.N;
  let asym = 0, scale = 0;
  for (let x = 0; x < N; x++) for (let d = 1; d < 40; d++) {
    asym = Math.max(asym, Math.abs(f.at(x, f.cy + d) - f.at(x, f.cy - d)));
    scale = Math.max(scale, Math.abs(f.at(x, f.cy + d)));
  }
  assert.ok(asym / scale < 1e-3, `mirror asymmetry ${asym / scale}`);
  let imax = 0;
  for (const v of f.intensity) imax = Math.max(imax, v);
  const r = C.pearson(Array.from(f.intensity, (v) => v / imax), f.screenModel(), 4, N - 4);
  assert.ok(r > 0.99, `screen correlation ${r}`);
});

test('magnetic Gauss law: ∇·H stays at rounding level for every material, geometry and source, and catches a corrupted H', () => {
  const cases = [
    [{}, null],
    [{ N: 128, material: 'glass', geometry: 'triple', f: 0.11, slitWidth: 13 }, [0.37, 0.7]],
    [{ N: 64, material: 'water', geometry: 'single', f: 0.045 }, [0.6, 0.2]],
    [{ geometry: 'open' }, [0.5, 0.5]],
  ];
  for (const [o, src] of cases) {
    const w = new C.Waveforge(o);
    if (src) w.setSource(src[0], src[1]);
    for (let n = 0; n < 1500; n++) { if (n === 700) w.addPulse(); w.step(); }
    assert.ok(w.magneticDivergence() < 1e-12, `${JSON.stringify(o)}: ∇·H ${w.magneticDivergence()}`);
  }
  const w = new C.Waveforge({});
  for (let n = 0; n < 400; n++) w.step();
  w.hx[(w.pml + 30) * w.M + w.pml + 30] += 1e-6;
  assert.ok(w.magneticDivergence() > 1e-10, 'a single corrupted H value must break the law');
});

test('Huygens verdict only where the slit model holds; elsewhere the agreement is reported, not judged', () => {
  const at = (o, x, y) => { const w = new C.Waveforge(o); if (x !== undefined) w.setSource(x / w.N, y / w.N); return w; };
  assert.equal(at({}).huygensDomain(), null);
  assert.equal(at({ N: 64 }).huygensDomain(), null);
  assert.equal(at({ f: 0.09 }).huygensDomain(), null);
  assert.match(at({}, 34, 59).huygensDomain(), /half a wavelength/);   // the phone run of 14 Dec 2026
  assert.match(at({}, 22, 66).huygensDomain(), /18°/);
  assert.match(at({}, 60, 48).huygensDomain(), /beyond the barrier/);
  assert.match(at({ geometry: 'triple' }).huygensDomain(), /double slit only/);
  assert.match(at({ material: 'glass' }).huygensDomain(), /vacuum only/);
  assert.match(at({ f: 0.0925 }).huygensDomain(), /second mode/);
  assert.match(at({ slitWidth: 9, f: 0.05 }).huygensDomain(), /second mode/);
  assert.match(at({ slitSep: 10 }).huygensDomain(), /thin wall/);
  // corners of the domain, each covered by the validation sweep: the model holds at r ≥ 0.9
  for (const [o, gapL, deg] of [
    [{ N: 64, f: 0.045, slitWidth: 7, slitSep: 24 }, 0.5, 18],
    [{ N: 128, f: 0.09, slitWidth: 7, slitSep: 36 }, 0.5, 18],
    [{ N: 96, f: 0.11, slitWidth: 5, slitSep: 12 }, 1.0, 12],
    [{ N: 96, f: 0.06, slitWidth: 3, slitSep: 36 }, 1.5, 18],
  ]) {
    const p = at(o), x = Math.floor(p.xb - 0.5 - gapL / o.f), y = p.cy + Math.floor(Math.tan(deg * Math.PI / 180) * (p.xb - 0.5 - x));
    const w = at(o, x, y);
    assert.equal(w.huygensDomain(), null, JSON.stringify(o));
    for (let n = 0; n < 1000; n++) w.step();
    let imax = 0;
    for (const v of w.intensity) imax = Math.max(imax, v);
    const r = C.pearson(Array.from(w.intensity, (v) => v / imax), w.screenModel(), 4, w.N - 4);
    assert.ok(r >= 0.9, `${JSON.stringify(o)} source (${x}, ${y}): r = ${r}`);
  }
});

test('the phone passport of 14 Dec 2026 (v0.2.0, FAIL) still verifies, and its inputs pass under the corrected check', () => {
  const doc = C.parsePassport(readFileSync(join(__dirname, 'fixtures', 'passport-phone-step4800-v0.2.0.json'), 'utf8'));
  assert.ok(C.verifyCertificate(doc.certificate), 'integrity holds whatever the verdict');
  assert.equal(doc.certificate.status, 'FAIL');
  const pkt = doc.input_packet;
  const ip = Object.fromEntries(Object.entries(pkt.payload.initial_params).map(([k, v]) => [k, plain(v)]));
  const seals = new Set(doc.chain.filter((c) => c.kind === 'sealed').map((c) => c.step));
  const chain = [];
  C.Run.replay(ip, pkt.payload.initial_source.map(plain), pkt.payload.events, pkt.payload.step, (r) => {
    if (seals.has(r.step) || r.step % C.CHECKPOINT === 0) chain.push(C.certify(r, bundle, { parentCertificate: chain[chain.length - 1] || null, surface: pkt.metadata.surface }));
  });
  assert.deepEqual(chain.map((c) => c.status), doc.chain.map(() => 'PASS'));
  for (const cert of chain) {
    const fd = C.toPlain(cert.receipts.find((r) => r.module === 'waveforge.fdtd'));
    assert.ok(!fd.checks.some((c) => c.name === 'screen_matches_huygens_model'));
    assert.ok(fd.checks.find((c) => c.name === 'magnetic_gauss_law').passed);
  }
  const at3600 = C.toPlain(chain[2].receipts.find((r) => r.module === 'waveforge.fdtd')).measurements;
  assert.equal(at3600.huygens_domain, 'source within half a wavelength of the barrier');
});

/* ── register.lindblad ── */

const still = [0, 0, 0];
function evolve(reg, steps, dt = 0.45, drive) {
  let t = 0;
  for (let n = 0; n < steps; n++) {
    const a = drive ? drive(t) : still, b = drive ? drive(t + dt) : still;
    reg.advance(t, dt, a, b);
    t += dt;
  }
  return t;
}

test('amplitude damping: P(|1⟩) = e^(−t/T1)', () => {
  const reg = new C.Register({ T1: 100, T2: 200, J: 0, g: 0, init: 'ground' });
  reg.rr.fill(0); reg.ri.fill(0); reg.rr[4 * 9] = 1; // |100⟩
  const t = evolve(reg, 400);
  close(reg.observables().pops[4], Math.exp(-t / 100), 1e-10, 'P(|100⟩)');
});

test('dephasing: |ρ01| of qubit 0 = ½ e^(−t/T2)', () => {
  const reg = new C.Register({ T1: 100, T2: 80, J: 0, g: 0, init: 'plus' });
  const t = evolve(reg, 300);
  const { re, im } = reg.reduced([0]);
  close(Math.hypot(re[1], im[1]), 0.5 * Math.exp(-t / 80), 1e-10, '|ρ01|');
});

test('exchange: an excitation hops q0 → q1 as P = ½ sin²(√2·J·t)', () => {
  const J = 0.03;
  const reg = new C.Register({ T1: 1e12, T2: 2e12, J, g: 0, init: 'ground' });
  reg.rr.fill(0); reg.ri.fill(0); reg.rr[4 * 9] = 1;
  const t = evolve(reg, 150);
  close(reg.observables().pops[2], 0.5 * Math.sin(Math.SQRT2 * J * t) ** 2, 1e-8, 'P(|010⟩)');
});

test('resonant drive: steady state matches the Bloch-equation value (s/2)/(1+s), s = Ω²T1T2', () => {
  const omega = 2 * Math.PI * 0.075, E0 = 0.05, g = 0.4, T1 = 100, T2 = 80;
  const reg = new C.Register({ T1, T2, J: 0, g, omega, init: 'ground' });
  evolve(reg, 6000, 0.45, (t) => [E0 * Math.cos(omega * t), 0, 0]);
  const s = (g * E0) ** 2 * T1 * T2, want = (s / 2) / (1 + s);
  const got = [4, 5, 6, 7].reduce((acc, a) => acc + reg.observables().pops[a], 0);
  assert.ok(Math.abs(got - want) / want < 0.02, `P_e ${got} vs ${want}`);
});

test('the default run stays a density matrix: trace 1, Hermitian, positive', () => {
  for (const init of Object.keys(C.INITIAL_STATES)) {
    const run = new C.Run({ ...C.DEFAULTS, init });
    let worst = 1;
    for (let n = 0; n < 12; n++) { run.advance(100); worst = Math.min(worst, run.register.minEigenvalue()); }
    const o = run.register.observables();
    close(o.trace, 1, 1e-12, `${init} trace`);
    assert.ok(o.hermiticity < 1e-14, `${init} hermiticity`);
    assert.ok(worst > -1e-12, `${init} min eigenvalue ${worst}`);
  }
});

test('concurrence and entropy on states with known values', () => {
  const two = (amps) => { const re = new Float64Array(16), im = new Float64Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) re[i * 4 + j] = amps[i] * amps[j]; return { re, im }; };
  close(C.concurrence(two([Math.SQRT1_2, 0, 0, Math.SQRT1_2])), 1, 1e-10, 'Bell');
  close(C.concurrence(two([1, 0, 0, 0])), 0, 1e-10, 'product');
  const w = new C.Register({ init: 'w' });
  close(w.observables().concurrence01, 2 / 3, 1e-10, 'W reduced');
  const p = 0.6, wer = two([Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
  for (let i = 0; i < 16; i++) wer.re[i] *= p;
  for (let i = 0; i < 4; i++) wer.re[i * 5] += (1 - p) / 4;
  close(C.concurrence(wer), (3 * p - 1) / 2, 1e-10, 'Werner');
  close(C.binaryEntropy(0.5), 1, 1e-15);
});

test('Liouvillian L0 at J = 0 is the sum of three single-qubit spectra {0, −1/T1, −1/T2 ± iω}', () => {
  const omega = 2 * Math.PI * 0.075;
  const reg = new C.Register({ T1: 100, T2: 80, J: 0, omega });
  const sp = reg.liouvillianSpectrum();
  const one = [[0, 0], [-0.01, 0], [-0.0125, omega], [-0.0125, -omega]];
  const want = [];
  for (const a of one) for (const b of one) for (const c of one) want.push([a[0] + b[0] + c[0], a[1] + b[1] + c[1]]);
  const used = new Array(64).fill(false);
  for (const [r, i] of want) {
    let best = Infinity, k = -1;
    sp.eigenvalues.forEach((z, j) => { if (!used[j]) { const d = Math.hypot(z.re - r, z.im - i); if (d < best) { best = d; k = j; } } });
    used[k] = true;
    assert.ok(best < 1e-12, `eigenvalue ${r}+${i}i off by ${best}`);
  }
  close(sp.gap, 0.01, 1e-12, 'gap');
  assert.equal(sp.steadyStates, 1);
});

/* ── spectrum.pt ── */

test('PT dimer: phases, eigenvalues, closed-form norm against RK4', () => {
  assert.equal(C.ptSpectrum(0.35).phase, 'unbroken');
  close(C.ptSpectrum(0.35).eig[0].re, Math.sqrt(1 - 0.35 ** 2), 1e-15);
  assert.equal(C.ptSpectrum(1).phase, 'ep');
  assert.equal(C.ptSpectrum(1.4).phase, 'broken');
  close(C.ptSpectrum(1.4).eig[0].im, Math.sqrt(1.4 ** 2 - 1), 1e-15);
  for (const g of [0.35, 1, 1.4]) {
    const a = C.ptNorm(10, g), b = C.ptNormRK4(10, g);
    assert.ok(Math.abs(a - b) / Math.max(1, a) < 1e-8, `γ = ${g}: ${a} vs ${b}`);
  }
});

/* ── Citadel passport ── */

test('certificates are deterministic, chained, and tamper-evident', () => {
  const a = new C.Run(), b = new C.Run();
  a.advance(1200); b.advance(1200);
  const ca = C.certify(a, bundle, { surface: 'test' }), cb = C.certify(b, bundle, { surface: 'test' });
  assert.equal(ca.status, 'PASS');
  assert.deepEqual(ca.receipts.map((r) => [r.module, r.evidence_class, r.status]), [
    ['kartekeya.e47', 'E0', 'PASS'], ['e47.projector', 'E1', 'PASS'], ['e47.contraction', 'E1', 'PASS'],
    ['waveforge.fdtd', 'E2', 'PASS'], ['register.lindblad', 'E2', 'PASS'], ['spectrum.pt', 'E1', 'PASS'], ['citadel.passport', 'E1', 'PASS'],
  ]);
  assert.equal(ca.certificate_digest, cb.certificate_digest);
  assert.ok(C.verifyCertificate(ca));
  a.advance(1200);
  const next = C.certify(a, bundle, { parentCertificate: ca, surface: 'test' });
  assert.equal(next.input_packet.parent_digest, ca.certificate_digest);
  assert.equal(next.status, 'PASS');
  const forged = JSON.parse(JSON.stringify(C.toPlain(ca)));
  forged.receipts[0].measurements.coherence_fraction = '48/125';
  assert.equal(C.verifyCertificate(forged), false);
});

test('the committed Chromium passport verifies, and replaying its events reproduces every certificate', () => {
  const text = readFileSync(join(__dirname, 'fixtures', 'passport-chromium-step2400.json'), 'utf8');
  const doc = C.parsePassport(text);
  assert.ok(C.verifyCertificate(doc.certificate));
  const pkt = doc.input_packet;
  const content = { schema: pkt.schema, kind: pkt.kind, payload: pkt.payload, metadata: pkt.metadata, parent_digest: pkt.parent_digest, producer: pkt.producer };
  assert.equal(C.digestData(content), doc.certificate.input_digest);
  const ip = Object.fromEntries(Object.entries(pkt.payload.initial_params).map(([k, v]) => [k, plain(v)]));
  const chain = [];
  const surface = pkt.metadata.surface;
  const run = C.Run.replay(ip, pkt.payload.initial_source.map(plain), pkt.payload.events, pkt.payload.step, (r) => {
    if (r.step % C.CHECKPOINT === 0) chain.push(C.certify(r, bundle, { parentCertificate: chain[chain.length - 1] || null, surface }));
  });
  chain.push(C.certify(run, bundle, { parentCertificate: chain[chain.length - 1], surface }));
  assert.deepEqual(chain.map((c) => c.certificate_digest), doc.chain.map((c) => c.certificate_digest));
});
