import { laboratory } from "./laboratory.js";

const Q = 8380417;
const BLOCK = 47;
const REJECT = Math.floor(0x100000000 / Q) * Q;

const SECTORS = [
  { lambda: 0, dim: 1, kernel: false, mu: 180, mu2: 32400 },
  { lambda: 2, dim: 9, kernel: false, mu: 112, mu2: 12544 },
  { lambda: 6, dim: 25, kernel: true, mu: 0, mu2: 0 },
  { lambda: 12, dim: 28, kernel: false, mu: -108, mu2: 11664 },
  { lambda: 20, dim: 27, kernel: false, mu: -140, mu2: 19600 },
  { lambda: 30, dim: 22, kernel: true, mu: 0, mu2: 0 },
  { lambda: 42, dim: 13, kernel: false, mu: 432, mu2: 186624 },
];

const LINKS = [
  ["spectral_engine.py", "Locked carrier, P₄₇, gap 11664, rate 15/17.", "https://github.com/nicholaskouns-create/E47-Kartekeya/blob/main/research/e47/validation/spectral_engine.py"],
  ["Quinary laboratory", "F₅ over F_q⁴ and the Dilithium NTT. T = F₅ ⊗ N.", "https://nicholaskouns-create.github.io/quinary-lattice/"],
  ["engine.js", "The laboratory this page runs.", "https://github.com/nicholaskouns-create/nicholaskouns-create.github.io/blob/main/quinary-lattice/engine.js"],
  ["Quinary occupancy", "The 5³ packing the Fourier axis sits on.", "https://nicholaskouns-create.github.io/quinary-occupancy/"],
  ["FlowShield engine", "Authorization simulator and its public engine source.", "https://github.com/nicholaskouns-create/nicholaskouns-create.github.io/blob/main/flowshield-engine.js"],
  ["Unified E₄₇ PQC monograph", "Kernel, contraction, ML-KEM, SHOE gate.", "https://nicholaskouns-create.github.io/e47-casimir-filter/unified-pqc.html"],
  ["FlowShield primer", "Projector, NTT, threshold Ring-LWE.", "https://nicholaskouns-create.github.io/flowshield-pqc-primer.html"],
  ["FlowShield", "Authority chains and receipts.", "https://nicholaskouns-create.github.io/flowshield.html"],
  ["auth-kernel", "A signature does not derive Invoke.", "https://github.com/nicholaskouns-create/auth-kernel"],
  ["Authorization invariant", "The separation invariant, rendered.", "https://nicholaskouns-create.github.io/authorization-invariant/"],
  ["E₄₇ quantum error correction", "Knill–Laflamme on the 47-dimensional code.", "https://nicholaskouns-create.github.io/e47-qec/"],
  ["Monorail", "Lean and Coq passports.", "https://nicholaskouns-create.github.io/monorail-operations/"],
  ["SEE Citadel", "A bad hash is refused.", "https://orbit-coral-delta-fjord.grok.me/"],
  ["The Mathematical City", "125 → K → 47.", "https://nicholaskouns-create.github.io/"],
  ["Kartekeya", "Instrument portal.", "https://nicholaskouns-create.github.io/E47-Kartekeya/"],
  ["Spectral ledger", "The same invariants, recomputed beside AES.", "https://nicholaskouns-create.github.io/E47-Kartekeya/interfaces/spectral-ledger/"],
  ["E₄₇ formalism", "Step 1/99144, rate 15/17.", "https://nicholaskouns-create.github.io/e47-formalism/"],
  ["The 47/125 sector", "Six claims as discrete deductions.", "https://nicholaskouns-create.github.io/e47-six-claims/"],
  ["Spectral kernel", "The public kernel page.", "https://nicholaskouns-create.github.io/e47-spectral-kernel/"],
  ["Q5 ledger", "π = 25x + 5y + z. Not a change of the SU(2) basis.", "https://nicholaskouns-create.github.io/E47-Kartekeya/interfaces/q5/"],
  ["KER", "ker K = 47, eight angles.", "https://nicholaskouns-create.github.io/ker/"],
  ["Quantum clock", "Proper time in the protected sector.", "https://nicholaskouns-create.github.io/Time/"],
  ["Identity", "Lean and Coq sources.", "https://nicholaskouns-create.github.io/Identity/"],
  ["Instruments", "The catalogue.", "https://nicholaskouns-create.github.io/instruments/"],
  ["Live work", "Everything currently running.", "https://nicholaskouns-create.github.io/work/"],
  ["GRID", "Infrastructure intelligence beside the kernel.", "https://nicholaskouns-create.github.io/Identity/grid/"],
  ["Swarm", "The murmuration instrument.", "https://nicholaskouns-create.github.io/swarm/"],
  ["Tower", "Fibonacci–Lucas tower of E₄₇.", "https://nicholaskouns-create.github.io/tower/"],
  ["AIMS journal index", "The public index of the E₄₇ applications.", "https://www.aims.healthcare/journal/nicholas-kouns-e47-recursive-intelligence-applications-index"],
  ["AIMS Research", "aims.healthcare", "https://www.aims.healthcare/"],
];

