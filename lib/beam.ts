// Handoff Beam (21st.dev) adapted for SELENE: a light along the bottom edge of the chat input that
// listens, thinks and speaks. Canvas 2D, no React; a tiny React wrapper lives in components/ui/handoff-beam.tsx.
export type SpringConfig = { stiffness: number; damping: number; mass: number };
export type SpringState = { x: number; v: number };
export function stepSpring(s: SpringState, target: number, c: SpringConfig, dt: number) {
  const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
  for (let i = 0; i < n; i++) { const a = (-c.stiffness * (s.x - target) - c.damping * s.v) / c.mass; s.v += a * h; s.x += s.v * h; }
}
export function valueNoise1D(seed: number) {
  const r = (i: number) => { const x = Math.sin((i + seed * 101.3) * 127.1) * 43758.5453; return x - Math.floor(x); };
  return (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return r(i) * (1 - u) + r(i + 1) * u; };
}
export type BeamPhase = "idle" | "listening" | "thinking" | "speaking";
export type BeamLevel = number | (() => number | [number, number, number]);


const PHASE_INDEX: Record<BeamPhase, number> = {
  idle: 0,
  listening: 1,
  thinking: 2,
  speaking: 3,
};

// Every phase is a weight. All four glide on the same critically damped spring, so they always
// sum to 1 and any mix of two phases is a valid pose: changes morph, never swap.
const MORPH: SpringConfig = { stiffness: 64, damping: 16, mass: 1 };

// Per phase (idle, listening, thinking, speaking): span as a fraction of the host width,
// resting brightness, and the extra brightness the voice level adds.
const SPAN = [0.16, 0.6, 0.3, 0.5];
const BRIGHT = [0.42, 0.55, 0.85, 0.62];
const BRIGHT_GAIN = [0, 0.45, 0, 0.35];

const POINTS = 96; // curve samples across the span
const RAMP = 96; // colour ramp texels across the span
const SHIMMER_S = 1.5; // seconds for one pass of the thinking shimmer
const SHIMMER_W = 0.22; // shimmer half-width, in span units
const IDLE_BREATH_HZ = 0.2;
const LISTEN_FLOOR = 0.07; // a faint drift while listening to silence, so it never reads as off
const RESUME_IDLE_S = 4;
const DPR_CAP = 2;
const STATIC_CLOCK = 0.8; // frozen time for reduced motion, picked for a balanced pose
const STATIC_RAW: [number, number, number] = [0.6, 0.45, 0.3];

// Attract schedule: listening 3s, thinking 2s, speaking 3s, idle 1.5s.
const ATTRACT_SEGMENTS: Array<{ phase: BeamPhase; until: number }> = [
  { phase: "listening", until: 3 },
  { phase: "thinking", until: 5 },
  { phase: "speaking", until: 8 },
  { phase: "idle", until: 9.5 },
];
const ATTRACT_PERIOD = 9.5;


function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep01(u: number): number {
  const c = clamp01(u);
  return c * c * (3 - 2 * c);
}

// Raised cosine in cycles: 0 to 1, crest at whole numbers.
function bump(p: number): number {
  return 0.5 + 0.5 * Math.cos(2 * Math.PI * p);
}

function hexToRgb(hex: string, out: Float32Array, at: number) {
  let h = hex.trim().replace("#", "");
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  const ok = Number.isFinite(n);
  out[at] = ok ? (n >> 16) & 255 : 236;
  out[at + 1] = ok ? (n >> 8) & 255 : 92;
  out[at + 2] = ok ? n & 255 : 19;
}


interface PaletteSpec {
  key: string;
  core: string[]; // per phase: idle, listening, thinking, speaking
  edge: string[];
  glow: number; // glow and haze strength
  gain: number; // line opacity gain: light surfaces need a firmer line
}

