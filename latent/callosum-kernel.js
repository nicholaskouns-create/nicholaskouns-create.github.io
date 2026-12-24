// A small driver for the Coq kernel in the browser (jsCoq 0.17.1, Coq compiled to JavaScript).
// Every file is checked against a pinned SHA-256 before it runs.
import { unzipSync } from './callosum-unzip.js';
const FILES = {
  'backend/jsoo/jscoq_worker.bc.js': '2f7c21f7bc7da5aa3133fa12dd72661a8f3d87e41c377679167641085521c126',
  'coq-pkgs/init.coq-pkg': '004c0404ab88d3556ed2e83ef65233a3b016d67eb9710fcd2c8650ed9a202bcc',
  'coq-pkgs/coq-base.coq-pkg': '5374b34f22f7002d617f9152702f95b113e396d30fdcbfd4a5b484c9dd511d29',
  'coq-pkgs/coq-collections.coq-pkg': 'b5c8178ae6b15bb8c9db31d0c3864c811e59f336a6ff36971ac274e4843d8fc4',
  'coq-pkgs/coq-arith.coq-pkg': 'ec52733ba7c560cd12d9fa91d9cf29f7b925d350dc8e0ee34a8fb939070e30c3',
  'coq-pkgs/coq-reals.coq-pkg': '7c0386f9da5880977f02eb6d89ebf7540360631fc147b230c32948a7987de5bb',
};
const SOURCES = [new URL('./node_modules/jscoq/', import.meta.url).href, 'https://cdn.jsdelivr.net/npm/jscoq@0.17.1/'];
const CACHE = 'callosum-coq-0.17.1';
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async x => hex(await crypto.subtle.digest('SHA-256', typeof x === 'string' ? new TextEncoder().encode(x) : x));

async function fetchPinned(path, say) {
  const key = 'https://callosum.invalid/' + path;
  let cache = null; try { cache = await caches.open(CACHE); } catch { /* private window */ }
  const kept = cache && await cache.match(key).catch(() => null);
  if (kept) { const b = await kept.arrayBuffer(); if (await sha256(b) === FILES[path]) return b; }
  let why = '';
  for (const base of SOURCES) {
    try {
      const r = await fetch(base + path, base.startsWith('https://cdn') ? { mode: 'cors', credentials: 'omit' } : {});
      if (!r.ok) { why = 'HTTP ' + r.status; continue; }
      const b = await r.arrayBuffer();
      if (await sha256(b) !== FILES[path]) { why = 'fingerprint mismatch'; continue; }
      if (cache) await cache.put(key, new Response(b.slice(0))).catch(() => {});
      return b;
    } catch (e) { why = e.message; }
  }
  throw Error('Could not load ' + path.split('/').pop() + ' (' + why + ')');
}

// Sentences of a .v file: comments skipped, bullets and braces on their own.
export function sentences(text) {
  const out = []; let b = '', d = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(' && text[i + 1] === '*') { d++; i++; continue; }
    if (d) { if (c === '*' && text[i + 1] === ')') { d--; i++; } continue; }
    b += c;
    if (!b.slice(0, -1).trim() && '{}-+'.includes(c)) { out.push(c); b = ''; continue; }
    if (c === '.' && (i + 1 === text.length || /\s/.test(text[i + 1]))) { out.push(b.trim()); b = ''; }
  }
  return out;
}
const flat = p => !Array.isArray(p) ? '' : p[0] === 'Pp_string' ? p[1] : p[0] === 'Pp_glue' ? p[1].map(flat).join('') : p[0] === 'Pp_box' || p[0] === 'Pp_tag' ? flat(p[2]) : p[0] === 'Pp_print_break' ? ' ' : p[0] === 'Pp_force_newline' ? '\n' : '';

