// src/lib/ker/engine.ts
var OMEGA_C = 47 / 125;
var N = 5;
var CELLS = N * N * N;
var ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
var DOMAINS = [
  "RAND",
  "Defense",
  "MITRE",
  "Space",
  "Health",
  "AI",
  "Resilience",
  "Safety"
];
var SECTOR_DIM = [1, 9, 25, 28, 27, 22, 13];
var CASIMIR = [0, 1, 2, 3, 4, 5, 6].map((j) => j * (j + 1));
var MU = CASIMIR.map((c) => (c - 6) * (c - 30));
var P47_NORM = 1814400;
var DIR_DELTA = {
  "x+": { x: 1, y: 0, z: 0 },
  "x-": { x: -1, y: 0, z: 0 },
  "y+": { x: 0, y: 1, z: 0 },
  "y-": { x: 0, y: -1, z: 0 },
  "z+": { x: 0, y: 0, z: 1 },
  "z-": { x: 0, y: 0, z: -1 }
};
var DIRS = Object.keys(DIR_DELTA);
function idx(x, y, z) {
  return x + N * y + N * N * z;
}
function p47(c) {
  return (c - 31) * c * (c - 2) * (c - 12) * (c - 20) * (c - 42) / P47_NORM;
}
function assertLocks() {
  const mu = [180, 112, 0, -108, -140, 0, 432];
  const casimir = [0, 2, 6, 12, 20, 30, 42];
  if (!CASIMIR.every((v, i) => v === casimir[i])) throw new Error("casimir lock failed");
  if (!MU.every((v, i) => v === mu[i])) throw new Error("mu lock failed");
  const ker = SECTOR_DIM[2] + SECTOR_DIM[5];
  if (ker !== 47) throw new Error("ker K \u2260 47");
  if (SECTOR_DIM.reduce((s, n) => s + n, 0) !== 125) throw new Error("dim H \u2260 125");
  const projector = CASIMIR.map(p47);
  const expected = [0, 0, 1, 0, 0, 1, 0];
  if (!projector.every((v, i) => Math.abs(v - expected[i]) < 1e-9)) {
    throw new Error("P47 projector lock failed");
  }
}
function braid(t) {
  return Math.cos((30 - 6) / 47 * t * 0.65);
}
function braidOpen(t) {
  return braid(t) > 0.82;
}
function inBounds(x, y, z) {
  return x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N;
}
function hash(i, seed) {
  let x = i + 1 + seed * 131 | 0;
  x = Math.imul(x ^ x >>> 15, 1 | x);
  x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
  return ((x ^ x >>> 14) >>> 0) / 4294967296;
}
function bfs() {
  const start = { x: 2, y: 2, z: 2 };
  const seen = /* @__PURE__ */ new Set([idx(2, 2, 2)]);
  const queue = [start];
  const order = [start];
  const steps = [
    { x: 1, y: 0, z: 0 },
    { x: -1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: -1, z: 0 },
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 0, z: -1 }
  ];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const d of steps) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      const nz = cur.z + d.z;
      if (!inBounds(nx, ny, nz)) continue;
      const i = idx(nx, ny, nz);
      if (seen.has(i)) continue;
      seen.add(i);
      const next = { x: nx, y: ny, z: nz };
      seen.add(i);
      queue.push(next);
      order.push(next);
    }
  }
  return order;
}
var J_ASSIGN = [];
for (let n = 0; n < 25; n++) J_ASSIGN.push(2);
for (let n = 0; n < 22; n++) J_ASSIGN.push(5);
for (let n = 0; n < 1; n++) J_ASSIGN.push(0);
for (let n = 0; n < 9; n++) J_ASSIGN.push(1);
for (let n = 0; n < 28; n++) J_ASSIGN.push(3);
for (let n = 0; n < 27; n++) J_ASSIGN.push(4);
for (let n = 0; n < 13; n++) J_ASSIGN.push(6);
var LAYOUT = bfs();
function buildCity(seed) {
  const cells = new Array(CELLS);
  LAYOUT.forEach((v, order) => {
    const j = J_ASSIGN[order];
    const kernel = j === 2 || j === 5;
    const h = hash(idx(v.x, v.y, v.z), seed);
    let density;
    if (kernel) {
      density = h < 0.22 ? 0.18 + h * 0.5 : 0.48 + h * 0.4;
    } else {
      density = h > 0.78 ? 0.36 + (h - 0.78) * 1.4 : 0.05 + h * 0.28;
    }
    cells[idx(v.x, v.y, v.z)] = {
      x: v.x,
      y: v.y,
      z: v.z,
      j,
      mu: MU[j],
      kernel,
      density
    };
  });
  return cells;
}
var citySeed = 47;
var city = buildCity(47);
function getCity(seed) {
  if (seed !== citySeed) {
    city = buildCity(seed);
    citySeed = seed;
  }
  return city;
}
var rayCache = /* @__PURE__ */ new Map();
function floorRays(angle) {
  const hit = rayCache.get(angle);
  if (hit) return hit;
  const theta = angle * Math.PI / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const groups = /* @__PURE__ */ new Map();
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const bin = Math.round((x - 2) * cos + (y - 2) * sin);
      const along = (x - 2) * -sin + (y - 2) * cos;
      const list = groups.get(bin) ?? [];
      list.push({ i: y * N + x, along });
      groups.set(bin, list);
    }
  }
  const rays = [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => {
    const min = Math.min(...list.map((c) => c.along));
    const max = Math.max(...list.map((c) => c.along));
    const span = max - min || 1;
    return {
      cells: list.map((c) => c.i),
      ramp: list.map((c) => 0.55 + 0.9 * ((c.along - min) / span))
    };
  });
  rayCache.set(angle, rays);
  return rays;
}
function floorField(values, z) {
  const field = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) field[y * N + x] = values[idx(x, y, z)];
  }
  return field;
}
function projectFloor(values, z, angle) {
  const field = floorField(values, z);
  const rays = floorRays(angle);
  const sums = rays.map((ray) => ray.cells.reduce((s, i) => s + field[i], 0));
  const bins = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t = i * (sums.length - 1) / (N - 1);
    const a = Math.floor(t);
    const b = Math.min(sums.length - 1, a + 1);
    bins[i] = sums[a] * (1 - (t - a)) + sums[b] * (t - a);
  }
  return bins;
}
function artAngle(belief, truth, z, angle) {
  const next = new Float32Array(belief);
  const field = floorField(next, z);
  const truthField = floorField(truth, z);
  for (let i = 0; i < field.length; i++) field[i] *= 0.94;
  for (const ray of floorRays(angle)) {
    let predicted = 0;
    let measured = 0;
    let weight = 0;
    for (let k = 0; k < ray.cells.length; k++) {
      predicted += field[ray.cells[k]];
      measured += truthField[ray.cells[k]];
      weight += ray.ramp[k];
    }
    const corr = 0.85 * (measured - predicted) / weight;
    for (let k = 0; k < ray.cells.length; k++) field[ray.cells[k]] += corr * ray.ramp[k];
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const value = field[y * N + x];
      next[idx(x, y, z)] = value > 0 ? value : 0;
    }
  }
  return next;
}
function floorError(belief, cells, z) {
  let acc = 0;
  let norm = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = idx(x, y, z);
      const d = belief[i] - cells[i].density;
      acc += d * d;
      norm += cells[i].density * cells[i].density;
    }
  }
  return Math.sqrt(acc) / (Math.sqrt(norm) + 1e-9);
}
function kernelFraction(cells, z) {
  let k = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (cells[idx(x, y, z)].kernel) k++;
  return k / (N * N);
}
function residualBins(belief, truth, z, angle) {
  const measured = projectFloor(truth, z, angle);
  const predicted = projectFloor(belief, z, angle);
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) out[i] = measured[i] - predicted[i];
  return out;
}
function residualEnergy(belief, truth, z) {
  let acc = 0;
  for (const angle of ANGLES) {
    const row = residualBins(belief, truth, z, angle);
    for (const value of row) acc += value * value;
  }
  return Math.sqrt(acc / (ANGLES.length * N));
}
function gaussRank(rows, eps) {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const m = rows.map((row) => Array.from(row, (value) => value));
  let rank = 0;
  for (let col = 0, row = 0; col < width && row < height; col++) {
    let pivot = row;
    for (let i = row + 1; i < height; i++) if (Math.abs(m[i][col]) > Math.abs(m[pivot][col])) pivot = i;
    if (Math.abs(m[pivot][col]) < eps) continue;
    const swap = m[row];
    m[row] = m[pivot];
    m[pivot] = swap;
    const div = m[row][col];
    for (let j = col; j < width; j++) m[row][j] /= div;
    for (let i = 0; i < height; i++) {
      if (i === row) continue;
      const factor = m[i][col];
      if (factor === 0) continue;
      for (let j = col; j < width; j++) m[i][j] -= factor * m[row][j];
    }
    row += 1;
    rank += 1;
  }
  return rank;
}
function floorRank(belief, truth, z) {
  return gaussRank(
    ANGLES.map((angle) => residualBins(belief, truth, z, angle)),
    0.04
  );
}
function rayCells(angleIndex, bin) {
  const rays = floorRays(ANGLES[angleIndex]);
  const t = bin * (rays.length - 1) / (N - 1);
  const ray = rays[Math.max(0, Math.min(rays.length - 1, Math.round(t)))];
  return ray.cells;
}
function correctRay(belief, truth, z, angle, bin) {
  const field = floorField(belief, z);
  const truthField = floorField(truth, z);
  const local = rayCells(ANGLES.indexOf(angle), bin);
  let predicted = 0;
  let measured = 0;
  let weight = 0;
  const rays = floorRays(angle);
  const t = bin * (rays.length - 1) / (N - 1);
  const ray = rays[Math.max(0, Math.min(rays.length - 1, Math.round(t)))];
  for (let k = 0; k < ray.cells.length; k++) {
    predicted += field[ray.cells[k]];
    measured += truthField[ray.cells[k]];
    weight += ray.ramp[k];
  }
  const corr = 0.85 * (measured - predicted) / (weight || 1);
  for (let k = 0; k < local.length; k++) field[local[k]] += corr * ray.ramp[k];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const value = field[y * N + x];
      belief[idx(x, y, z)] = value > 0 ? value : 0;
    }
  }
}
function readFloor(g) {
  const cells = getCity(g.seed);
  const truth = cells.map((cell) => cell.density);
  let stood = 0;
  for (let i = 0; i < CELLS; i++) if (g.seen[i] && cells[i].kernel) stood += 1;
  return {
    rank: floorRank(g.belief, truth, g.player.z),
    energy: residualEnergy(g.belief, truth, g.player.z),
    stood
  };
}
function clone(g) {
  return {
    ...g,
    player: { ...g.player },
    belief: new Float32Array(g.belief),
    seen: new Uint8Array(g.seen),
    coh: new Float32Array(g.coh),
    swarm: g.swarm.map((a) => ({ ...a })),
    packed: g.packed.slice(),
    watches: g.watches.slice(),
    focus: g.focus ? { ...g.focus } : null,
    trace: g.trace.map((point) => ({ ...point }))
  };
}
function finish(g) {
  if (g.phase <= 0 || g.mass <= 0) {
    g.status = "dead";
    g.cause = g.phase <= 0 ? "Phase between C=6 and C=30 slipped." : "Eidolon mass spent.";
    return g;
  }
  if (g.packed.every(Boolean)) {
    assertLocks();
    g.status = "win";
    g.cause = "ker K = 47. Eight angles packed.";
  }
  return g;
}
function moveSwarm(g, cells) {
  const steps = [
    { x: 1, y: 0, z: 0 },
    { x: -1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: -1, z: 0 },
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 0, z: -1 },
    { x: 0, y: 0, z: 0 }
  ];
  for (const agent of g.swarm) {
    if (agent.lie >= 2) continue;
    let best = idx(agent.x, agent.y, agent.z);
    let bestC = g.coh[best];
    let bx = agent.x;
    let by = agent.y;
    let bz = agent.z;
    for (const d of steps) {
      const x = agent.x + d.x;
      const y = agent.y + d.y;
      const z = agent.z + d.z;
      if (!inBounds(x, y, z)) continue;
      const i = idx(x, y, z);
      if (g.coh[i] > bestC) {
        bestC = g.coh[i];
        best = i;
        bx = x;
        by = y;
        bz = z;
      }
    }
    agent.x = bx;
    agent.y = by;
    agent.z = bz;
    const cell = cells[best];
    if (cell.kernel && bestC >= OMEGA_C) {
      g.belief[best] = g.belief[best] * 0.45 + cell.density * 0.55;
      agent.lie = 0;
    } else if (!cell.kernel && bestC >= OMEGA_C) {
      g.belief[best] = Math.max(g.belief[best], 0.5);
      agent.lie += 1;
    }
  }
}
function createGame(seed = 47) {
  assertLocks();
  const cells = getCity(seed);
  const seen = new Uint8Array(CELLS);
  seen[idx(2, 2, 2)] = 1;
  const coh = new Float32Array(CELLS);
  coh.fill(0.04);
  coh[idx(2, 2, 2)] = 0.2;
  return {
    seed,
    t: 0,
    player: { x: 2, y: 2, z: 2 },
    phase: 1,
    mass: 1,
    belief: new Float32Array(CELLS),
    seen,
    coh,
    swarm: ANGLES.map(() => ({ x: 2, y: 2, z: 2, lie: 0 })),
    packed: ANGLES.map(() => false),
    watches: ANGLES.map(() => 0),
    lastAngle: -1,
    focus: null,
    ghost: -1,
    trace: [{ x: 2, y: 2, z: 2 }],
    status: "play",
    cause: "",
    log: "The floor is dark. The sinogram is already true."
  };
}
function watch(g, angle) {
  if (g.status !== "play") return g;
  const next = clone(g);
  const cells = getCity(next.seed);
  const truth = cells.map((c) => c.density);
  next.belief = artAngle(next.belief, truth, next.player.z, ANGLES[angle]);
  next.lastAngle = angle;
  next.watches[angle] += 1;
  next.t += 1;
  moveSwarm(next, cells);
  next.log = `${ANGLES[angle]}\xB0 ${DOMAINS[angle]} folded into this floor.`;
  return finish(next);
}
function breathe(g) {
  if (g.status !== "play") return g;
  const next = clone(g);
  next.t += 1;
  next.mass -= 4e-3;
  next.log = braidOpen(next.t) ? "Braid closed. Release." : "Holding for the braid.";
  return finish(next);
}
function remember(g) {
  const last = g.trace[g.trace.length - 1];
  const here = g.player;
  if (last && last.x === here.x && last.y === here.y && last.z === here.z) return;
  g.trace = [...g.trace, { x: here.x, y: here.y, z: here.z }].slice(-8);
}
function land(g, braided) {
  const i = idx(g.player.x, g.player.y, g.player.z);
  const cell = getCity(g.seed)[i];
  g.seen[i] = 1;
  if (g.ghost === i) g.ghost = -1;
  if (cell.kernel) {
    g.phase = Math.min(1, g.phase + (braided ? 0.025 : -0.01));
    g.mass -= 0.012;
    if (braided && g.lastAngle >= 0 && !g.packed[g.lastAngle]) {
      g.packed[g.lastAngle] = true;
      g.log = `${DOMAINS[g.lastAngle]} packed on the braid.`;
    } else if (braided) {
      g.log = "Kernel hold. That angle was already packed.";
    } else if (!braidOpen(g.t)) {
      g.log = "Kernel. The braid was open, so nothing packed.";
    } else {
      g.log = "Kernel. Hold the step until the braid flares.";
    }
  } else {
    const hit = Math.abs(cell.mu) / 432;
    g.phase -= 0.08 + 0.14 * hit;
    g.mass -= 0.09;
    g.log = `Leakage. J=${cell.j} \u03BC=${cell.mu}.`;
  }
}
function applyStep(g, dir, wantBraid, lock = false) {
  const d = DIR_DELTA[dir];
  const x = g.player.x + d.x;
  const y = g.player.y + d.y;
  const z = g.player.z + d.z;
  g.t += 1;
  if (!inBounds(x, y, z)) {
    g.log = "The 5\xB3 has no outside.";
    return g;
  }
  g.player = { x, y, z };
  const braided = lock || wantBraid && braidOpen(g.t);
  land(g, braided);
  remember(g);
  moveSwarm(g, getCity(g.seed));
  return g;
}
function step(g, dir, wantBraid) {
  if (g.status !== "play") return g;
  return finish(applyStep(clone(g), dir, wantBraid));
}
function paint(g, x, y, z) {
  if (g.status !== "play") return g;
  if (!inBounds(x, y, z)) return g;
  const next = clone(g);
  for (let i = 0; i < next.coh.length; i++) next.coh[i] *= 0.7;
  next.coh[idx(x, y, z)] = 1;
  next.log = "Coherence painted. Scouts follow the field, not you.";
  return next;
}
function scout(g) {
  if (g.status !== "play") return g;
  const next = clone(g);
  next.t += 1;
  moveSwarm(next, getCity(next.seed));
  const lying = next.swarm.filter((a) => a.lie > 0).length;
  next.log = lying > 0 ? `${lying} scout${lying === 1 ? "" : "s"} on leakage. Their report is bright and false.` : "Scouts stepped up the field.";
  return finish(next);
}
function rail(g) {
  if (g.status !== "play") return g;
  const next = clone(g);
  let best = null;
  let bestB = -1;
  for (const dir of DIRS) {
    const d = DIR_DELTA[dir];
    const x = next.player.x + d.x;
    const y = next.player.y + d.y;
    const z = next.player.z + d.z;
    if (!inBounds(x, y, z)) continue;
    const b = next.belief[idx(x, y, z)];
    if (b > bestB) {
      bestB = b;
      best = dir;
    }
  }
  if (best === null || bestB < OMEGA_C) {
    next.log = "Rail refused. Belief under \u03A9c.";
    return next;
  }
  next.mass -= 0.03;
  next.log = "Rail follows belief, not the kernel.";
  return finish(applyStep(next, best, braidOpen(next.t)));
}
function shear(g, angle, bin) {
  if (g.status !== "play") return g;
  if (angle < 0 || angle > 7 || bin < 0 || bin > 4) return g;
  const next = clone(g);
  const cells = getCity(next.seed);
  const truth = cells.map((cell) => cell.density);
  const mag = Math.abs(residualBins(next.belief, truth, next.player.z, ANGLES[angle])[bin]);
  next.focus = { angle, bin };
  next.t += 1;
  next.phase -= 0.01;
  if (mag < 0.05) {
    next.log = `${ANGLES[angle]}\xB0 ray ${bin + 1} is already quiet.`;
    return finish(next);
  }
  correctRay(next.belief, truth, next.player.z, ANGLES[angle], bin);
  next.lastAngle = angle;
  next.watches[angle] += 1;
  moveSwarm(next, cells);
  next.log = `Sheared ${ANGLES[angle]}\xB0 ${DOMAINS[angle]}, ray ${bin + 1}. The stripe is a hypothesis.`;
  return finish(next);
}
function glide(g, dir) {
  if (g.status !== "play") return g;
  const next = clone(g);
  if (!braidOpen(next.t)) {
    next.log = "Glide needs the braid closed.";
    return next;
  }
  next.mass -= 0.02;
  const from = `${next.player.x},${next.player.y},${next.player.z}`;
  applyStep(next, dir, true, true);
  if (next.phase <= 0 || next.mass <= 0) return finish(next);
  const mid = `${next.player.x},${next.player.y},${next.player.z}`;
  if (mid === from) return finish(next);
  const landed = cellAt(next.seed, next.player.x, next.player.y, next.player.z);
  if (!landed.kernel) {
    next.log = `Glide broke on leakage. ${next.log}`;
    return finish(next);
  }
  applyStep(next, dir, true, true);
  if (next.status === "play") next.log = `Glide held. ${next.log}`;
  return finish(next);
}
function handoff(g) {
  if (g.status !== "play") return g;
  const next = clone(g);
  const here = idx(next.player.x, next.player.y, next.player.z);
  let best = -1;
  let score = -1;
  next.swarm.forEach((agent2, i) => {
    if (agent2.lie >= 2) return;
    const id = idx(agent2.x, agent2.y, agent2.z);
    if (id === here) return;
    const weight = next.coh[id] + (agent2.z === next.player.z ? 0.2 : 0);
    if (weight > score) {
      score = weight;
      best = i;
    }
  });
  if (best < 0) {
    next.log = "The swarm is already on you. Paint, then scout.";
    return next;
  }
  const agent = next.swarm[best];
  const from = { ...next.player };
  next.player = { x: agent.x, y: agent.y, z: agent.z };
  agent.x = from.x;
  agent.y = from.y;
  agent.z = from.z;
  next.t += 1;
  next.mass -= 0.025;
  land(next, braidOpen(next.t));
  remember(next);
  const lie = next.log.startsWith("Leakage");
  next.log = lie ? `Called the swarm onto a lie. ${next.log}` : `Called the swarm. ${next.log}`;
  return finish(next);
}
function seal(g) {
  if (g.status !== "play") return g;
  const next = clone(g);
  const cells = getCity(next.seed);
  const truth = cells.map((cell) => cell.density);
  const blank = new Float32Array(CELLS);
  const open = residualEnergy(blank, truth, next.player.z);
  const now = residualEnergy(next.belief, truth, next.player.z);
  const watched = next.watches.reduce((sum, n) => sum + n, 0);
  const rank = floorRank(next.belief, truth, next.player.z);
  if (watched < 4 || now > 0.72 * open) {
    next.log = `Seal refused. Residual ${now.toFixed(2)}, rank ${rank}. Fold more rays.`;
    return next;
  }
  let ghost = -1;
  let best = 0.12;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = idx(x, y, next.player.z);
      if (next.seen[i]) continue;
      if (next.belief[i] > best) {
        best = next.belief[i];
        ghost = i;
      }
    }
  }
  if (ghost < 0) {
    next.log = "The floor has nothing unread and bright enough to seal.";
    return next;
  }
  next.ghost = ghost;
  next.mass -= 0.02;
  next.log = "Spectral seal. The ring is a reconstruction, not a footing.";
  return finish(next);
}
function relL2(g) {
  const cells = getCity(g.seed);
  let acc = 0;
  let norm = 0;
  for (let i = 0; i < CELLS; i++) {
    const d = g.belief[i] - cells[i].density;
    acc += d * d;
    norm += cells[i].density * cells[i].density;
  }
  return Math.sqrt(acc) / (Math.sqrt(norm) + 1e-9);
}
function cellAt(seed, x, y, z) {
  return getCity(seed)[idx(x, y, z)];
}
export {
  ANGLES,
  CASIMIR,
  CELLS,
  DIRS,
  DOMAINS,
  MU,
  N,
  OMEGA_C,
  SECTOR_DIM,
  artAngle,
  assertLocks,
  braid,
  braidOpen,
  breathe,
  buildCity,
  cellAt,
  createGame,
  floorError,
  floorRank,
  getCity,
  glide,
  handoff,
  idx,
  kernelFraction,
  p47,
  paint,
  projectFloor,
  rail,
  rayCells,
  readFloor,
  relL2,
  residualBins,
  residualEnergy,
  scout,
  seal,
  shear,
  step,
  watch
};