function resolvePalette(
  palette: "ember" | "mono" | string[] | undefined,
  tone: "dark" | "light",
): PaletteSpec {
  const dark = tone === "dark";
  const tokens = { accent: "#C7B8FF", text: dark ? "#EDEAF6" : "#141414" };
  if (Array.isArray(palette) && palette.length > 0) {
    const c = (i: number) =>
      palette[Math.min(i, palette.length - 1)] ?? tokens.accent;
    return {
      key: `custom:${tone}:${palette.join(",")}`,
      core: [c(0), c(0), c(2), c(0)],
      edge: [c(0), c(3), c(1), c(4)],
      glow: dark ? 1 : 0.6,
      gain: dark ? 1 : 1.7,
    };
  }
  if (palette === "mono") {
    const t = tokens.text;
    return {
      key: `mono:${tone}`,
      core: [t, t, t, t],
      edge: [t, t, t, t],
      glow: dark ? 0.8 : 0.45,
      gain: dark ? 1 : 1.2,
    };
  }
  if (dark) {
    return {
      key: "ember:dark",
      core: ["#ec5c13", "#ff7a2e", "#ffd1a1", "#ff8a3d"],
      edge: ["#ec5c13", "#ff5ea8", "#ff8a3d", "#ffb36b"],
      glow: 1,
      gain: 1,
    };
  }
  return {
    // Saturated, deeper ember: on a cream surface a pale glow washes out (light saturation stays above 0.35).
    key: "ember:light",
    core: ["#dc4a0c", "#e0601c", "#ec7d2e", "#d4541a"],
    edge: ["#dc4a0c", "#d63c86", "#d4541a", "#e8862f"],
    glow: 0.6,
    gain: 1.7,
  };
}

interface Engine {
  w: [SpringState, SpringState, SpringState, SpringState];
  env: Float32Array; // attack/release envelope per band
  lvl: Float32Array; // envelope smoothed once more, what the shape reads
  raw: [number, number, number];
  clock: number; // own clock, so a loop restart never jumps the motion
  now: number;
  inputAt: number;
  attractT: number;
  shimmerT: number;
  lastPhase: BeamPhase | null;
  ys: Float32Array; // curve height above the baseline, px
  win: Float32Array; // taper per sample
  colors: Float32Array; // core rgb x4 then edge rgb x4
  colorKey: string;
  voiceListen: () => [number, number, number];
  voiceSpeak: () => [number, number, number];
  analyserNode: AnalyserNode | null;
  buf: Uint8Array<ArrayBuffer> | null;
  bins: Int32Array;
  ramp: HTMLCanvasElement | null;
  rampData: ImageData | null;
}


interface Latest { phase: BeamPhase; level: BeamLevel | undefined; analyser: AnalyserNode | null; attract: boolean; reduce: boolean; palette: PaletteSpec; intensity: number; center: number; heldLevel: number; attack: number; release: number; threshold: number; sensitivity: number; cssW: number; cssH: number }
function createEngine(phase: BeamPhase): Engine {
  const k = PHASE_INDEX[phase];
  const spring = (i: number): SpringState => ({ x: i === k ? 1 : 0, v: 0 });
  const win = new Float32Array(POINTS + 1);
  for (let i = 0; i <= POINTS; i++) {
    const u = (i / POINTS) * 2 - 1;
    const q = 1 - u * u;
    win[i] = q * q;
  }
  return {
    w: [spring(0), spring(1), spring(2), spring(3)],
    env: new Float32Array(3),
    lvl: new Float32Array(3),
    raw: [0, 0, 0],
    clock: 0,
    now: 0,
    inputAt: Number.NEGATIVE_INFINITY,
    attractT: 0,
    shimmerT: 0,
    lastPhase: null,
    ys: new Float32Array(POINTS + 1),
    win,
    colors: new Float32Array(24),
    colorKey: "",
    voiceListen: createSimulatedVoice(11),
    voiceSpeak: createSimulatedVoice(29),
    analyserNode: null,
    buf: null,
    bins: new Int32Array(6),
    ramp: null,
    rampData: null,
  };
}