export class Kernel {
  constructor() { this.subs = new Set(); this.tip = 1; this.next = 2; this.queue = Promise.resolve(); this.name = 0; }
  send(m) { this.worker.postMessage(m); }
  until(f) { return new Promise((res, rej) => { const s = m => { if (m === null) { this.subs.delete(s); rej(Error(this.dead)); } else if (f(m)) { this.subs.delete(s); res(m); } }; this.subs.add(s); }); }
  async boot(say = () => {}) {
    const names = Object.keys(FILES), got = {};
    for (const [i, n] of names.entries()) { say(`Loading Coq, file ${i + 1} of ${names.length}`); got[n] = await fetchPinned(n); }
    const url = URL.createObjectURL(new Blob([got[names[0]]], { type: 'text/javascript' }));
    this.worker = new Worker(url);
    this.worker.onmessage = e => { for (const s of [...this.subs]) s(e.data); };
    this.worker.onerror = e => { this.dead = 'Coq stopped: ' + (e.message || 'worker error'); for (const s of [...this.subs]) s(null); };
    const dirs = new Set();
    for (const n of names.slice(1)) {
      const z = unzipSync(new Uint8Array(got[n]));
      for (const k in z) if (/\.(vo|cma|js)$/.test(k)) { dirs.add(k.replace(/\/[^/]+$/, '')); this.worker.postMessage(['Put', '/lib/' + k, z[k]], [z[k].buffer]); }
      got[n] = null;
    }
    say('Starting Coq');
    const ready = this.until(m => m[0] === 'Ready' || /Exn$/.test(m[0]));
    this.send(['Init', { implicit_libs: true, coq_options: [], debug: { coq: false, stm: false }, lib_path: [...dirs].map(d => [d.split('/'), ['/lib']]) }]);
    this.send(['NewDoc', { lib_init: ['Coq.Init.Prelude'] }]);
    const r = await ready; if (r[0] !== 'Ready') throw Error('Coq did not start');
    this.tip = r[1]; this.next = r[1] + 1;
  }
  async exec(text) {
    const id = this.next++, bad = m => /Exn$/.test(m[0]), msg = m => String(m[1] && m[1].msg || m[1] || 'rejected').trim();
    let p = this.until(m => bad(m) || m[0] === 'Added' || m[0] === 'Pending'); this.send(['Add', this.tip, id, text, false]); let a = await p;
    if (a[0] === 'Pending') { p = this.until(m => bad(m) || m[0] === 'Added'); this.send(['Add', this.tip, id, text, true]); a = await p; }
    if (bad(a)) throw Error(msg(a));
    p = this.until(m => bad(m) || (m[0] === 'Feedback' && m[1].span_id === id && String(m[1].contents) === 'Processed'));
    this.send(['Exec', id]); const d = await p; if (bad(d)) throw Error(msg(d));
    this.tip = id;
  }
  rewind(tip, first) { if (this.next === first) return Promise.resolve(); const p = this.until(m => m[0] === 'Cancelled' || /Exn$/.test(m[0])); this.send(['Cancel', first]); return p.then(() => { this.tip = tip; }); }
  lock(fn) { const r = this.queue.then(fn); this.queue = r.catch(() => {}); return r; }
  load(text, tick = () => {}) {
    return this.lock(async () => { const list = sentences(text); for (const [i, s] of list.entries()) { await this.exec(s); tick(i + 1, list.length, s); } return list.length; });
  }
  // One claim: state it, prove it, close it with Qed. Refusal leaves the kernel exactly as it was.
  claim(statement, tactics) {
    return this.lock(async () => {
      const tip = this.tip, first = this.next, t = performance.now(), name = 'live_' + (++this.name);
      try {
        for (const s of [`Lemma ${name} : ${statement}.`, 'Proof.', ...tactics, 'Qed.']) await this.exec(s);
        await this.rewind(tip, first); return { ok: true, ms: Math.round(performance.now() - t) };
      } catch (e) { if (this.dead) throw e; await this.rewind(tip, first); return { ok: false, ms: Math.round(performance.now() - t), why: e.message }; }
    });
  }
}