function mod(value) {
  const r = value % Q;
  return r < 0 ? r + Q : r;
}

function p47(lambda) {
  const n = BigInt(lambda);
  const num = n * (n - 2n) * (n - 12n) * (n - 20n) * (n - 31n) * (n - 42n);
  if (num % 1814400n !== 0n) throw new Error("normalizer");
  return Number(num / 1814400n);
}

function spectralLines() {
  const lines = [];
  const dim = SECTORS.reduce((s, row) => s + row.dim, 0);
  const kernel = SECTORS.filter((row) => row.kernel).reduce((s, row) => s + row.dim, 0);
  const gap = Math.min(...SECTORS.filter((row) => !row.kernel).map((row) => row.mu2));
  const top = Math.max(...SECTORS.map((row) => row.mu2));
  lines.push(["dim H = 125", dim === 125]);
  lines.push(["dim ker K = 47", kernel === 47]);
  lines.push(["rank K = 78", dim - kernel === 78]);
  lines.push(["Ω_c = 47/125", kernel * 125 === 47 * dim]);
  let projector = true;
  let mu = true;
  for (const row of SECTORS) {
    if (p47(row.lambda) !== (row.kernel ? 1 : 0)) projector = false;
    const got = (row.lambda - 6) * (row.lambda - 30);
    if (got !== row.mu || got * got !== row.mu2) mu = false;
  }
  lines.push(["P₄₇ is 1 on {6, 30} and 0 elsewhere", projector]);
  lines.push(["μ and μ² match the locked table", mu]);
  lines.push(["Δ = 11664 and Λ = 186624", gap === 11664 && top === 186624]);
  lines.push(["κ = Λ/Δ = 16", top / gap === 16]);
  lines.push(["(Λ−Δ)/(Λ+Δ) = 15/17", (top - gap) * 17 === (top + gap) * 15]);
  lines.push(["both extremes of Γ have absolute value 15/17", Math.abs(99144 - gap) * 17 === 99144 * 15 && Math.abs(99144 - top) * 17 === 99144 * 15]);
  lines.push(["Tr P₄₇ = 47", kernel === 47]);
  return lines;
}

function holds(y) {
  const x = Array(125).fill(0);
  for (let i = 0; i < 25; i++) x[10 + i] = y[i];
  for (let i = 0; i < 22; i++) x[90 + i] = y[25 + i];
  let off = 0;
  for (const row of SECTORS) {
    const projector = p47(row.lambda);
    for (let k = 0; k < row.dim; k++) {
      const value = x[off + k];
      if (mod(projector * value - value) !== 0) return { idempotent: false, kernel: false, nonzero: 0 };
      if (mod(row.mu * value) !== 0) return { idempotent: true, kernel: false, nonzero: 0 };
    }
    off += row.dim;
  }
  return { idempotent: true, kernel: true, nonzero: x.filter((value) => value !== 0).length };
}

async function digest(label) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(label)));
}

async function deriveUnitary(secret) {
  if (!secret) return null;
  const perm = Array.from({ length: BLOCK }, (_, i) => i);
  let pool = [];
  let counter = 0;
  const nextBelow = async (bound) => {
    while (true) {
      if (!pool.length) {
        const block = await digest(`unbreakable/u-sigma/${secret}/${counter++}`);
        const view = new DataView(block.buffer);
        pool = Array.from({ length: 8 }, (_, i) => view.getUint32(i * 4));
      }
      const word = pool.pop();
      if (word < Math.floor(0x100000000 / bound) * bound) return word % bound;
    }
  };
  for (let i = BLOCK - 1; i > 0; i--) {
    const j = await nextBelow(i + 1);
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const signs = [];
  let filled = 0;
  let n = 0;
  while (filled < BLOCK) {
    const block = await digest(`unbreakable/u-sigma-signs/${secret}/${n++}`);
    for (const byte of block) {
      if (filled === BLOCK) break;
      signs.push(byte & 1 ? 1 : Q - 1);
      filled += 1;
    }
  }
  return { perm, signs };
}

function applyU(y, u) {
  return u.perm.map((from, i) => mod(u.signs[i] * y[from]));
}
function applyUInv(z, u) {
  const out = Array(BLOCK).fill(0);
  for (let i = 0; i < BLOCK; i++) out[u.perm[i]] = mod(u.signs[i] * z[i]);
  return out;
}

function randomSymbol() {
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < REJECT) return buf[0] % Q;
  }
}

function layer2(symbols) {
  const lab = laboratory(false);
  const lifted = lab.blank();
  symbols.forEach((value, index) => {
    lifted[0][index] = lab.sc(lab.O, value);
  });
  const back = lab.tensor(lab.tensor(lifted, false), true);
  return JSON.stringify(back) === JSON.stringify(lifted);
}

let sealed = null;

