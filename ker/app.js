import {
  ANGLES,
  DOMAINS,
  N,
  OMEGA_C,
  braid,
  braidOpen,
  breathe,
  cellAt,
  createGame,
  getCity,
  glide,
  handoff,
  idx,
  kernelFraction,
  paint,
  projectFloor,
  rail,
  rayCells,
  readFloor,
  relL2,
  residualBins,
  scout,
  seal,
  shear,
  step,
  watch,
} from "./engine.js";

const KEYS = {
  ArrowUp: "y-",
  ArrowDown: "y+",
  ArrowLeft: "x-",
  ArrowRight: "x+",
  w: "y-",
  s: "y+",
  a: "x-",
  d: "x+",
  q: "z-",
  e: "z+",
};
const PAD = [
  ["y-", "N"],
  ["x-", "W"],
  ["x+", "E"],
  ["y+", "S"],
];

const root = document.querySelector("#app");
let g = createGame(47);
let armed = false;
let shutter = false;
let heardZ = g.player.z;
let audio = null;
let holding = false;
let holdDir = null;
let heldAt = 0;
let timer = null;

function esc(value) {
  return String(value).replace(/[&<>"]/g, (ch) => {
    if (ch === "&") return "&" + "amp;";
    if (ch === "<") return "&" + "lt;";
    if (ch === ">") return "&" + "gt;";
    return "&" + "quot;";
  });
}

function tone(freq, freq2) {
  const Context = window.AudioContext;
  audio = audio ?? new Context();
  void audio.resume();
  const gain = audio.createGain();
  gain.gain.value = 0.03;
  gain.connect(audio.destination);
  for (const frequency of [freq, freq2]) {
    const osc = audio.createOscillator();
    osc.frequency.value = frequency;
    osc.connect(gain);
    osc.start();
    osc.stop(audio.currentTime + 0.16);
  }
}

function act(action) {
  const before = g.status;
  switch (action.type) {
    case "watch":
      g = watch(g, action.angle);
      break;
    case "breathe":
      g = breathe(g);
      break;
    case "step":
      g = step(g, action.dir, action.braid);
      break;
    case "paint":
      g = paint(g, action.x, action.y, g.player.z);
      break;
    case "scout":
      g = scout(g);
      break;
    case "rail":
      g = rail(g);
      break;
    case "shear":
      g = shear(g, action.angle, action.bin);
      break;
    case "glide":
      g = glide(g, action.dir);
      break;
    case "handoff":
      g = handoff(g);
      break;
    case "seal":
      g = seal(g);
      break;
    case "reset":
      g = createGame(action.seed);
      heardZ = g.player.z;
      break;
    default:
      return;
  }
  if (g.player.z !== heardZ) {
    heardZ = g.player.z;
    tone(196, kernelFraction(getCity(g.seed), g.player.z) >= 0.4 ? 294 : 277);
  }
  if (g.status === "win" && before !== "win") {
    try {
      localStorage.setItem(
        "ker-receipt",
        JSON.stringify({ seed: g.seed, phase: g.phase, mass: g.mass, t: g.t, l2: relL2(g) }),
      );
    } catch {
      /* private mode */
    }
  }
  render();
}