// Fills engine.raw from a level source. Array getters are read without copying.
function readLevel(e: Engine, level: BeamLevel | undefined) {
  const s =
    level === undefined ? 0 : typeof level === "function" ? level() : level;
  if (Array.isArray(s)) {
    e.raw[0] = s[0] ?? 0;
    e.raw[1] = s[1] ?? 0;
    e.raw[2] = s[2] ?? 0;
  } else {
    e.raw[0] = s;
    e.raw[1] = s * 0.8;
    e.raw[2] = s * 0.6;
  }
}

function readAnalyser(e: Engine, node: AnalyserNode) {
  if (e.analyserNode !== node) {
    e.analyserNode = node;
    e.buf = new Uint8Array(node.frequencyBinCount);
    const binHz = node.context.sampleRate / node.fftSize;
    const maxBin = node.frequencyBinCount - 1;
    const range = (lo: number, hi: number) => {
      const a = Math.min(maxBin, Math.max(1, Math.ceil(lo / binHz)));
      const b = Math.min(maxBin + 1, Math.max(a + 1, Math.floor(hi / binHz)));
      return [a, b];
    };
    const [l0, l1] = range(80, 300);
    const [m0, m1] = range(300, 2000);
    const [h0, h1] = range(2000, 6000);
    e.bins.set([l0, l1, m0, m1, h0, h1]);
  }
  const buf = e.buf;
  if (!buf) return;
  node.getByteFrequencyData(buf);
  for (let b = 0; b < 3; b++) {
    const lo = e.bins[b * 2];
    const hi = e.bins[b * 2 + 1];
    let sum = 0;
    for (let k = lo; k < hi; k++) sum += buf[k];
    e.raw[b] = hi > lo ? sum / (hi - lo) / 255 : 0;
  }
}

// Parses the palette once per palette change, and makes the ramp canvas once.
function ensureColors(e: Engine, spec: PaletteSpec) {
  if (e.colorKey === spec.key) return;
  for (let k = 0; k < 4; k++) {
    hexToRgb(spec.core[k], e.colors, k * 3);
    hexToRgb(spec.edge[k], e.colors, 12 + k * 3);
  }
  e.colorKey = spec.key;
  if (!e.ramp) {
    e.ramp = document.createElement("canvas");
    e.ramp.width = RAMP;
    e.ramp.height = 1;
    const rctx = e.ramp.getContext("2d");
    e.rampData = rctx ? rctx.createImageData(RAMP, 1) : null;
  }
}

// Half-thickness factor: a plain taper (shimmerAt NaN), or a gaussian lens around the shimmer.
function thickness(e: Engine, i: number, shimmerAt: number): number {
  if (Number.isNaN(shimmerAt)) return 0.25 + 0.75 * Math.sqrt(e.win[i]);
  const u = (i / POINTS) * 2 - 1;
  const d = (u - shimmerAt) / SHIMMER_W;
  return Math.exp(-d * d) * e.win[i];
}

// Traces a ribbon around the curve: top edge left to right, bottom edge back. The thickness
// follows the taper, so the ends close to a point and need no caps.
function ribbon(
  ctx: CanvasRenderingContext2D,
  e: Engine,
  x0: number,
  dx: number,
  base: number,
  half: number,
  shimmerAt: number,
) {
  ctx.beginPath();
  for (let i = 0; i <= POINTS; i++) {
    const y = base - e.ys[i] - half * thickness(e, i, shimmerAt);
    if (i === 0) ctx.moveTo(x0, y);
    else ctx.lineTo(x0 + i * dx, y);
  }
  for (let i = POINTS; i >= 0; i--) {
    ctx.lineTo(x0 + i * dx, base - e.ys[i] + half * thickness(e, i, shimmerAt));
  }
  ctx.closePath();
  ctx.fill();
}