async function seal() {
  const message = document.querySelector("#message").value;
  const secret = document.querySelector("#secret").value;
  const useLayer2 = document.querySelector("#layer2").checked;
  const err = document.querySelector("#err");
  err.textContent = "";
  const encoded = new TextEncoder().encode(message);
  if (!encoded.length) return;
  if (encoded.length > 4096) {
    err.textContent = "This instrument seals up to 4096 bytes at a time.";
    return;
  }
  const payload = new Uint8Array(4 + encoded.length);
  new DataView(payload.buffer).setUint32(0, encoded.length);
  payload.set(encoded, 4);
  const unitary = await deriveUnitary(secret);
  const ciphertext = [];
  const pads = [];
  let held = null;
  let round = null;
  for (let offset = 0; offset < payload.length; offset += BLOCK) {
    const residue = Array(BLOCK).fill(0);
    for (let j = 0; j < BLOCK && offset + j < payload.length; j++) residue[j] = payload[offset + j];
    if (!held) {
      held = holds(residue);
      if (useLayer2) round = layer2(residue);
    }
    const masked = unitary ? applyU(residue, unitary) : residue;
    const pad = Array.from({ length: BLOCK }, () => randomSymbol());
    ciphertext.push(masked.map((value, index) => mod(value + pad[index])));
    pads.push(pad);
  }
  sealed = { ciphertext, pads, secret };
  document.querySelector("#metrics").hidden = false;
  document.querySelector("#m1").textContent = held.idempotent ? "exact" : "fail";
  document.querySelector("#m2").textContent = held.kernel ? "exact" : "fail";
  document.querySelector("#m3").textContent = `${held.nonzero} / 125`;
  document.querySelector("#m4").textContent = useLayer2 ? (round ? "exact" : "fail") : "off";
  document.querySelector("#cipher").textContent = ciphertext[0].join(" ") + (ciphertext.length > 1 ? " …" : "");
  document.querySelector("#pad").value = pads.map((row) => row.join(" ")).join("\n");
  document.querySelector("#open").disabled = false;
  document.querySelector("#opened").hidden = true;
  document.querySelector("#openerr").textContent = "";
}

async function open() {
  const box = document.querySelector("#openerr");
  const out = document.querySelector("#opened");
  box.textContent = "";
  out.hidden = true;
  if (!sealed) return;
  const lines = document.querySelector("#pad").value.trim().split(/\n+/);
  if (lines.length !== sealed.ciphertext.length) {
    box.textContent = "The pad does not match this ciphertext.";
    return;
  }
  const pads = [];
  for (const line of lines) {
    const row = line.trim().split(/\s+/).map(Number);
    if (row.length !== BLOCK || row.some((value) => !Number.isInteger(value) || value < 0 || value >= Q)) {
      box.textContent = "The pad must be one line of 47 field elements per block.";
      return;
    }
    pads.push(row);
  }
  try {
    const unitary = await deriveUnitary(document.querySelector("#secret").value);
    const payload = new Uint8Array(sealed.ciphertext.length * BLOCK);
    sealed.ciphertext.forEach((block, index) => {
      const masked = block.map((value, j) => mod(value - pads[index][j]));
      const residue = unitary ? applyUInv(masked, unitary) : masked;
      for (let j = 0; j < BLOCK; j++) {
        if (residue[j] > 255) throw new Error("The pad does not open this ciphertext.");
        payload[index * BLOCK + j] = residue[j];
      }
    });
    const length = new DataView(payload.buffer).getUint32(0);
    if (length > payload.length - 4) throw new Error("The pad does not open this ciphertext.");
    out.textContent = new TextDecoder("utf-8", { fatal: true }).decode(payload.subarray(4, 4 + length));
    out.hidden = false;
  } catch (error) {
    box.textContent = error instanceof Error ? error.message : "The pad does not open this ciphertext.";
  }
}

function renderSpectral() {
  const log = document.querySelector("#log");
  for (const [label, pass] of spectralLines()) {
    const item = document.createElement("li");
    item.textContent = `${pass ? "pass" : "fail"}  ${label}`;
    log.append(item);
  }
}

document.querySelector("#seal").addEventListener("click", () => {
  seal().catch((error) => {
    document.querySelector("#err").textContent = error.message;
  });
});
document.querySelector("#open").addEventListener("click", () => {
  open().catch((error) => {
    document.querySelector("#openerr").textContent = error.message;
  });
});
document.querySelector("#lab").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  button.textContent = "Running elimination";
  try {
    const lab = laboratory(true);
    const log = document.querySelector("#log");
    for (const label of lab.checks) {
      const item = document.createElement("li");
      item.textContent = `pass  ${label}`;
      log.append(item);
    }
    const ranks = document.createElement("li");
    ranks.textContent = `pass  weight ranks ${lab.ranks.join(",")}`;
    log.append(ranks);
  } catch (error) {
    const item = document.createElement("li");
    item.textContent = error.message;
    document.querySelector("#log").append(item);
  } finally {
    button.textContent = "Laboratory finished";
  }
});

const list = document.querySelector("#links");
for (const [title, detail, href] of LINKS) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = href;
  link.target = "_blank";
  link.rel = "noreferrer";
  link.innerHTML = `${title}<small>${detail}</small>`;
  item.append(link);
  list.append(item);
}
renderSpectral();