function cellHtml(x, y) {
  const i = idx(x, y, g.player.z);
  const cell = cellAt(g.seed, x, y, g.player.z);
  const known = g.status !== "play" || g.seen[i] === 1;
  const belief = Math.max(0, Math.min(1, g.belief[i]));
  const here = g.player.x === x && g.player.y === y;
  const local = y * N + x;
  const stripe = g.focus ? rayCells(g.focus.angle, g.focus.bin).includes(local) : false;
  const ghost = g.ghost >= 0 && Math.floor(g.ghost / (N * N)) === g.player.z && g.ghost % (N * N) === local;
  const echo = g.trace.some((p) => p.x === x && p.y === y && p.z === g.player.z) && !here;
  const shut = shutter && !known && !here && !stripe && !ghost && (belief < 0.4 || belief > 0.95);
  const klass = [
    "ker-cell",
    here ? "here" : "",
    known && cell.kernel ? "known-k" : "",
    known && !cell.kernel ? "known-l" : "",
    stripe ? "ray" : "",
    ghost ? "ghost" : "",
    echo ? "echo" : "",
    shut ? "shut" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const scouts = g.swarm.filter((a) => a.x === x && a.y === y && a.z === g.player.z && a.lie < 2);
  const style = known ? "" : ` style="background:rgba(61,255,224,${belief * 0.85})"`;
  const label = known ? (cell.kernel ? "Kernel" : "Leakage") + ` J ${cell.j}` : `Unread belief ${belief.toFixed(2)}`;
  const mark = known ? `<b>${cell.kernel ? "K" : "μ"}</b>` : "";
  const dots = scouts
    .map((a, k) => `<i class="ker-scout${a.lie > 0 ? " lie" : ""}" style="left:${4 + k * 7}px;top:4px"></i>`)
    .join("");
  return `<button type="button" class="${klass}" data-paint="${x},${y}" aria-label="${esc(label)}"${style}>${mark}${dots}</button>`;
}

function render() {
  const truth = getCity(g.seed).map((c) => c.density);
  const open = braidOpen(g.t);
  const ended = g.status !== "play";
  const floor = readFloor(g);
  const rows = ANGLES.map((angle, i) => {
    const bins = projectFloor(truth, g.player.z, angle);
    const residual = residualBins(g.belief, truth, g.player.z, angle);
    return { angle, domain: DOMAINS[i], bins, residual, packed: g.packed[i], on: g.lastAngle === i };
  });
  const peak = Math.max(0.001, ...rows.flatMap((row) => [...row.bins, ...row.residual.map((v) => Math.abs(v))]));
  const sino = rows
    .map((row, i) => {
      const bars = [...row.bins]
        .map((value, b) => {
          const rust = Math.abs(row.residual[b]);
          return `<button type="button" data-shear="${i},${b}" aria-label="Shear ${row.angle} degrees ray ${b + 1}"><i style="height:${Math.max(2, (value / peak) * 28)}px"><em style="height:${Math.max(2, (rust / peak) * 28)}px"></em></i></button>`;
        })
        .join("");
      return `<div class="ker-row${row.on ? " on" : ""}${row.packed ? " packed" : ""}"><button type="button" data-watch="${i}">${row.angle}°<small>${esc(row.domain)}</small></button><span class="ker-bins">${bars}</span></div>`;
    })
    .join("");
  const grid = Array.from({ length: N * N }, (_, n) => cellHtml(n % N, Math.floor(n / N))).join("");
  const plate = ended
    ? `<section class="ker-plate"><h2>${g.status === "win" ? "Certificate" : "Phase lost"}</h2><p class="ker-log">${esc(g.cause)}</p><dl><div><dt>Ωc</dt><dd>${OMEGA_C.toFixed(3)}</dd></div><div><dt>ker K</dt><dd>47 / 125</dd></div><div><dt>rel L²</dt><dd>${relL2(g).toFixed(3)}</dd></div><div><dt>seed</dt><dd>${g.seed}</dd></div><div><dt>phase</dt><dd>${g.phase.toFixed(3)}</dd></div><div><dt>mass</dt><dd>${g.mass.toFixed(3)}</dd></div></dl><button type="button" class="ker-again" data-reset="${g.seed}">Replay ${g.seed}</button></section>`
    : "";
  root.innerHTML = `<main class="ker">
    <header class="ker-top">
      <div>
        <h1>KER</h1>
        <p class="ker-kicker">125 cells · ker 47 · Ωc ${OMEGA_C.toFixed(3)}</p>
        <p class="ker-meta">stood ${floor.stood}/47 · rank ${floor.rank} · resid ${floor.energy.toFixed(2)}</p>
      </div>
      <div class="ker-readout">
        <div><span>Phase</span><strong>${g.phase.toFixed(2)}</strong></div>
        <div><span>Mass</span><strong>${g.mass.toFixed(2)}</strong></div>
        <div><span>Packed</span><strong>${g.packed.filter(Boolean).length}/${ANGLES.length}</strong></div>
      </div>
    </header>
    <div class="ker-braid${open ? " open" : ""}" aria-hidden="true"><i style="left:${((braid(g.t) + 1) / 2) * 100}%"></i><em>${open ? "Braid closed" : "Braid open"}</em></div>
    <div class="ker-stage">
      <section>
        <div class="ker-floors"><span>Floor ${g.player.z + 1} / ${N}</span><div><button type="button" data-step="z-">Down</button><button type="button" data-step="z+">Up</button></div></div>
        <div class="ker-grid" role="grid" aria-label="Current floor">${grid}</div>
        <p class="ker-log">${esc(g.log)}</p>
      </section>
      <section>
        <div class="ker-sino">${sino}</div>
        <div class="ker-tools">
          <button type="button" data-act="rail">Rail</button>
          <button type="button" data-act="scout">Scout</button>
          <button type="button" data-act="glide" class="${armed ? "on" : ""}" aria-pressed="${armed}">Glide</button>
          <button type="button" data-act="call">Call</button>
          <button type="button" data-act="seal">Seal</button>
          <button type="button" data-act="shutter" class="${shutter ? "on" : ""}" aria-pressed="${shutter}">Shutter</button>
        </div>
        <div class="ker-pad">
          <div class="ker-cross">${PAD.map(([dir, label]) => `<button type="button" data-hold="${dir}">${label}</button>`).join("")}</div>
          <div class="ker-z"><button type="button" data-rise="z+">Rise</button><button type="button" data-rise="z-">Fall</button></div>
        </div>
        <p class="ker-log">Bone is the true ray. Rust is where you are wrong — tap it to shear. Hold a step and release when the braid flares. Glide commits two cells. Call swaps you with a scout. Seal rings a reconstruction once the residual collapses. Only a cell you have stood on is true.</p>
      </section>
    </div>
    ${plate}
    <label class="ker-seed">Seed <input id="seed" type="number" min="1" max="9999" value="${g.seed}"></label>
    <p class="mirror">Static mirror of the KER instrument. Same locks: K = (C−6I)(C−30I), dim ker = 47, Ωc = 47/125. Runs in the browser. Nothing is sent anywhere.</p>
  </main>`;
}

function startHold(dir) {
  if (g.status !== "play") return;
  holding = true;
  holdDir = dir;
  heldAt = performance.now();
  if (timer !== null) window.clearInterval(timer);
  timer = window.setInterval(() => act({ type: "breathe" }), 200);
}

function endHold() {
  if (!holding) return;
  holding = false;
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  const dir = holdDir;
  holdDir = null;
  if (armed && !braidOpen(g.t)) return;
  if (armed) {
    armed = false;
    act({ type: "glide", dir });
    return;
  }
  act({ type: "step", dir, braid: performance.now() - heldAt > 260 });
}

root.addEventListener("pointerdown", (event) => {
  const pad = event.target.closest("[data-hold]");
  if (!pad) return;
  event.preventDefault();
  startHold(pad.dataset.hold);
});
window.addEventListener("pointerup", endHold);
window.addEventListener("pointercancel", endHold);

root.addEventListener("click", (event) => {
  const watchBtn = event.target.closest("[data-watch]");
  if (watchBtn) {
    act({ type: "watch", angle: Number(watchBtn.dataset.watch) });
    return;
  }
  const shearBtn = event.target.closest("[data-shear]");
  if (shearBtn) {
    const [angle, bin] = shearBtn.dataset.shear.split(",").map(Number);
    act({ type: "shear", angle, bin });
    return;
  }
  const paintBtn = event.target.closest("[data-paint]");
  if (paintBtn) {
    const [x, y] = paintBtn.dataset.paint.split(",").map(Number);
    act({ type: "paint", x, y });
    return;
  }
  const stepBtn = event.target.closest("[data-step]");
  if (stepBtn) {
    act({ type: "step", dir: stepBtn.dataset.step, braid: false });
    return;
  }
  const riseBtn = event.target.closest("[data-rise]");
  if (riseBtn) {
    act({ type: "step", dir: riseBtn.dataset.rise, braid: braidOpen(g.t) });
    return;
  }
  const again = event.target.closest("[data-reset]");
  if (again) {
    act({ type: "reset", seed: Number(again.dataset.reset) });
    return;
  }
  const tool = event.target.closest("[data-act]");
  if (!tool) return;
  if (tool.dataset.act === "glide") {
    armed = !armed;
    render();
    return;
  }
  if (tool.dataset.act === "shutter") {
    shutter = !shutter;
    render();
    return;
  }
  if (tool.dataset.act === "call") act({ type: "handoff" });
  else act({ type: tool.dataset.act });
});

root.addEventListener("focusout", (event) => {
  if (event.target.id !== "seed") return;
  const seed = Math.max(1, Math.min(9999, Number(event.target.value) || 47));
  if (seed !== g.seed) act({ type: "reset", seed });
});

window.addEventListener("keydown", (event) => {
  if (event.repeat || event.target.closest("input")) return;
  if (g.status !== "play" && event.key !== "Enter") return;
  if (event.key >= "1" && event.key <= "8") {
    act({ type: "watch", angle: Number(event.key) - 1 });
    return;
  }
  if (event.key === "r") act({ type: "rail" });
  if (event.key === "f") act({ type: "scout" });
  if (event.key === "h") act({ type: "handoff" });
  if (event.key === "v") act({ type: "seal" });
  if (event.key === "x" && g.lastAngle >= 0) act({ type: "shear", angle: g.lastAngle, bin: 2 });
  if (event.key === "g") {
    armed = !armed;
    render();
  }
  if (event.key === "c") {
    shutter = !shutter;
    render();
  }
  const dir = KEYS[event.key];
  if (dir) act({ type: "step", dir, braid: event.shiftKey || braidOpen(g.t) });
});

render();