export function createSimulatedVoice(
  seed: number,
): () => [number, number, number] {
  const phrase = valueNoise1D(seed);
  const pitch = valueNoise1D(seed + 53);
  const out: [number, number, number] = [0, 0, 0];
  let t0 = -1;
  return () => {
    const now = typeof performance !== "undefined" ? performance.now() : 0;
    if (t0 < 0) t0 = now;
    const x = (now - t0) / 1000;
    const carrier =
      0.5 + 0.5 * Math.sin(2 * Math.PI * 3.1 * x + 1.7 * pitch(x * 0.6));
    const speaking = clamp01(phrase(x * 0.7) * 2);
    const env = clamp01(carrier * carrier * speaking);
    out[0] = clamp01(env * (0.9 + 0.1 * pitch(x * 1.9)));
    out[1] = clamp01(env * (0.7 + 0.2 * pitch(x * 2.6)));
    out[2] = clamp01(env * (0.45 + 0.2 * pitch(x * 3.4)));
    return out;
  };
}


export type BeamOptions = { phase?: BeamPhase; level?: BeamLevel; palette?: "ember" | "mono" | string[]; reach?: number; intensity?: number; tone?: "dark" | "light"; heldLevel?: number; attract?: boolean };
export class Beam {
  private e: Engine; private L: Latest; private canvas: HTMLCanvasElement; private raf = 0; private last = 0; private ro: ResizeObserver | null = null; private reach: number;
  constructor(private host: HTMLElement, o: BeamOptions = {}) {
    const phase = o.phase || 'idle'; this.reach = o.reach ?? 22;
    this.e = createEngine(phase);
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.L = { phase, level: o.level, analyser: null, attract: !!o.attract, reduce, palette: resolvePalette(o.palette || 'ember', o.tone || 'dark'), intensity: o.intensity ?? 1, center: .5, heldLevel: o.heldLevel ?? .45, attack: 70, release: 260, threshold: .06, sensitivity: 1.4, cssW: 0, cssH: this.reach };
    const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true');
    c.style.cssText = `position:absolute;left:0;right:0;bottom:0;width:100%;height:${this.reach}px;pointer-events:none;display:block;z-index:2`;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.appendChild(c); this.canvas = c;
    const size = () => { this.L.cssW = host.clientWidth; this.L.cssH = Math.min(this.reach, host.clientHeight || this.reach); c.style.height = this.L.cssH + 'px'; };
    size(); if (typeof ResizeObserver !== 'undefined') { this.ro = new ResizeObserver(size); this.ro.observe(host); }
    const tick = (now: number) => { this.raf = requestAnimationFrame(tick); if (document.hidden) { this.last = now; return; } const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : 0; this.last = now; this.frame(dt); };
    this.raf = requestAnimationFrame(tick);
  }
  setPhase(p: BeamPhase) { this.L.phase = p; }
  setLevel(l: BeamLevel | undefined) { this.L.level = l; }
  setAnalyser(a: AnalyserNode | null) { this.L.analyser = a; }
  destroy() { cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.canvas.remove(); }
  private frame(dtIn: number) {
    const L = this.L;
    const canvas = this.canvas;
    const e = this.e;
    const dt = L.reduce ? 0 : dtIn;
    e.clock += dt;
    e.now += dtIn;
    const t = L.reduce ? STATIC_CLOCK : e.clock;

    const cssW = L.cssW;
    const cssH = L.cssH;
    if (cssW <= 0 || cssH <= 0) return;

    // Attract drives the phase and level, unless the user is interacting.
    const inputActive = e.now >= e.inputAt && e.now - e.inputAt < RESUME_IDLE_S;
    let phaseNow: BeamPhase = L.phase;
    let levelSource: BeamLevel | undefined = L.level;
    let analyserNode: AnalyserNode | null = L.analyser;
    if (L.attract && !inputActive) {
      if (L.reduce) {
        phaseNow = "listening";
      } else {
        e.attractT = (e.attractT + dt) % ATTRACT_PERIOD;
        let seg = ATTRACT_SEGMENTS[0];
        for (let k = 0; k < ATTRACT_SEGMENTS.length; k++) {
          if (e.attractT < ATTRACT_SEGMENTS[k].until) {
            seg = ATTRACT_SEGMENTS[k];
            break;
          }
        }
        phaseNow = seg.phase;
        levelSource = seg.phase === "speaking" ? e.voiceSpeak : e.voiceListen;
      }
      analyserNode = null;
    }
    // Each thought starts at the left: the shimmer restarts off-span when thinking begins.
    if (phaseNow === "thinking" && e.lastPhase !== "thinking") e.shimmerT = 0;
    e.lastPhase = phaseNow;

    // Phase weights.
    const target = PHASE_INDEX[phaseNow];
    for (let k = 0; k < 4; k++) {
      const s = e.w[k];
      if (L.reduce) {
        s.x = k === target ? 1 : 0;
        s.v = 0;
      } else {
        stepSpring(s, k === target ? 1 : 0, MORPH, dt);
      }
    }
    const wI = clamp01(e.w[0].x);
    const wL = clamp01(e.w[1].x);
    const wT = clamp01(e.w[2].x);
    const wS = clamp01(e.w[3].x);

    // Levels: raw input, an attack/release envelope, then one more smoothing pass so the
    // line glides rather than jitters. Speaking smooths more, which is what makes it calm.
    if (L.reduce && !analyserNode) {
      e.raw[0] = STATIC_RAW[0];
      e.raw[1] = STATIC_RAW[1];
      e.raw[2] = STATIC_RAW[2];
    } else if (analyserNode) {
      readAnalyser(e, analyserNode);
    } else {
      readLevel(e, levelSource);
    }
    const smoothTau = 0.07 + 0.2 * wS;
    for (let b = 0; b < 3; b++) {
      const r = e.raw[b] < L.threshold ? 0 : clamp01(e.raw[b] * L.sensitivity);
      if (L.reduce) {
        e.env[b] = r;
        e.lvl[b] = r;
      } else {
        const tau = Math.max(1, r > e.env[b] ? L.attack : L.release) / 1000;
        e.env[b] += (r - e.env[b]) * (1 - Math.exp(-dtIn / tau));
        e.lvl[b] += (e.env[b] - e.lvl[b]) * (1 - Math.exp(-dtIn / smoothTau));
      }
    }
    const low = e.lvl[0];
    const mid = e.lvl[1];
    const high = e.lvl[2];
    const energy = clamp01(low * 0.5 + mid * 0.3 + high * 0.2);

    if (!L.reduce) e.shimmerT += dt * (0.35 + 0.65 * wT);
    // The shimmer enters off-span on the left and leaves off-span on the right, so the wrap is unseen.
    const shimmerAt = L.reduce
      ? 0
      : -1.4 + 2.8 * ((e.shimmerT / SHIMMER_S) % 1);
    const breath = L.reduce ? 0 : Math.sin(2 * Math.PI * IDLE_BREATH_HZ * t);

    // The mixed pose.
    const span = wI * SPAN[0] + wL * SPAN[1] + wT * SPAN[2] + wS * SPAN[3];
    const bright =
      wI * (BRIGHT[0] + 0.1 * breath) +
      wL * (BRIGHT[1] + BRIGHT_GAIN[1] * energy) +
      wT * BRIGHT[2] +
      wS * (BRIGHT[3] + BRIGHT_GAIN[3] * energy);
    const amp = cssH * 0.7;
    const speakAmp = 0.28 + 0.72 * energy;
    const held = clamp01(L.heldLevel);

    // Curve heights. Listening crests travel inwards, speaking crests travel outwards.
    for (let i = 0; i <= POINTS; i++) {
      const u = (i / POINTS) * 2 - 1;
      // A softened |u|, so the centre is a smooth crest, never a kink.
      const d = Math.sqrt(u * u + 0.004);
      const listen =
        LISTEN_FLOOR * bump(1.1 * d + 0.55 * t) +
        low * 0.75 * bump(1.1 * d + 0.55 * t) +
        mid * 0.4 * bump(2.3 * d + 0.95 * t + 0.18 * u) +
        high * 0.24 * bump(3.8 * d + 1.5 * t - 0.3 * u);
      const speak =
        speakAmp *
        (0.22 +
          0.5 * bump(1.25 * d - 0.62 * t) +
          0.12 * bump(2.6 * d - 1.24 * t));
      const sd = (u - shimmerAt) / (SHIMMER_W * 1.6);
      const think = held * (0.12 + 0.4 * Math.exp(-sd * sd));
      e.ys[i] = amp * e.win[i] * (wL * listen + wS * speak + wT * think);
    }

    // Colour ramp across the span: core in the middle, edge colour at the ends, the alpha taper,
    // and a lift where the shimmer is. Written into a preallocated ImageData.
    ensureColors(e, L.palette);
    const ramp = e.ramp;
    const data = e.rampData;
    if (!ramp || !data) return;
    const C = e.colors;
    let cr = 0,
      cg = 0,
      cb = 0,
      er = 0,
      eg = 0,
      eb = 0;
    for (let k = 0; k < 4; k++) {
      const wk = clamp01(e.w[k].x);
      cr += wk * C[k * 3];
      cg += wk * C[k * 3 + 1];
      cb += wk * C[k * 3 + 2];
      er += wk * C[12 + k * 3];
      eg += wk * C[12 + k * 3 + 1];
      eb += wk * C[12 + k * 3 + 2];
    }
    const px = data.data;
    for (let j = 0; j < RAMP; j++) {
      const u = ((j + 0.5) / RAMP) * 2 - 1;
      const d = u < 0 ? -u : u;
      const m = smoothstep01((d - 0.15) / 0.75);
      const sd = (u - shimmerAt) / SHIMMER_W;
      const lift = wT * Math.exp(-sd * sd);
      const q = 1 - d * d;
      const a = clamp01(
        bright *
          L.palette.gain *
          L.intensity *
          q *
          Math.sqrt(q) *
          (1 + 0.55 * lift),
      );
      const o = j * 4;
      px[o] = cr + (er - cr) * m;
      px[o + 1] = cg + (eg - cg) * m;
      px[o + 2] = cb + (eb - cb) * m;
      px[o + 3] = a * 255;
    }
    const rctx = ramp.getContext("2d");
    if (!rctx) return;
    rctx.putImageData(data, 0, 0);

    const dpr = Math.min(
      typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
      DPR_CAP,
    );
    const bw = Math.max(1, Math.round(cssW * dpr));
    const bh = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(bw / cssW, 0, 0, bh / cssH, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, cssW, cssH);

    const spanPx = Math.max(8, span * cssW);
    const x0 = Math.min(
      cssW - spanPx,
      Math.max(0, L.center * cssW - spanPx / 2),
    );
    const dx = spanPx / POINTS;
    const base = cssH - 1; // the line sits on the host's bottom border
    const glow = L.palette.glow;

    // Mask in white: a faint haze under the curve, two soft glow ribbons and a hairline core.
    ctx.fillStyle = "#fff";
    for (let layer = 1; layer <= 3; layer++) {
      const f = layer / 3;
      ctx.globalAlpha = 0.045 * glow;
      ctx.beginPath();
      ctx.moveTo(x0, base);
      for (let i = 0; i <= POINTS; i++)
        ctx.lineTo(x0 + i * dx, base - e.ys[i] * f);
      ctx.lineTo(x0 + spanPx, base);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 0.07 * glow;
    ribbon(ctx, e, x0, dx, base, 5.5, Number.NaN);
    ctx.globalAlpha = 0.26 * glow;
    ribbon(ctx, e, x0, dx, base, 2.2, Number.NaN);
    ctx.globalAlpha = 1;
    ribbon(ctx, e, x0, dx, base, 0.85, Number.NaN);
    if (wT > 0.01) {
      ctx.globalAlpha = 0.5 * wT;
      ribbon(ctx, e, x0, dx, base, 1.6, shimmerAt);
    }

    // Tint: keep the mask's alpha, take colour and taper from the ramp.
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-in";
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(ramp, x0, 0, spanPx, cssH);
    ctx.globalCompositeOperation = "source-over";
  }
}
