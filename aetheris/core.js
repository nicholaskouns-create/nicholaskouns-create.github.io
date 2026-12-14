/* AETHERIS · KernelOS — computation core (no DOM).
 *
 * Browser: window.AetherisCore     Node: require('./core.js')
 *
 *  1. SHA-256 and Python-compatible canonical JSON (byte-identical to
 *     src/aetheris/model.py digest_data for plain JSON values)
 *  2. AETHERIS runtime contract: StatePacket → ModuleReceipt → ExecutionCertificate
 *  3. E47 kernel: exact weight census (E0) and float64 operators (E1)
 *  4. waveforge.fdtd: 2D Yee lattice, E_z polarization, split-field PML (E2)
 *  5. register.lindblad: three driven qubits with T1/T2 noise (E2)
 *  6. spectrum: PT dimer and the undriven Liouvillian L0 (E1)
 *  7. Run: deterministic field + register stepping with an event log
 *  8. certify(): the Citadel passport pipeline
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AetherisCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const APP_VERSION = '0.2.1';
  const TAU = 2 * Math.PI;


  /* ───────────────────────── 0. deterministic elementary functions ─────────────────────────
   * Engines may differ in the last bit of Math.sin/cos/exp/log (ECMAScript leaves them
   * implementation-approximated). Everything that feeds a certificate uses these instead:
   * they are built only from +, −, ×, ÷ and √, which every engine rounds identically, so a
   * run gives bit-identical state and digests in Chrome, Safari, Firefox and Node.
   * Measured against V8's Math: sin, cos and exp within 1 ulp, log 1.6 ulp, asin 2.2 ulp.
   *
   * The reduction constants and polynomial coefficients are taken from fdlibm:
   *   Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
   *   Developed at SunPro, a Sun Microsystems, Inc. business.
   *   Permission to use, copy, modify, and distribute this software is freely granted,
   *   provided that this notice is preserved.
   */
  const DM = (function () {
    const dv = new DataView(new ArrayBuffer(8));
    const pow2 = (k) => { dv.setUint32(0, ((k + 1023) << 20) >>> 0); dv.setUint32(4, 0); return dv.getFloat64(0); };
    const LN2_HI = 6.93147180369123816490e-01, LN2_LO = 1.90821492927058770002e-10, INV_LN2 = 1.44269504088896338700e+00;
    const INV_FACT = [1, 1, 1 / 2, 1 / 6, 1 / 24, 1 / 120, 1 / 720, 1 / 5040, 1 / 40320, 1 / 362880, 1 / 3628800, 1 / 39916800, 1 / 479001600, 1 / 6227020800, 1 / 87178291200];
    function exp(x) {
      if (x !== x) return NaN;
      if (x > 709.78) return Infinity;
      if (x < -745.13) return 0;
      const k = Math.round(x * INV_LN2);
      const r = (x - k * LN2_HI) - k * LN2_LO;
      let p = INV_FACT[14];
      for (let n = 13; n >= 0; n--) p = p * r + INV_FACT[n];
      if (k > 1023) return p * pow2(1023) * pow2(k - 1023);
      if (k < -1022) return p * pow2(-1022) * pow2(k + 1022);
      return p * pow2(k);
    }
    function log(x) {
      if (!(x > 0)) return x === 0 ? -Infinity : NaN;
      if (x === Infinity) return Infinity;
      let e = 0;
      if (x < 2.2250738585072014e-308) { x *= 18014398509481984; e = -54; } // 2^54
      dv.setFloat64(0, x);
      const hi = dv.getUint32(0);
      e += ((hi >>> 20) & 0x7ff) - 1023;
      dv.setUint32(0, ((hi & 0x000fffff) | 0x3ff00000) >>> 0);
      let m = dv.getFloat64(0);
      if (m > Math.SQRT2) { m /= 2; e += 1; }
      const s = (m - 1) / (m + 1), z = s * s;
      let q = 1 / 23;
      for (let n = 21; n >= 1; n -= 2) q = q * z + 1 / n;
      return e * LN2_HI + (2 * s * q + e * LN2_LO);
    }
    const PIO2_1 = 1.57079632673412561417e+00, PIO2_2 = 6.07710050630396597660e-11, PIO2_3 = 2.02226624871116645580e-21, TWO_OVER_PI = 6.36619772367581382433e-01;
    const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04, S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
    const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05, C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
    const ksin = (r) => { const z = r * r; return r + r * z * (S1 + z * (S2 + z * (S3 + z * (S4 + z * (S5 + z * S6))))); };
    const kcos = (r) => { const z = r * r; return 1 - 0.5 * z + z * z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6))))); };
    function reduce(x) {
      const n = Math.round(x * TWO_OVER_PI);
      return [((x - n * PIO2_1) - n * PIO2_2) - n * PIO2_3, ((n % 4) + 4) % 4];
    }
    function sin(x) {
      if (!Number.isFinite(x)) return NaN;
      const [r, q] = reduce(x);
      return q === 0 ? ksin(r) : q === 1 ? kcos(r) : q === 2 ? -ksin(r) : -kcos(r);
    }
    function cos(x) {
      if (!Number.isFinite(x)) return NaN;
      const [r, q] = reduce(x);
      return q === 0 ? kcos(r) : q === 1 ? -ksin(r) : q === 2 ? -kcos(r) : ksin(r);
    }
    /** asin on [0, 1) by Newton on sin(y) = c. */
    function asin(c) {
      if (c <= 0) return 0;
      if (c >= 1) return Math.PI / 2;
      let y = c;
      for (let i = 0; i < 40; i++) {
        const dy = (sin(y) - c) / cos(y);
        y -= dy;
        if (Math.abs(dy) <= 1e-17 * Math.max(1, y)) break;
      }
      return y;
    }
    const cosh = (x) => { const e = exp(x); return 0.5 * (e + 1 / e); };
    const sinh = (x) => (Math.abs(x) < 1e-5 ? x + x * x * x / 6 : 0.5 * (exp(x) - exp(-x)));
    return { exp, log, log2: (x) => log(x) * INV_LN2, sin, cos, asin, cosh, sinh, pow: (b, e) => exp(e * log(b)) };
  })();

  /* ───────────────────────── 1. SHA-256 · canonical JSON ───────────────────────── */

  const K256 = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function sha256Hex(input) {
    const msg = typeof input === 'string' ? new TextEncoder().encode(input) : input;
    const len = msg.length;
    const total = Math.ceil((len + 9) / 64) * 64;
    const buf = new Uint8Array(total);
    buf.set(msg);
    buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    const bits = len * 8;
    dv.setUint32(total - 8, Math.floor(bits / 0x100000000));
    dv.setUint32(total - 4, bits >>> 0);
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const W = new Uint32Array(64);
    for (let off = 0; off < total; off += 64) {
      for (let t = 0; t < 16; t++) W[t] = dv.getUint32(off + 4 * t);
      for (let t = 16; t < 64; t++) {
        const x = W[t - 15], y = W[t - 2];
        const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let t = 0; t < 64; t++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K256[t] + W[t]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    let hex = '';
    for (let i = 0; i < 8; i++) hex += H[i].toString(16).padStart(8, '0');
    return hex;
  }

  /** Marks a value as a Python float, so 47 serializes as 47.0 (as Python would). */
  class PyFloat { constructor(v) { this.v = +v; } }
  const F = (v) => new PyFloat(v);

  function shortestDigits(ax) {
    const s = String(ax);
    let mant = s, exp10 = 0;
    const e = s.indexOf('e');
    if (e >= 0) { mant = s.slice(0, e); exp10 = parseInt(s.slice(e + 1), 10); }
    const point = mant.indexOf('.');
    const intPart = point >= 0 ? mant.slice(0, point) : mant;
    const all = intPart + (point >= 0 ? mant.slice(point + 1) : '');
    let fz = 0;
    while (fz < all.length && all[fz] === '0') fz++;
    return { digits: all.slice(fz).replace(/0+$/, ''), exp: exp10 + intPart.length - fz - 1 };
  }

  /** repr(float) exactly as CPython prints it (shortest round-trip digits). */
  function pyFloatRepr(x) {
    if (Object.is(x, -0)) return '-0.0';
    if (x === 0) return '0.0';
    const { digits, exp } = shortestDigits(Math.abs(x));
    let body;
    if (exp < -4 || exp >= 16) {
      const m = digits.length > 1 ? digits[0] + '.' + digits.slice(1) : digits;
      body = m + 'e' + (exp < 0 ? '-' : '+') + String(Math.abs(exp)).padStart(2, '0');
    } else if (exp >= 0) {
      body = digits.length <= exp + 1
        ? digits + '0'.repeat(exp + 1 - digits.length) + '.0'
        : digits.slice(0, exp + 1) + '.' + digits.slice(exp + 1);
    } else {
      body = '0.' + '0'.repeat(-exp - 1) + digits;
    }
    return (x < 0 ? '-' : '') + body;
  }

  function floatToken(x) {
    if (Number.isNaN(x)) return canonicalJSON({ __float__: 'nan' });
    if (!Number.isFinite(x)) return canonicalJSON({ __float__: x > 0 ? 'inf' : '-inf' });
    return pyFloatRepr(x);
  }

  /** json.dumps(canonicalize(v), sort_keys=True, separators=(",", ":"), ensure_ascii=False). */
  function canonicalJSON(v) {
    if (v === null || v === undefined) return 'null';
    if (v instanceof PyFloat) return floatToken(v.v);
    switch (typeof v) {
      case 'boolean': return v ? 'true' : 'false';
      case 'number': return Number.isInteger(v) && Math.abs(v) < 1e21 ? String(v === 0 ? 0 : v) : floatToken(v);
      case 'string': return JSON.stringify(v);
      case 'bigint': return v.toString();
      default: break;
    }
    if (Array.isArray(v) || ArrayBuffer.isView(v)) return '[' + Array.from(v, canonicalJSON).join(',') + ']';
    const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJSON(v[k])).join(',') + '}';
  }

  /** Plain JSON-ready value with PyFloat markers resolved (for files and display). */
  function toPlain(v) {
    if (v instanceof PyFloat) return Number.isFinite(v.v) ? v.v : { __float__: Number.isNaN(v.v) ? 'nan' : v.v > 0 ? 'inf' : '-inf' };
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v) || ArrayBuffer.isView(v)) return Array.from(v, toPlain);
    const out = {};
    for (const k of Object.keys(v).sort()) if (v[k] !== undefined) out[k] = toPlain(v[k]);
    return out;
  }

  /** JSON text whose floats keep Python's repr (so 47.0 stays 47.0 in the file). */
  function prettyJSON(v, indent = 2, depth = 0) {
    const pad = ' '.repeat(indent * (depth + 1)), end = ' '.repeat(indent * depth);
    if (v === null || v === undefined || v instanceof PyFloat || typeof v !== 'object') return canonicalJSON(v);
    if (Array.isArray(v) || ArrayBuffer.isView(v)) {
      const items = Array.from(v);
      if (!items.length) return '[]';
      if (items.every((x) => x === null || typeof x !== 'object' || x instanceof PyFloat)) return '[' + items.map(canonicalJSON).join(', ') + ']';
      return '[\n' + items.map((x) => pad + prettyJSON(x, indent, depth + 1)).join(',\n') + '\n' + end + ']';
    }
    const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
    if (!keys.length) return '{}';
    return '{\n' + keys.map((k) => pad + JSON.stringify(k) + ': ' + prettyJSON(v[k], indent, depth + 1)).join(',\n') + '\n' + end + '}';
  }

  const digestData = (v) => sha256Hex(canonicalJSON(v));

  /** JSON.parse that keeps Python's int/float distinction (47.0 stays a float), for verifying saved passports. */
  function parsePassport(text) {
    return JSON.parse(text, function (key, value, context) {
      if (typeof value === 'number' && context && typeof context.source === 'string' && /[.eE]/.test(context.source)) return F(value);
      return value;
    });
  }

  /* ───────────────────────── 2. AETHERIS runtime contract ───────────────────────── */

  const STATE_SCHEMA = 'aetheris.state/0.1';
  const CERTIFICATE_SCHEMA = 'aetheris.certificate/0.1';
  const RUNTIME_VERSION = '0.1.0';

  function makePacket({ kind, payload, metadata = {}, parent_digest = null, producer = null }) {
    const content = { schema: STATE_SCHEMA, kind, payload, metadata, parent_digest, producer };
    return Object.freeze({ ...content, digest: digestData(content) });
  }

  function evolvePacket(packet, { producer, payload, metadata, kind }) {
    return makePacket({
      kind: kind || packet.kind,
      payload: payload === undefined ? packet.payload : payload,
      metadata: metadata === undefined ? packet.metadata : metadata,
      parent_digest: packet.digest,
      producer,
    });
  }

  function check(name, passed, observed, expected, tolerance, evidence_class) {
    return {
      name,
      passed: !!passed,
      observed: observed === undefined ? null : observed,
      expected: expected === undefined ? null : expected,
      tolerance: tolerance === undefined || tolerance === null ? null : F(tolerance),
      evidence_class,
    };
  }

  /** Mirrors AetherisRuntime.execute: stop on the first failing module. */
  function runPipeline(input, modules) {
    let current = input;
    const receipts = [];
    for (const mod of modules) {
      const inputDigest = current.digest;
      let result;
      try {
        result = mod.execute(current);
      } catch (err) {
        result = { checks: [check('module_execution', false, String(err && err.message || err), 'successful execution', null, mod.evidence_class)], measurements: {}, failed: true };
      }
      if (!result.failed) current = evolvePacket(current, { producer: mod.name, payload: { ...current.payload, [mod.name]: result.payload || {} } });
      const status = result.checks.every((c) => c.passed) ? 'PASS' : 'FAIL';
      receipts.push({
        module: mod.name,
        version: mod.version,
        evidence_class: mod.evidence_class,
        input_digest: inputDigest,
        output_digest: result.failed ? inputDigest : current.digest,
        status,
        checks: result.checks,
        measurements: result.measurements || {},
      });
      if (status === 'FAIL') break;
    }
    const unsigned = {
      schema: CERTIFICATE_SCHEMA,
      runtime_version: RUNTIME_VERSION,
      pipeline: modules.map((m) => m.name),
      input_digest: input.digest,
      output_digest: current.digest,
      status: receipts.every((r) => r.status === 'PASS') && receipts.length === modules.length ? 'PASS' : 'FAIL',
      receipts,
    };
    return { ...unsigned, certificate_digest: digestData(unsigned) };
  }

  function verifyCertificate(cert) {
    const unsigned = { ...cert };
    delete unsigned.certificate_digest;
    return digestData(unsigned) === cert.certificate_digest;
  }

  /* ───────────────────────── small linear algebra ───────────────────────── */

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gaussVector(n, seed) {
    const rnd = mulberry32(seed);
    const v = new Float64Array(n);
    for (let i = 0; i < n; i += 2) {
      const u = Math.max(rnd(), 1e-300), w = rnd();
      const r = Math.sqrt(-2 * DM.log(u));
      v[i] = r * DM.cos(TAU * w);
      if (i + 1 < n) v[i + 1] = r * DM.sin(TAU * w);
    }
    return v;
  }

  function matmul(A, B, n) {
    const C = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      const ci = i * n;
      for (let k = 0; k < n; k++) {
        const a = A[ci + k];
        if (a === 0) continue;
        const bk = k * n;
        for (let j = 0; j < n; j++) C[ci + j] += a * B[bk + j];
      }
    }
    return C;
  }

  function matvec(A, x, n, out) {
    const y = out || new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      const r = i * n;
      for (let j = 0; j < n; j++) s += A[r + j] * x[j];
      y[i] = s;
    }
    return y;
  }

  const norm2 = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s); };
  const frob = (A) => norm2(A);

  function transpose(A, n) {
    const T = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) T[j * n + i] = A[i * n + j];
    return T;
  }

  /** M ← M·(C − sI), all polynomials in C commute. */
  function mulShift(M, C, s, n) {
    const P = matmul(M, C, n);
    for (let i = 0; i < n * n; i++) P[i] -= s * M[i];
    return P;
  }

  /** Cyclic Jacobi for a real symmetric n×n matrix. */
  function jacobiEigen(Ain, n, wantVectors) {
    const A = Float64Array.from(Ain);
    const V = wantVectors ? new Float64Array(n * n) : null;
    if (V) for (let i = 0; i < n; i++) V[i * n + i] = 1;
    let scale = 0;
    for (let i = 0; i < n * n; i++) scale = Math.max(scale, Math.abs(A[i]));
    if (scale === 0) return { values: new Float64Array(n), vectors: V };
    for (let sweep = 0; sweep < 64; sweep++) {
      let off = 0;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p * n + q] * A[p * n + q];
      if (off <= 1e-30 * scale * scale) break;
      for (let p = 0; p < n; p++) {
        for (let q = p + 1; q < n; q++) {
          const apq = A[p * n + q];
          if (Math.abs(apq) < 1e-300) continue;
          const app = A[p * n + p], aqq = A[q * n + q];
          const theta = (aqq - app) / (2 * apq);
          const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
          const c = 1 / Math.sqrt(t * t + 1), s = t * c;
          for (let k = 0; k < n; k++) {
            const akp = A[k * n + p], akq = A[k * n + q];
            A[k * n + p] = c * akp - s * akq;
            A[k * n + q] = s * akp + c * akq;
          }
          for (let k = 0; k < n; k++) {
            const apk = A[p * n + k], aqk = A[q * n + k];
            A[p * n + k] = c * apk - s * aqk;
            A[q * n + k] = s * apk + c * aqk;
          }
          if (V) {
            for (let k = 0; k < n; k++) {
              const vkp = V[k * n + p], vkq = V[k * n + q];
              V[k * n + p] = c * vkp - s * vkq;
              V[k * n + q] = s * vkp + c * vkq;
            }
          }
        }
      }
    }
    const values = new Float64Array(n);
    for (let i = 0; i < n; i++) values[i] = A[i * n + i];
    return { values, vectors: V };
  }

  /** Real embedding [[A,−B],[B,A]] of the Hermitian matrix A + iB. */
  function hermitianEmbed(re, im, n) {
    const m = 2 * n, M = new Float64Array(m * m);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const a = re[i * n + j], b = im[i * n + j];
        M[i * m + j] = a; M[(i + n) * m + j + n] = a;
        M[i * m + j + n] = -b; M[(i + n) * m + j] = b;
      }
    }
    return M;
  }

  /** Eigenvalues of a Hermitian matrix, descending (each embedded value appears twice). */
  function hermitianEigenvalues(re, im, n) {
    const { values } = jacobiEigen(hermitianEmbed(re, im, n), 2 * n, false);
    const sorted = Array.from(values).sort((a, b) => b - a);
    const out = [];
    for (let i = 0; i < 2 * n; i += 2) out.push((sorted[i] + sorted[i + 1]) / 2);
    return out;
  }

  function hermitianSqrt(re, im, n) {
    const m = 2 * n;
    const { values, vectors: V } = jacobiEigen(hermitianEmbed(re, im, n), m, true);
    const S = new Float64Array(m * m);
    for (let k = 0; k < m; k++) {
      const s = Math.sqrt(Math.max(0, values[k]));
      if (s === 0) continue;
      for (let i = 0; i < m; i++) {
        const vik = V[i * m + k] * s;
        if (vik === 0) continue;
        for (let j = 0; j < m; j++) S[i * m + j] += vik * V[j * m + k];
      }
    }
    const sr = new Float64Array(n * n), si = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { sr[i * n + j] = S[i * m + j]; si[i * n + j] = S[(i + n) * m + j]; }
    return { re: sr, im: si };
  }

  function cmatmul(ar, ai, br, bi, n) {
    const cr = new Float64Array(n * n), ci = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < n; k++) {
        const xr = ar[i * n + k], xi = ai[i * n + k];
        if (xr === 0 && xi === 0) continue;
        for (let j = 0; j < n; j++) {
          const yr = br[k * n + j], yi = bi[k * n + j];
          cr[i * n + j] += xr * yr - xi * yi;
          ci[i * n + j] += xr * yi + xi * yr;
        }
      }
    }
    return { re: cr, im: ci };
  }

  /** Eigenvalues of a real general matrix: balance → Hessenberg → Francis double-shift QR. */
  function realEigenvalues(Ain, n) {
    const a = [];
    for (let i = 0; i <= n; i++) a.push(new Float64Array(n + 1));
    for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) a[i][j] = Ain[(i - 1) * n + (j - 1)];
    // balance
    const RADIX = 2, sqrdx = 4;
    let last = 0;
    while (!last) {
      last = 1;
      for (let i = 1; i <= n; i++) {
        let r = 0, c = 0;
        for (let j = 1; j <= n; j++) if (j !== i) { c += Math.abs(a[j][i]); r += Math.abs(a[i][j]); }
        if (c && r) {
          let g = r / RADIX, f = 1;
          const s = c + r;
          while (c < g) { f *= RADIX; c *= sqrdx; }
          g = r * RADIX;
          while (c > g) { f /= RADIX; c /= sqrdx; }
          if ((c + r) / f < 0.95 * s) {
            last = 0;
            g = 1 / f;
            for (let j = 1; j <= n; j++) a[i][j] *= g;
            for (let j = 1; j <= n; j++) a[j][i] *= f;
          }
        }
      }
    }
    // reduce to upper Hessenberg by stabilized elementary similarity transforms
    for (let m = 2; m < n; m++) {
      let x = 0, i = m;
      for (let j = m; j <= n; j++) if (Math.abs(a[j][m - 1]) > Math.abs(x)) { x = a[j][m - 1]; i = j; }
      if (i !== m) {
        for (let j = m - 1; j <= n; j++) { const y = a[i][j]; a[i][j] = a[m][j]; a[m][j] = y; }
        for (let j = 1; j <= n; j++) { const y = a[j][i]; a[j][i] = a[j][m]; a[j][m] = y; }
      }
      if (x) {
        for (i = m + 1; i <= n; i++) {
          let y = a[i][m - 1];
          if (y !== 0) {
            y /= x;
            a[i][m - 1] = y;
            for (let j = m; j <= n; j++) a[i][j] -= y * a[m][j];
            for (let j = 1; j <= n; j++) a[j][m] += y * a[j][i];
          }
        }
      }
    }
    for (let i = 3; i <= n; i++) for (let j = 1; j <= i - 2; j++) a[i][j] = 0;
    // QR iterations
    const wr = new Float64Array(n + 1), wi = new Float64Array(n + 1);
    const SIGN = (x, y) => (y >= 0 ? Math.abs(x) : -Math.abs(x));
    let anorm = 0;
    for (let i = 1; i <= n; i++) for (let j = Math.max(i - 1, 1); j <= n; j++) anorm += Math.abs(a[i][j]);
    let nn = n, t = 0;
    while (nn >= 1) {
      let its = 0, l;
      do {
        for (l = nn; l >= 2; l--) {
          let s = Math.abs(a[l - 1][l - 1]) + Math.abs(a[l][l]);
          if (s === 0) s = anorm;
          if (Math.abs(a[l][l - 1]) + s === s) { a[l][l - 1] = 0; break; }
        }
        let x = a[nn][nn];
        if (l === nn) {
          wr[nn] = x + t; wi[nn--] = 0;
        } else {
          let y = a[nn - 1][nn - 1];
          let w = a[nn][nn - 1] * a[nn - 1][nn];
          if (l === nn - 1) {
            const p = 0.5 * (y - x), q = p * p + w;
            let z = Math.sqrt(Math.abs(q));
            x += t;
            if (q >= 0) {
              z = p + SIGN(z, p);
              wr[nn - 1] = wr[nn] = x + z;
              if (z) wr[nn] = x - w / z;
              wi[nn - 1] = wi[nn] = 0;
            } else {
              wr[nn - 1] = wr[nn] = x + p;
              wi[nn - 1] = -(wi[nn] = z);
            }
            nn -= 2;
          } else {
            if (its === 60) throw new Error('realEigenvalues: no convergence');
            if (its === 10 || its === 20 || its === 40) {
              t += x;
              for (let i = 1; i <= nn; i++) a[i][i] -= x;
              const s = Math.abs(a[nn][nn - 1]) + Math.abs(a[nn - 1][nn - 2]);
              y = x = 0.75 * s;
              w = -0.4375 * s * s;
            }
            ++its;
            let m, p = 0, q = 0, r = 0, z;
            for (m = nn - 2; m >= l; m--) {
              z = a[m][m];
              r = x - z;
              let s = y - z;
              p = (r * s - w) / a[m + 1][m] + a[m][m + 1];
              q = a[m + 1][m + 1] - z - r - s;
              r = a[m + 2][m + 1];
              s = Math.abs(p) + Math.abs(q) + Math.abs(r);
              p /= s; q /= s; r /= s;
              if (m === l) break;
              const u = Math.abs(a[m][m - 1]) * (Math.abs(q) + Math.abs(r));
              const v = Math.abs(p) * (Math.abs(a[m - 1][m - 1]) + Math.abs(z) + Math.abs(a[m + 1][m + 1]));
              if (u + v === v) break;
            }
            for (let i = m + 2; i <= nn; i++) {
              a[i][i - 2] = 0;
              if (i !== m + 2) a[i][i - 3] = 0;
            }
            for (let k = m; k <= nn - 1; k++) {
              if (k !== m) {
                p = a[k][k - 1];
                q = a[k + 1][k - 1];
                r = 0;
                if (k !== nn - 1) r = a[k + 2][k - 1];
                if ((x = Math.abs(p) + Math.abs(q) + Math.abs(r)) !== 0) { p /= x; q /= x; r /= x; }
              }
              const s = SIGN(Math.sqrt(p * p + q * q + r * r), p);
              if (s !== 0) {
                if (k === m) {
                  if (l !== m) a[k][k - 1] = -a[k][k - 1];
                } else a[k][k - 1] = -s * x;
                p += s;
                x = p / s; y = q / s; z = r / s;
                q /= p; r /= p;
                for (let j = k; j <= nn; j++) {
                  p = a[k][j] + q * a[k + 1][j];
                  if (k !== nn - 1) { p += r * a[k + 2][j]; a[k + 2][j] -= p * z; }
                  a[k + 1][j] -= p * y;
                  a[k][j] -= p * x;
                }
                const mmin = nn < k + 3 ? nn : k + 3;
                for (let i = l; i <= mmin; i++) {
                  p = x * a[i][k] + y * a[i][k + 1];
                  if (k !== nn - 1) { p += z * a[i][k + 2]; a[i][k + 2] -= p * r; }
                  a[i][k + 1] -= p * q;
                  a[i][k] -= p;
                }
              }
            }
          }
        }
      } while (l < nn - 1);
    }
    const out = [];
    for (let i = 1; i <= n; i++) out.push({ re: wr[i], im: wi[i] });
    return out;
  }

  /* ───────────────────────── 3. E47 kernel ───────────────────────── */

  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const ratio = (num, den) => { const g = gcd(num, den) || 1; const s = den < 0 ? -1 : 1; return { num: s * num / g, den: s * den / g, text: den / g === 1 ? String(s * num / g) : `${s * num / g}/${Math.abs(den / g)}` }; };

  /** Exact integer census of V₂⊗V₂⊗V₂: every number here is an integer or a reduced fraction (E0). */
  function e47Census() {
    const j = 2, copies = 3, dim = 125;
    let dist = new Map([[0, 1]]);
    for (let c = 0; c < copies; c++) {
      const next = new Map();
      for (const [M, cnt] of dist) for (let m = -j; m <= j; m++) next.set(M + m, (next.get(M + m) || 0) + cnt);
      dist = next;
    }
    const Jmax = j * copies;
    const sectors = [];
    for (let J = 0; J <= Jmax; J++) {
      const mult = (dist.get(J) || 0) - (dist.get(J + 1) || 0);
      sectors.push({ J, lambda: J * (J + 1), spin_multiplicity: mult, dimension: (2 * J + 1) * mult });
    }
    const total = sectors.reduce((s, x) => s + x.dimension, 0);
    const S1 = sectors.reduce((s, x) => s + x.lambda * x.dimension, 0);
    const S2 = sectors.reduce((s, x) => s + x.lambda * x.lambda * x.dimension, 0);
    const mu = ratio(S1, dim);
    const variance = ratio(dim * S2 - S1 * S1, dim * dim);
    const sigma = variance.den === 1 && Number.isInteger(Math.sqrt(variance.num)) ? Math.sqrt(variance.num) : NaN;
    const roots = [mu.num - sigma, mu.num + sigma];
    const lambdas = sectors.map((s) => s.lambda);
    const rootsInSpectrum = mu.den === 1 && roots.every((r) => lambdas.includes(r));
    const kept = sectors.filter((s) => roots.includes(s.lambda));
    const kernelDimension = kept.reduce((s, x) => s + x.dimension, 0);
    sectors.forEach((s) => { s.k = (s.lambda - roots[0]) * (s.lambda - roots[1]); s.kept = roots.includes(s.lambda); });
    const k2 = [...new Set(sectors.map((s) => s.k * s.k))].sort((a, b) => a - b);
    const k2NonZero = k2.filter((x) => x > 0);
    const gap = k2NonZero[0], k2max = k2NonZero[k2NonZero.length - 1];
    const kNorm = Math.max(...sectors.map((s) => Math.abs(s.k)));
    return {
      carrier_dimension: total,
      sectors,
      moments: { S1, S2, mu, variance, sigma },
      selector_roots: roots,
      roots_in_spectrum: rootsInSpectrum,
      kernel_dimension: kernelDimension,
      kept_dimensions: kept.map((s) => s.dimension),
      coherence_fraction: ratio(kernelDimension, total),
      k2_spectrum: k2,
      k2_gap: gap,
      k2_max: k2max,
      k_spectral_norm: kNorm,
      eps_star: ratio(2, gap + k2max),
      rho_star: ratio(k2max - gap, k2max + gap),
      // P = Π_{λ ∉ roots}(C − λ)·(C − c) / D, the closed form of P₆ + P₃₀
      projector_closed_form: projectorClosedForm(lambdas, roots),
    };
  }

  /** P_{r1} + P_{r2} = Q(C)·(C − c)/D with Q = Π over the other sectors; returns integers c and D. */
  function projectorClosedForm(lambdas, roots) {
    const others = lambdas.filter((l) => !roots.includes(l));
    const Q = (x) => others.reduce((p, l) => p * (x - l), 1);
    const [r1, r2] = roots;
    // Q(C)[(C − r2)/(Q(r1)(r1 − r2)) + (C − r1)/(Q(r2)(r2 − r1))] = Q(C)·(αC − β)
    const d1 = Q(r1) * (r1 - r2), d2 = Q(r2) * (r2 - r1);
    const L = Math.abs(d1 * d2) / gcd(d1, d2);
    const a1 = L / d1, a2 = L / d2; // integers
    const alpha = a1 + a2, beta = a1 * r2 + a2 * r1;
    const shift = ratio(beta, alpha);
    const denom = ratio(L, alpha);
    return { factors: others, shift: shift.num / shift.den, shift_text: shift.text, denominator: denom.num / denom.den, denominator_text: denom.text };
  }

  function spinMatrices(j) {
    const dim = 2 * j + 1;
    const jz = new Float64Array(dim * dim), jp = new Float64Array(dim * dim);
    for (let i = 0; i < dim; i++) {
      const m = j - i;
      jz[i * dim + i] = m;
      if (i >= 1) jp[(i - 1) * dim + i] = Math.sqrt(j * (j + 1) - m * (m + 1));
    }
    return { dim, jz, jp, jm: transpose(jp, dim) };
  }

  function totalOperator(A, d, copies) {
    const D = d ** copies, out = new Float64Array(D * D);
    for (let row = 0; row < D; row++) {
      for (let p = 0; p < copies; p++) {
        const stride = d ** (copies - 1 - p);
        const rp = Math.floor(row / stride) % d;
        for (let cp = 0; cp < d; cp++) {
          const val = A[rp * d + cp];
          if (val !== 0) out[row * D + row + (cp - rp) * stride] += val;
        }
      }
    }
    return out;
  }

  /** float64 operators on the 125-dimensional carrier (E1). Basis m = +2…−2 per factor, as qt.jmat. */
  function buildKernel(census) {
    const n = 125;
    const { jz, jp, jm } = spinMatrices(2);
    const Jz = totalOperator(jz, 5, 3), Jp = totalOperator(jp, 5, 3), Jm = totalOperator(jm, 5, 3);
    const C = matmul(Jz, Jz, n);
    const pm = matmul(Jp, Jm, n), mp = matmul(Jm, Jp, n);
    for (let i = 0; i < n * n; i++) C[i] += 0.5 * (pm[i] + mp[i]);
    const [r1, r2] = census.selector_roots;
    const C2 = matmul(C, C, n);
    const K = new Float64Array(n * n);
    for (let i = 0; i < n * n; i++) K[i] = C2[i] - (r1 + r2) * C[i];
    for (let i = 0; i < n; i++) K[i * n + i] += r1 * r2;
    const cf = census.projector_closed_form;
    let P = Float64Array.from(C);
    const shifts = cf.factors.filter((l) => l !== 0).concat([cf.shift]);
    if (!cf.factors.includes(0)) throw new Error('closed form expects the λ = 0 factor');
    for (const s of shifts) P = mulShift(P, C, s, n);
    for (let i = 0; i < n * n; i++) P[i] /= cf.denominator;
    return { n, C, K, P, kNorm: census.k_spectral_norm };
  }

  function projectorWitness(kernel, seed = 47) {
    const { n, C, K, P, kNorm } = kernel;
    let trace = 0, sym = 0, csym = 0;
    for (let i = 0; i < n; i++) {
      trace += P[i * n + i];
      for (let j = i + 1; j < n; j++) {
        sym = Math.max(sym, Math.abs(P[i * n + j] - P[j * n + i]));
        csym = Math.max(csym, Math.abs(C[i * n + j] - C[j * n + i]));
      }
    }
    const P2 = matmul(P, P, n);
    let idem = 0;
    for (let i = 0; i < n * n; i++) idem += (P2[i] - P[i]) ** 2;
    const CP = matmul(C, P, n), PC = matmul(P, C, n);
    let comm = 0;
    for (let i = 0; i < n * n; i++) comm += (CP[i] - PC[i]) ** 2;
    const x = gaussVector(n, seed);
    const y = matvec(P, x, n);
    const residual = norm2(matvec(K, y, n)) / (kNorm * norm2(x));
    const leakage = norm2(Float64Array.from(matvec(P, y, n), (v, i) => v - y[i])) / norm2(x);
    return {
      trace,
      rank: Math.round(trace),
      idempotence: Math.sqrt(idem),
      symmetry: sym,
      casimir_symmetry: csym,
      commutator: Math.sqrt(comm) / frob(C),
      residual,
      leakage,
      seed,
    };
  }

  /** x ← Γ*x with Γ* = I − ε*K²; records ‖K x_k‖ / ‖K x_0‖. */
  function contractionRun(kernel, census, seed, passes) {
    const { n, K } = kernel;
    const eps = census.eps_star.num / census.eps_star.den;
    const x = gaussVector(n, seed);
    const kx = new Float64Array(n), kkx = new Float64Array(n);
    const errs = new Float64Array(passes + 1);
    let e0 = 0;
    for (let k = 0; k <= passes; k++) {
      matvec(K, x, n, kx);
      const e = norm2(kx);
      if (k === 0) e0 = e;
      errs[k] = e / e0;
      if (k === passes) break;
      matvec(K, kx, n, kkx);
      for (let i = 0; i < n; i++) x[i] -= eps * kkx[i];
    }
    return errs;
  }

  function contractionRate(errs, from = 40, to = 160) {
    return DM.exp(DM.log(errs[to] / errs[from]) / (to - from));
  }

  /* ───────────────────────── 4. waveforge.fdtd ───────────────────────── */

  const MATERIALS = {
    vacuum: { label: 'Vacuum · n = 1', eps: 1 },
    water: { label: 'Water · n = 1.33', eps: 1.33 * 1.33 },
    glass: { label: 'Glass · n = 1.50', eps: 2.25 },
  };
  const GEOMETRIES = {
    double: { label: 'Double slit', slits: 2 },
    single: { label: 'Single slit', slits: 1 },
    triple: { label: 'Triple slit', slits: 3 },
    open: { label: 'Open field', slits: 0 },
  };

  class Waveforge {
    constructor(opts) { this.configure(opts); }

    configure(o = {}) {
      this.N = o.N || 96;
      this.pml = o.pml || 12;
      this.S = o.S || 0.45;
      this.dt = this.S; // c = Δx = 1
      this.f = o.f || 0.075;
      this.material = MATERIALS[o.material] ? o.material : 'vacuum';
      this.geometry = GEOMETRIES[o.geometry] ? o.geometry : 'double';
      this.slitSep = o.slitSep || 24;
      this.slitWidth = o.slitWidth || 7;
      this.barrierX = o.barrierX ?? 0.4;
      this.barrierT = o.barrierT || 2;
      this.detX = o.detX ?? 0.85;
      this.probeY = o.probeY || [0.34, 0.5, 0.66];
      this.amp = o.amp ?? 1;
      const N = this.N, L = this.pml, M = N + 2 * L;
      this.M = M;
      this.size = M * M;
      this.ez = new Float64Array(this.size);
      this.ezx = new Float64Array(this.size);
      this.ezy = new Float64Array(this.size);
      this.hx = new Float64Array(this.size);
      this.hy = new Float64Array(this.size);
      this.invEps = new Float64Array(this.size).fill(1);
      this.pec = new Uint8Array(this.size);
      this.intensity = new Float64Array(N);
      this.cy = Math.floor(N / 2);
      this.xb = Math.round(this.barrierX * N);
      this.xd = Math.round(this.detX * N);
      this.buildGeometry();
      this.buildPML();
      const src = o.src || [0.23, 0.5];
      this.setSource(src[0], src[1]);
      this.time = 0;
      this.steps = 0;
      this.pulses = [];
      this.sourceOn = 0;
    }

    slitCenters() {
      const n = GEOMETRIES[this.geometry].slits;
      const centers = [];
      for (let s = 0; s < n; s++) centers.push(this.cy + Math.round((s - (n - 1) / 2) * this.slitSep));
      return centers;
    }

    buildGeometry() {
      const { N, pml: L, M } = this;
      const epsDown = MATERIALS[this.material].eps;
      const half = (this.slitWidth - 1) / 2;
      const centers = this.slitCenters();
      this.slits = centers.map((c) => [c - half, c + half]);
      const barrier = this.geometry !== 'open';
      for (let Y = 0; Y < M; Y++) {
        for (let X = 0; X < M; X++) {
          const x = X - L, y = Y - L, idx = Y * M + X;
          const inBarrier = barrier && x >= this.xb && x < this.xb + this.barrierT;
          const open = this.slits.some(([a, b]) => y >= a && y <= b);
          this.pec[idx] = inBarrier && !open ? 1 : 0;
          this.invEps[idx] = x >= this.xb + this.barrierT ? 1 / epsDown : 1;
        }
      }
    }

    buildPML() {
      const { N, pml: L, M, dt } = this;
      // cubic grading, theoretical normal-incidence reflection R = 1e-6: σmax = −(m+1)·ln R / (2L)
      const smax = 4 * 13.815510557964274 / (2 * L);
      const sigma = (p) => {
        const left = L - p, right = p - (L + N - 1);
        const d = Math.max(left, right, 0);
        const u = Math.min(d, L) / L;
        return d > 0 ? smax * u * u * u : 0;
      };
      const coef = (s) => [(1 - s * dt / 2) / (1 + s * dt / 2), dt / (1 + s * dt / 2)];
      this.ca = new Float64Array(M); this.cb = new Float64Array(M);   // E at integer p
      this.da = new Float64Array(M); this.db = new Float64Array(M);   // H at p + ½
      for (let p = 0; p < M; p++) {
        [this.ca[p], this.cb[p]] = coef(sigma(p));
        [this.da[p], this.db[p]] = coef(sigma(p + 0.5));
      }
    }

    setSource(fx, fy) {
      const N = this.N;
      let x = Math.min(N - 2, Math.max(1, Math.round(fx * N)));
      let y = Math.min(N - 2, Math.max(1, Math.round(fy * N)));
      if (Math.abs(fy - 0.5) < 1e-12) y = this.cy;
      const idx = (y + this.pml) * this.M + (x + this.pml);
      if (this.pec[idx]) x = this.xb - 2;
      this.sx = x; this.sy = y;
      this.sourceOn = this.time || 0;
      this.intensity.fill(0);
      this.accumSteps = 0;
    }

    addPulse() { this.pulses.push(this.time); }

    sourceValue(t) {
      const T = 1 / this.f;
      const a0 = (t - this.sourceOn) / (1.5 * T);
      const ramp = 1 - DM.exp(-(a0 * a0));
      let s = ramp * DM.sin(TAU * this.f * (t - this.sourceOn));
      for (const t0 of this.pulses) {
        const tau = t - t0 - 1.2 * T;
        if (Math.abs(tau) < 4 * T) {
          const pa = Math.PI * this.f * tau, a = pa * pa;
          s += 2.5 * (1 - 2 * a) * DM.exp(-a);
        }
      }
      return this.amp * this.dt * s;
    }

    step() {
      const { M, ez, ezx, ezy, hx, hy, ca, cb, da, db, invEps, pec } = this;
      for (let Y = 0; Y < M - 1; Y++) {
        const a = da[Y], b = db[Y], r = Y * M;
        for (let X = 0; X < M; X++) hx[r + X] = a * hx[r + X] - b * (ez[r + M + X] - ez[r + X]);
      }
      for (let Y = 0; Y < M; Y++) {
        const r = Y * M;
        for (let X = 0; X < M - 1; X++) hy[r + X] = da[X] * hy[r + X] + db[X] * (ez[r + X + 1] - ez[r + X]);
      }
      for (let Y = 1; Y < M - 1; Y++) {
        const cay = ca[Y], cby = cb[Y], r = Y * M;
        for (let X = 1; X < M - 1; X++) {
          const i = r + X;
          if (pec[i]) { ez[i] = ezx[i] = ezy[i] = 0; continue; }
          const ie = invEps[i];
          ezx[i] = ca[X] * ezx[i] + cb[X] * ie * (hy[i] - hy[i - 1]);
          ezy[i] = cay * ezy[i] - cby * ie * (hx[i] - hx[i - M]);
          ez[i] = ezx[i] + ezy[i];
        }
      }
      this.steps += 1;
      this.time = this.steps * this.dt;
      const s = this.sourceValue(this.time);
      const si = (this.sy + this.pml) * M + this.sx + this.pml;
      ezx[si] += s / 2; ezy[si] += s / 2; ez[si] += s;
      this.pulses = this.pulses.filter((t0) => this.time - t0 < 6 / this.f);
      // detector column: running time average of E_z²
      const alpha = Math.min(1, this.f * this.dt / 3);
      const off = this.pml, xd = this.xd + off;
      for (let y = 0; y < this.N; y++) {
        const v = ez[(y + off) * M + xd];
        this.intensity[y] += alpha * (v * v - this.intensity[y]);
      }
      this.accumSteps += 1;
    }

    at(x, y) { return this.ez[(y + this.pml) * this.M + x + this.pml]; }

    probeValues() {
      return this.probeY.map((fy) => this.at(this.xd, Math.round(fy * this.N)));
    }

    probeCells() { return this.probeY.map((fy) => [this.xd, Math.round(fy * this.N)]); }

    energy() {
      const { N, pml: L, M, ez, hx, hy, invEps } = this;
      let u = 0;
      for (let y = 0; y < N; y++) {
        const r = (y + L) * M;
        for (let x = 0; x < N; x++) {
          const i = r + x + L;
          u += ez[i] * ez[i] / invEps[i] + hx[i] * hx[i] + hy[i] * hy[i];
        }
      }
      return 0.5 * u;
    }

    interior() {
      const { N, pml: L, M, ez } = this;
      const out = new Float64Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[y * N + x] = ez[(y + L) * M + x + L];
      return out;
    }

    courant() { return this.S * Math.SQRT2; }

    /** Fraction of a slit's second mode that tunnels through the barrier on the Yee lattice (1 if that mode propagates). */
    secondModeTunnelling() {
      const A = DM.sin(Math.PI * this.f * this.dt) / this.S, s = DM.sin(Math.PI / (this.slitWidth + 1)), q = A * A - s * s;
      if (q >= 0) return 1;
      const u = Math.sqrt(-q);
      return DM.exp(-2 * DM.log(u + Math.sqrt(u * u + 1)) * this.barrierT);
    }

    /**
     * Where the slit model is a fair yardstick. A sweep of the double slit in vacuum (64–128 grids, f 0.045–0.11,
     * slits 3–7 cells, sources 0–30° off axis and 0.5–1.5 wavelengths upstream) keeps r ≥ 0.9 inside these bounds.
     * Returns null inside them; otherwise the first bound that fails, and the agreement is reported, not judged.
     */
    huygensDomain() {
      if (this.geometry !== 'double') return 'model validated for the double slit only';
      if (this.material !== 'vacuum') return 'model validated in vacuum only';
      if (this.slitWidth > 7 || this.secondModeTunnelling() > 0.36) return 'slits wide enough to pass a second mode';
      if (this.slitSep - this.slitWidth < 5) return 'slits coupled through a thin wall';
      const half = (this.slitWidth - 1) / 2;
      if (!this.slitCenters().every((c) => c - half >= 4 && c + half <= this.N - 5)) return 'a slit at the edge of the grid';
      if (this.sx >= this.xb) return 'source beyond the barrier';
      const gap = this.xb - 0.5 - this.sx;
      if (gap < 0.5 / this.f) return 'source within half a wavelength of the barrier';
      if (Math.abs(this.sy - this.cy) > gap * 0.3249196962329063) return 'source more than 18° off the axis';   // tan 18°
      return null;
    }

    /**
     * Discrete magnetic Gauss law. On the Yee lattice the divergence of a discrete curl vanishes identically, so
     * ∇·H stays at its initial value (zero) at every dual node where the absorbing layer does not act, whatever
     * the material, geometry or source. Returns the largest |∇·H| there, relative to the largest |H|.
     */
    magneticDivergence() {
      const { N, pml: L, M, hx, hy } = this;
      let worst = 0, scale = 0;
      for (let Y = L; Y <= L + N - 2; Y++) {
        for (let X = L; X <= L + N - 2; X++) {
          const i = Y * M + X;
          worst = Math.max(worst, Math.abs(hx[i + 1] - hx[i] + hy[i + M] - hy[i]));
          scale = Math.max(scale, Math.abs(hx[i]), Math.abs(hy[i]));
        }
      }
      return scale > 0 ? worst / scale : 0;
    }

    /** Discrete axis wavenumber of the Yee scheme in a medium of index n. */
    numericalK(n) {
      const w = TAU * this.f;
      return 2 * DM.asin(Math.min(1, n * DM.sin(w * this.dt / 2) / this.S));
    }

    /**
     * Huygens model of the screen. Each slit is a short parallel-plate guide: the incident cylindrical wave is
     * projected on its fundamental mode (E_z ∝ sin(πj/W), zero on both walls), and that profile re-radiates
     * to the screen (2D, obliquity cos θ). It is a fair yardstick only where huygensDomain() returns null.
     */
    screenModel() {
      const N = this.N;
      if (this.geometry === 'open') return null;
      const out = new Float64Array(N);
      const nDown = Math.sqrt(MATERIALS[this.material].eps);
      const k1 = this.numericalK(1), k2 = this.numericalK(nDown);
      const xIn = this.xb - 0.5, xOut = this.xb + this.barrierT - 0.5;
      const half = (this.slitWidth - 1) / 2, W = this.slitWidth + 1;
      const slits = this.slitCenters().map((c) => {
        const cells = [], phi = [];
        for (let ys = c - half; ys <= c + half; ys++) { cells.push(ys); phi.push(DM.sin(Math.PI * (ys - (c - half - 1)) / W)); }
        let cr = 0, ci = 0;
        cells.forEach((ys, j) => {
          const dx = xIn - this.sx, dy = ys - this.sy, r = Math.sqrt(dx * dx + dy * dy), a = phi[j] / Math.sqrt(k1 * r);
          cr += a * DM.cos(k1 * r); ci += a * DM.sin(k1 * r);
        });
        return { cells, phi, cr, ci };
      });
      let max = 0;
      for (let y = 0; y < N; y++) {
        let er = 0, ei = 0;
        for (const { cells, phi, cr, ci } of slits) {
          let rr = 0, ri = 0;
          cells.forEach((ys, j) => {
            const dx = this.xd - xOut, dy = y - ys, rho = Math.sqrt(dx * dx + dy * dy), g = phi[j] * (dx / rho) / Math.sqrt(k2 * rho);
            rr += g * DM.cos(k2 * rho); ri += g * DM.sin(k2 * rho);
          });
          er += cr * rr - ci * ri; ei += cr * ri + ci * rr;
        }
        out[y] = er * er + ei * ei;
        max = Math.max(max, out[y]);
      }
      for (let y = 0; y < N; y++) out[y] /= max || 1;
      return out;
    }
  }

  function pearson(a, b, from, to) {
    let sa = 0, sb = 0, n = 0;
    for (let i = from; i < to; i++) { sa += a[i]; sb += b[i]; n++; }
    const ma = sa / n, mb = sb / n;
    let cov = 0, va = 0, vb = 0;
    for (let i = from; i < to; i++) { const x = a[i] - ma, y = b[i] - mb; cov += x * y; va += x * x; vb += y * y; }
    return va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : 0;
  }

  /* ───────────────────────── 5. register.lindblad ───────────────────────── */

  const NQ = 3, DIM = 8;
  const popcount = (a) => ((a >> 2) & 1) + ((a >> 1) & 1) + (a & 1);
  const qmask = (k) => 1 << (NQ - 1 - k); // qubit 0 is the leftmost label bit

  const INITIAL_STATES = {
    w: { label: 'W · (|001⟩+|010⟩+|100⟩)/√3' },
    ghz: { label: 'GHZ · (|000⟩+|111⟩)/√2' },
    bell: { label: 'Bell₀₁ ⊗ |0⟩' },
    plus: { label: '|+++⟩' },
    ground: { label: '|000⟩' },
  };

  function initialAmplitudes(name) {
    const re = new Float64Array(DIM), im = new Float64Array(DIM);
    if (name === 'ghz') { re[0] = re[7] = Math.SQRT1_2; }
    else if (name === 'bell') { re[0] = re[6] = Math.SQRT1_2; }
    else if (name === 'plus') { re.fill(1 / Math.sqrt(8)); }
    else if (name === 'ground') { re[0] = 1; }
    else { re[1] = re[2] = re[4] = 1 / Math.sqrt(3); }
    return { re, im };
  }

  class Register {
    constructor(o) { this.configure(o); this.setInitial(o && o.init || 'w'); }

    configure(o = {}) {
      this.T1 = o.T1 ?? this.T1 ?? 100;
      this.T2 = Math.min(o.T2 ?? this.T2 ?? 80, 2 * this.T1);
      this.J = o.J ?? this.J ?? 0.004;
      this.g = o.g ?? this.g ?? 0.4;
      this.omega = o.omega ?? this.omega ?? TAU * 0.075;
      this.gammaPhi = Math.max(0, 1 / this.T2 - 1 / (2 * this.T1));
      this.D = new Float64Array(DIM);
      for (let a = 0; a < DIM; a++) this.D[a] = 0.5 * (popcount(a) / this.T1 + NQ * this.gammaPhi / 2);
      this.exchange = [];
      for (let a = 0; a < DIM; a++) {
        for (let k = 0; k < NQ - 1; k++) {
          const mk = qmask(k), ml = qmask(k + 1);
          if (!(a & mk) && (a & ml) && this.J !== 0) {
            const b = (a | mk) & ~ml;
            this.exchange.push([a, b, this.J, 0], [b, a, this.J, 0]);
          }
        }
      }
      this._k = Array.from({ length: 4 }, () => [new Float64Array(64), new Float64Array(64)]);
      this._tmp = [new Float64Array(64), new Float64Array(64)];
    }

    setInitial(name) {
      this.init = INITIAL_STATES[name] ? name : 'w';
      const { re, im } = initialAmplitudes(this.init);
      this.rr = new Float64Array(64); this.ri = new Float64Array(64);
      for (let a = 0; a < DIM; a++) for (let b = 0; b < DIM; b++) {
        this.rr[a * DIM + b] = re[a] * re[b] + im[a] * im[b];
        this.ri[a * DIM + b] = im[a] * re[b] - re[a] * im[b];
      }
    }

    /**
     * Sparse complex Hamiltonian in the frame rotating at ω (each qubit's bare frequency):
     * exchange J(σ₊ᵏσ₋ᵏ⁺¹ + h.c.) is unchanged, the drive g·E(t)·σxᵏ becomes g·E(t)(σ₊ e^{iωt} + σ₋ e^{−iωt}).
     * E = null gives the undriven lab-frame H0 (with ω·n on the diagonal) for the Liouvillian.
     */
    hamiltonianEntries(t, E) {
      const out = this._entries || (this._entries = []);
      out.length = 0;
      for (const e of this.exchange) out.push(e);
      if (E) {
        const c = DM.cos(this.omega * t), s = DM.sin(this.omega * t);
        for (let k = 0; k < NQ; k++) {
          const v = this.g * E[k];
          if (v === 0) continue;
          const mk = qmask(k);
          for (let a = 0; a < DIM; a++) {
            if (a & mk) continue;
            const b = a | mk;
            out.push([b, a, v * c, v * s]);   // ⟨b|σ₊|a⟩ e^{+iωt}
            out.push([a, b, v * c, -v * s]);  // Hermitian conjugate
          }
        }
      } else {
        for (let a = 0; a < DIM; a++) if (popcount(a)) out.push([a, a, this.omega * popcount(a), 0]);
      }
      return out;
    }

    /** dρ/dt = −i[H, ρ] + Σ_k D[√(1/T1) σ₋ᵏ]ρ + Σ_k D[√(γφ/2) σzᵏ]ρ  (both dissipators commute with the frame change) */
    rhs(rr, ri, t, E, outR, outI) {
      const D = this.D, invT1 = 1 / this.T1, gp = this.gammaPhi;
      const mr = this._mr || (this._mr = new Float64Array(64)), mi = this._mi || (this._mi = new Float64Array(64));
      mr.fill(0); mi.fill(0);
      for (const [a, c, hr, hi] of this.hamiltonianEntries(t, E)) {
        for (let b = 0; b < DIM; b++) {
          // (Hρ)_ab += H_ac ρ_cb ;  (ρH)_cb' needs H_ac with roles swapped: (ρH)_{b a}... handled below
          const xr = rr[c * DIM + b], xi = ri[c * DIM + b];
          mr[a * DIM + b] += hr * xr - hi * xi;
          mi[a * DIM + b] += hr * xi + hi * xr;
          // (ρH)_{b c} += ρ_{b a} H_{a c}
          const yr = rr[b * DIM + a], yi = ri[b * DIM + a];
          mr[b * DIM + c] -= yr * hr - yi * hi;
          mi[b * DIM + c] -= yr * hi + yi * hr;
        }
      }
      for (let a = 0; a < DIM; a++) {
        for (let b = 0; b < DIM; b++) {
          const ab = a * DIM + b;
          const damp = D[a] + D[b] - (gp / 2) * (NQ - 2 * popcount(a ^ b));
          let dr = mi[ab] - damp * rr[ab];
          let di = -mr[ab] - damp * ri[ab];
          for (let k = 0; k < NQ; k++) {
            const mk = qmask(k);
            if (!(a & mk) && !(b & mk)) {
              const s = (a | mk) * DIM + (b | mk);
              dr += invT1 * rr[s]; di += invT1 * ri[s];
            }
          }
          outR[ab] = dr; outI[ab] = di;
        }
      }
    }

    /** One RK4 step from time t of length h, drive interpolated linearly from Ea to Eb. */
    rk4(t, h, Ea, Eb) {
      const { rr, ri, _k: k, _tmp: [tr, ti] } = this;
      const Em = Ea.map((v, i) => 0.5 * (v + Eb[i]));
      this.rhs(rr, ri, t, Ea, k[0][0], k[0][1]);
      for (let i = 0; i < 64; i++) { tr[i] = rr[i] + 0.5 * h * k[0][0][i]; ti[i] = ri[i] + 0.5 * h * k[0][1][i]; }
      this.rhs(tr, ti, t + h / 2, Em, k[1][0], k[1][1]);
      for (let i = 0; i < 64; i++) { tr[i] = rr[i] + 0.5 * h * k[1][0][i]; ti[i] = ri[i] + 0.5 * h * k[1][1][i]; }
      this.rhs(tr, ti, t + h / 2, Em, k[2][0], k[2][1]);
      for (let i = 0; i < 64; i++) { tr[i] = rr[i] + h * k[2][0][i]; ti[i] = ri[i] + h * k[2][1][i]; }
      this.rhs(tr, ti, t + h, Eb, k[3][0], k[3][1]);
      for (let i = 0; i < 64; i++) {
        rr[i] += (h / 6) * (k[0][0][i] + 2 * k[1][0][i] + 2 * k[2][0][i] + k[3][0][i]);
        ri[i] += (h / 6) * (k[0][1][i] + 2 * k[1][1][i] + 2 * k[2][1][i] + k[3][1][i]);
      }
    }

    advance(t0, dt, Ea, Eb, substeps = 2) {
      for (let s = 0; s < substeps; s++) {
        const a = s / substeps, b = (s + 1) / substeps;
        this.rk4(t0 + a * dt, dt / substeps, Ea.map((v, i) => v + (Eb[i] - v) * a), Ea.map((v, i) => v + (Eb[i] - v) * b));
      }
    }

    reduced(keep) {
      // partial trace onto the listed qubits (in order); returns {re, im, n}
      const n = 1 << keep.length;
      const re = new Float64Array(n * n), im = new Float64Array(n * n);
      const trace = [0, 1, 2].filter((q) => !keep.includes(q));
      const index = (sub, rest) => {
        let a = 0;
        keep.forEach((q, i) => { if ((sub >> (keep.length - 1 - i)) & 1) a |= qmask(q); });
        trace.forEach((q, i) => { if ((rest >> (trace.length - 1 - i)) & 1) a |= qmask(q); });
        return a;
      };
      for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) {
        for (let r = 0; r < 1 << trace.length; r++) {
          const a = index(p, r), b = index(q, r);
          re[p * n + q] += this.rr[a * DIM + b];
          im[p * n + q] += this.ri[a * DIM + b];
        }
      }
      return { re, im, n };
    }

    bloch(k) {
      const { re, im } = this.reduced([k]);
      return [2 * re[1], -2 * im[1], re[0] - re[3]];
    }

    observables() {
      const { rr, ri } = this;
      let trace = 0, purity = 0, herm = 0;
      const pops = [];
      for (let a = 0; a < DIM; a++) {
        trace += rr[a * DIM + a];
        pops.push(rr[a * DIM + a]);
        for (let b = 0; b < DIM; b++) {
          purity += rr[a * DIM + b] ** 2 + ri[a * DIM + b] ** 2;
          const dr = rr[a * DIM + b] - rr[b * DIM + a], di = ri[a * DIM + b] + ri[b * DIM + a];
          herm = Math.max(herm, Math.sqrt(dr * dr + di * di));
        }
      }
      const blochs = [0, 1, 2].map((k) => this.bloch(k));
      const b0 = blochs[0], r0 = Math.sqrt(b0[0] * b0[0] + b0[1] * b0[1] + b0[2] * b0[2]);
      return { pops, trace, purity, hermiticity: herm, blochs, entropy0: binaryEntropy((1 + Math.min(1, r0)) / 2), concurrence01: concurrence(this.reduced([0, 1])) };
    }

    minEigenvalue() { return Math.min(...hermitianEigenvalues(this.rr, this.ri, DIM)); }

    /** Undriven Liouvillian as a real 64×64 matrix in a Hermitian operator basis. */
    liouvillianReal() {
      const basis = [];
      for (let a = 0; a < DIM; a++) for (let b = a; b < DIM; b++) {
        if (a === b) basis.push({ a, b, type: 'd' });
        else { basis.push({ a, b, type: 's' }); basis.push({ a, b, type: 'a' }); }
      }
      const toMatrix = (e) => {
        const re = new Float64Array(64), im = new Float64Array(64);
        if (e.type === 'd') re[e.a * DIM + e.a] = 1;
        else if (e.type === 's') { re[e.a * DIM + e.b] = re[e.b * DIM + e.a] = Math.SQRT1_2; }
        else { im[e.a * DIM + e.b] = -Math.SQRT1_2; im[e.b * DIM + e.a] = Math.SQRT1_2; }
        return { re, im };
      };
      const project = (e, re, im) => {
        if (e.type === 'd') return re[e.a * DIM + e.a];
        if (e.type === 's') return Math.SQRT1_2 * (re[e.a * DIM + e.b] + re[e.b * DIM + e.a]);
        return Math.SQRT1_2 * (-im[e.a * DIM + e.b] + im[e.b * DIM + e.a]);
      };
      const n = basis.length, L = new Float64Array(n * n);
      const outR = new Float64Array(64), outI = new Float64Array(64);
      basis.forEach((ej, j) => {
        const { re, im } = toMatrix(ej);
        this.rhs(re, im, 0, null, outR, outI);
        basis.forEach((ei, i) => { L[i * n + j] = project(ei, outR, outI); });
      });
      return { L, n };
    }

    liouvillianSpectrum() {
      const { L, n } = this.liouvillianReal();
      const eig = realEigenvalues(L, n);
      const tol = 1e-9;
      const nonzero = eig.filter((z) => Math.sqrt(z.re * z.re + z.im * z.im) > tol);
      const gap = nonzero.length ? Math.min(...nonzero.map((z) => -z.re)) : 0;
      return { eigenvalues: eig, gap, steadyStates: eig.length - nonzero.length };
    }
  }

  function binaryEntropy(p) {
    const h = (x) => (x > 1e-15 ? -x * DM.log2(x) : 0);
    return h(p) + h(1 - p);
  }

  /** Wootters concurrence of a two-qubit density matrix {re, im} (4×4). */
  function concurrence(r) {
    const n = 4, YY = [0, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0];
    // ρ̃ = (σy⊗σy) ρ* (σy⊗σy), and σy⊗σy is real
    const tr = new Float64Array(16), ti = new Float64Array(16);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      let sr = 0, si = 0;
      for (let k = 0; k < n; k++) for (let l = 0; l < n; l++) {
        const y = YY[i * n + k] * YY[l * n + j];
        if (y) { sr += y * r.re[k * n + l]; si -= y * r.im[k * n + l]; }
      }
      tr[i * n + j] = sr; ti[i * n + j] = si;
    }
    const s = hermitianSqrt(r.re, r.im, n);
    const a = cmatmul(s.re, s.im, tr, ti, n);
    const m = cmatmul(a.re, a.im, s.re, s.im, n);
    // symmetrize away rounding before the Hermitian solver
    for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
      const avr = 0.5 * (m.re[i * n + j] + m.re[j * n + i]), avi = 0.5 * (m.im[i * n + j] - m.im[j * n + i]);
      m.re[i * n + j] = m.re[j * n + i] = avr; m.im[i * n + j] = avi; m.im[j * n + i] = -avi;
    }
    const lam = hermitianEigenvalues(m.re, m.im, n).map((x) => Math.sqrt(Math.max(0, x)));
    return Math.max(0, lam[0] - lam[1] - lam[2] - lam[3]);
  }

  /* ───────────────────────── 6. PT dimer ───────────────────────── */

  /** H = [[iγ, κ], [κ, −iγ]]: eigenvalues ±√(κ² − γ²). */
  function ptSpectrum(gamma, kappa = 1) {
    const d = kappa * kappa - gamma * gamma;
    const tol = 1e-12;
    if (Math.abs(d) <= tol) return { phase: 'ep', label: 'EXCEPTIONAL POINT · COALESCENCE', eig: [{ re: 0, im: 0 }, { re: 0, im: 0 }] };
    if (d > 0) { const w = Math.sqrt(d); return { phase: 'unbroken', label: 'UNBROKEN PT · REAL PAIR', eig: [{ re: w, im: 0 }, { re: -w, im: 0 }] }; }
    const w = Math.sqrt(-d);
    return { phase: 'broken', label: 'BROKEN PT · CONJUGATE PAIR', eig: [{ re: 0, im: w }, { re: 0, im: -w }] };
  }

  /** ‖e^{−iHt}(1,0)‖² in closed form. */
  function ptNorm(t, gamma, kappa = 1) {
    const d = kappa * kappa - gamma * gamma;
    let c, s;
    if (Math.abs(d) < 1e-12) { c = 1; s = t; }
    else if (d > 0) { const w = Math.sqrt(d); c = DM.cos(w * t); s = DM.sin(w * t) / w; }
    else { const w = Math.sqrt(-d); c = DM.cosh(w * t); s = DM.sinh(w * t) / w; }
    return (c + s * gamma) ** 2 + (s * kappa) ** 2;
  }

  /** Same quantity by RK4 on i dψ/dt = Hψ (machine check of the closed form). */
  function ptNormRK4(T, gamma, kappa = 1, steps = 4000) {
    let a = [1, 0], b = [0, 0]; // complex components [re, im]
    const h = T / steps;
    const f = (a, b) => {
      // dψ/dt = −iHψ ; Hψ = (iγa + κb, κa − iγb)
      const h1 = [-gamma * a[1] + kappa * b[0], gamma * a[0] + kappa * b[1]];
      const h2 = [kappa * a[0] + gamma * b[1], kappa * a[1] - gamma * b[0]];
      return [[h1[1], -h1[0]], [h2[1], -h2[0]]];
    };
    const add = (x, y, s) => [x[0] + s * y[0], x[1] + s * y[1]];
    for (let i = 0; i < steps; i++) {
      const k1 = f(a, b);
      const k2 = f(add(a, k1[0], h / 2), add(b, k1[1], h / 2));
      const k3 = f(add(a, k2[0], h / 2), add(b, k2[1], h / 2));
      const k4 = f(add(a, k3[0], h), add(b, k3[1], h));
      a = [a[0] + h / 6 * (k1[0][0] + 2 * k2[0][0] + 2 * k3[0][0] + k4[0][0]), a[1] + h / 6 * (k1[0][1] + 2 * k2[0][1] + 2 * k3[0][1] + k4[0][1])];
      b = [b[0] + h / 6 * (k1[1][0] + 2 * k2[1][0] + 2 * k3[1][0] + k4[1][0]), b[1] + h / 6 * (k1[1][1] + 2 * k2[1][1] + 2 * k3[1][1] + k4[1][1])];
    }
    return a[0] ** 2 + a[1] ** 2 + b[0] ** 2 + b[1] ** 2;
  }

  /* ───────────────────────── 7. Run ───────────────────────── */

  const DEFAULTS = Object.freeze({
    material: 'vacuum', dimensions: 96, geometry: 'double', f: 0.075, g: 0.4, slitSep: 24, slitWidth: 7,
    init: 'w', gamma: 0.35, T1: 100, T2: 80, J: 0.004,
  });
  const FIELD_KEYS = ['material', 'dimensions', 'geometry', 'f', 'slitSep', 'slitWidth', 'init'];
  const CHECKPOINT = 1200;
  const SOURCE_AMP = 3;

  class Run {
    constructor(params, src) { this.reset(params || DEFAULTS, src); }

    reset(params, src) {
      this.params = { ...DEFAULTS, ...params };
      if (this.params.T2 > 2 * this.params.T1) this.params.T2 = 2 * this.params.T1;
      this.initialParams = { ...this.params };
      this.initialSource = src || [0.23, 0.5];
      this.events = [];
      this.step = 0;
      const p = this.params;
      this.field = new Waveforge({ N: p.dimensions, f: p.f, material: p.material, geometry: p.geometry, slitSep: p.slitSep, slitWidth: p.slitWidth, src: this.initialSource, amp: SOURCE_AMP });
      this.register = new Register({ T1: p.T1, T2: p.T2, J: p.J, g: p.g, omega: TAU * p.f, init: p.init });
      this.prevProbe = [0, 0, 0];
    }

    set(key, value) {
      if (FIELD_KEYS.includes(key)) {
        const here = [this.field.sx / this.field.N, this.field.sy / this.field.N];
        this.reset({ ...this.params, [key]: value }, here);
        return true;
      }
      this.params[key] = value;
      if (key === 'T1' && this.params.T2 > 2 * value) this.params.T2 = 2 * value;
      if (key === 'T2') this.params.T2 = Math.min(value, 2 * this.params.T1);
      this.events.push({ step: this.step, type: 'param', key, value: key === 'gamma' ? F(value) : value });
      if (['T1', 'T2', 'J', 'g'].includes(key)) this.register.configure({ T1: this.params.T1, T2: this.params.T2, J: this.params.J, g: this.params.g });
      return false;
    }

    pulse() { this.events.push({ step: this.step, type: 'pulse' }); this.field.addPulse(); }

    moveSource(fx, fy) {
      this.field.setSource(fx, fy);
      this.events.push({ step: this.step, type: 'source', x: this.field.sx, y: this.field.sy });
    }

    advance(n = 1) {
      for (let i = 0; i < n; i++) {
        const t0 = this.field.time;
        this.field.step();
        const p = this.field.probeValues();
        this.register.advance(t0, this.field.dt, this.prevProbe, p);
        this.prevProbe = p;
        this.step += 1;
      }
    }

    /** Re-run the recorded events from the initial parameters (determinism witness). */
    static replay(initialParams, initialSource, events, steps, onStep) {
      const run = new Run(initialParams, initialSource);
      const queue = events.slice().sort((a, b) => a.step - b.step);
      let qi = 0;
      while (run.step < steps) {
        while (qi < queue.length && queue[qi].step === run.step) {
          const e = queue[qi++];
          if (e.type === 'pulse') run.pulse();
          else if (e.type === 'source') { run.field.setSource((e.x) / run.field.N, (e.y) / run.field.N); run.field.sx = e.x; run.field.sy = e.y; run.events.push(e); }
          else if (e.type === 'param') run.set(e.key, e.value instanceof PyFloat ? e.value.v : e.value);
        }
        run.advance(1);
        if (onStep) onStep(run);
      }
      return run;
    }
  }

  /* ───────────────────────── 8. Citadel passport pipeline ───────────────────────── */

  function kernelBundle() {
    const census = e47Census();
    const kernel = buildKernel(census);
    const projector = projectorWitness(kernel, 47);
    const errs = contractionRun(kernel, census, 47, 240);
    return { census, kernel, projector, contraction: { errs, rate: contractionRate(errs), passes: 240, seed: 47 } };
  }

  function round(x, digits = 12) { return Number(x.toPrecision(digits)); }

  function certify(run, bundle, { parentCertificate = null, surface = 'browser' } = {}) {
    const parent = parentCertificate ? parentCertificate.certificate_digest : null;
    const { census, projector, contraction } = bundle;
    const field = run.field, reg = run.register;
    const obs = reg.observables();
    const minEig = reg.minEigenvalue();
    const model = field.screenModel();
    const I = field.intensity;
    let imax = 0;
    for (let y = 0; y < field.N; y++) imax = Math.max(imax, I[y]);
    const corr = model && imax > 0 ? pearson(Array.from(I, (v) => v / imax), model, 4, field.N - 4) : null;
    const pt = ptSpectrum(run.params.gamma, 1);
    const ptErr = Math.abs(ptNorm(10, run.params.gamma) - ptNormRK4(10, run.params.gamma)) / Math.max(1, ptNorm(10, run.params.gamma));
    const P = run.params;

    const input = makePacket({
      kind: 'aetheris.kernelos.run',
      payload: {
        params: { ...P, f: F(P.f), g: F(P.g), gamma: F(P.gamma), T1: F(P.T1), T2: F(P.T2), J: F(P.J) },
        initial_params: { ...run.initialParams, f: F(run.initialParams.f), g: F(run.initialParams.g), gamma: F(run.initialParams.gamma), T1: F(run.initialParams.T1), T2: F(run.initialParams.T2), J: F(run.initialParams.J) },
        initial_source: run.initialSource.map(F),
        events: run.events.map((e) => ({ ...e })),
        step: run.step,
        units: 'normalized: c = Δx = 1',
      },
      metadata: { app: 'AETHERIS / KernelOS', app_version: APP_VERSION, surface, contract: 'docs/aetheris_runtime.md' },
      parent_digest: parent,
      producer: 'aetheris.kernelos',
    });

    const E0 = 'E0', E1 = 'E1', E2 = 'E2';
    const modules = [
      {
        name: 'kartekeya.e47', version: APP_VERSION, evidence_class: E0,
        execute: () => ({
          payload: { kernel_dimension: census.kernel_dimension, selector_roots: census.selector_roots },
          checks: [
            check('carrier_dimension', census.carrier_dimension === 125, census.carrier_dimension, 125, null, E0),
            check('sector_dimensions', census.sectors.map((s) => s.dimension).join(',') === '1,9,25,28,27,22,13', census.sectors.map((s) => s.dimension), [1, 9, 25, 28, 27, 22, 13], null, E0),
            check('casimir_mean', census.moments.mu.text === '18', census.moments.mu.text, '18', null, E0),
            check('casimir_variance', census.moments.variance.text === '144', census.moments.variance.text, '144', null, E0),
            check('selector_roots_in_spectrum', census.roots_in_spectrum, census.selector_roots, [6, 30], null, E0),
            check('kernel_dimension', census.kernel_dimension === 47, census.kernel_dimension, 47, null, E0),
            check('k2_gap_and_max', census.k2_gap === 11664 && census.k2_max === 186624, [census.k2_gap, census.k2_max], [11664, 186624], null, E0),
            check('optimal_contraction', census.eps_star.text === '1/99144' && census.rho_star.text === '15/17', [census.eps_star.text, census.rho_star.text], ['1/99144', '15/17'], null, E0),
          ],
          measurements: {
            sector_lambdas: census.sectors.map((s) => s.lambda),
            sector_dimensions: census.sectors.map((s) => s.dimension),
            coherence_fraction: census.coherence_fraction.text,
            projector_closed_form: `C(C−2)(C−12)(C−20)(C−${census.projector_closed_form.shift_text})(C−42)/${census.projector_closed_form.denominator_text}`,
          },
        }),
      },
      {
        name: 'e47.projector', version: APP_VERSION, evidence_class: E1,
        execute: () => ({
          payload: { trace: F(round(projector.trace)) },
          checks: [
            check('e47_rank', projector.rank === 47, projector.rank, 47, null, E1),
            check('projector_trace', Math.abs(projector.trace - 47) <= 1e-8, F(projector.trace), F(47), 1e-8, E1),
            check('projector_idempotence', projector.idempotence <= 1e-8, F(projector.idempotence), F(0), 1e-8, E1),
            check('projection_residual', projector.residual <= 1e-8, F(projector.residual), F(0), 1e-8, E1),
            check('projected_state_invariant', projector.leakage <= 1e-8, F(projector.leakage), F(0), 1e-8, E1),
          ],
          measurements: { symmetry: F(projector.symmetry), commutator_with_casimir: F(projector.commutator), seed: projector.seed, residual_normalization: census.k_spectral_norm },
        }),
      },
      {
        name: 'e47.contraction', version: APP_VERSION, evidence_class: E1,
        execute: () => ({
          payload: { rate: F(round(contraction.rate)) },
          checks: [check('measured_rate_matches_15_17', Math.abs(contraction.rate - 15 / 17) <= 1e-3, F(contraction.rate), F(15 / 17), 1e-3, E1)],
          measurements: { passes: contraction.passes, seed: contraction.seed, window: [40, 160], relative_error_at_160: F(contraction.errs[160]) },
        }),
      },
      {
        name: 'waveforge.fdtd', version: APP_VERSION, evidence_class: E2,
        execute: () => {
          const energy = field.energy();
          const fieldDigest = digestData(field.interior());
          const gauss = field.magneticDivergence(), domain = field.huygensDomain();
          const checks = [
            check('cfl_stable', field.courant() < 1, F(field.courant()), '< 1', null, E2),
            check('energy_finite', Number.isFinite(energy), F(energy), 'finite', null, E2),
            check('magnetic_gauss_law', gauss <= 1e-10, F(gauss), '≤ 1e-10', null, E1),
          ];
          if (corr !== null && domain === null && field.accumSteps >= 600 && !run.events.some((e) => e.type === 'pulse' && run.step - e.step < 600)) {
            checks.push(check('screen_matches_huygens_model', corr >= 0.9, F(corr), '≥ 0.9', null, E2));
          }
          return {
            payload: { field_sha256: fieldDigest },
            checks,
            measurements: {
              grid: [field.N, field.N], pml_cells: field.pml, courant: F(field.S), cfl_number: F(field.courant()),
              energy: F(energy), steps: field.steps, time: F(field.time), source: [field.sx, field.sy],
              probes: field.probeValues().map(F), screen_model_correlation: corr === null ? null : F(corr),
              huygens_domain: field.geometry === 'open' ? 'no slits' : domain || 'classic double slit',
              polarization: 'E_z (TM_z in Taflove notation): E_z, H_x, H_y',
            },
          };
        },
      },
      {
        name: 'register.lindblad', version: APP_VERSION, evidence_class: E2,
        execute: () => ({
          payload: { rho_sha256: digestData({ re: reg.rr, im: reg.ri }) },
          checks: [
            check('trace_preserved', Math.abs(obs.trace - 1) <= 1e-9, F(obs.trace), F(1), 1e-9, E2),
            check('hermitian', obs.hermiticity <= 1e-12, F(obs.hermiticity), F(0), 1e-12, E2),
            check('positive', minEig >= -1e-9, F(minEig), '≥ 0', 1e-9, E2),
            check('t2_le_2t1', reg.T2 <= 2 * reg.T1, [F(reg.T1), F(reg.T2)], 'T2 ≤ 2·T1', null, E2),
          ],
          measurements: {
            purity: F(obs.purity), entropy_qubit0_bits: F(obs.entropy0), concurrence_q0_q1: F(obs.concurrence01),
            populations: obs.pops.map(F), bloch: obs.blochs.map((b) => b.map(F)), gamma_phi: F(reg.gammaPhi),
            drive: 'semiclassical: g·E_z(probe)·σx, no back-action on the field',
          },
        }),
      },
      {
        name: 'spectrum.pt', version: APP_VERSION, evidence_class: E1,
        execute: () => ({
          payload: { phase: pt.phase },
          checks: [check('closed_form_propagator', ptErr <= 1e-8, F(ptErr), F(0), 1e-8, E1)],
          measurements: { gamma_over_kappa: F(run.params.gamma), eigenvalues: pt.eig.map((z) => [F(z.re), F(z.im)]), phase: pt.label },
        }),
      },
      {
        name: 'citadel.passport', version: APP_VERSION, evidence_class: E1,
        execute: () => ({
          payload: { sealed_step: run.step },
          checks: [
            check('parent_certificate_reproduces', parentCertificate === null || verifyCertificate(parentCertificate), parent, parent === null ? 'genesis (no parent)' : 'parent digest recomputes from its record', null, E1),
            check('input_packet_links_parent', input.parent_digest === parent, input.parent_digest, parent, null, E1),
          ],
          measurements: { checkpoint_interval: CHECKPOINT, parent_certificate: parent },
        }),
      },
    ];
    const cert = runPipeline(input, modules);
    Object.defineProperty(cert, 'input_packet', { value: input, enumerable: false });
    return cert;
  }

  return {
    DM, APP_VERSION, CHECKPOINT, DEFAULTS, MATERIALS, GEOMETRIES, INITIAL_STATES, FIELD_KEYS,
    sha256Hex, canonicalJSON, pyFloatRepr, digestData, F, PyFloat, toPlain, prettyJSON, parsePassport,
    makePacket, evolvePacket, runPipeline, verifyCertificate, check,
    mulberry32, gaussVector, matmul, matvec, jacobiEigen, hermitianEigenvalues, hermitianSqrt, realEigenvalues,
    e47Census, buildKernel, projectorWitness, contractionRun, contractionRate, kernelBundle,
    Waveforge, Register, Run, concurrence, binaryEntropy, pearson,
    ptSpectrum, ptNorm, ptNormRK4, certify,
  };
});
