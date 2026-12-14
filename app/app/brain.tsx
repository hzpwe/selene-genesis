'use client';
// Her head: the core in the center, neurons of particles around it. Each has its own shape and color.

import { useEffect, useRef } from 'react';
import { NEURONS, type NeuronId, type Fire } from './agents';

type Props = { on: Record<NeuronId, boolean>; onSelect?: (id: NeuronId | 'core') => void; selected?: string | null; coreName: string; palette?: number[][] };
const OPAL = [[255, 179, 225], [168, 245, 222], [199, 184, 255], [255, 210, 168]];
const hex2 = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const ANG: Record<NeuronId,number>={flow:-150,prior:-90,risk:-30,replay:30,memory:90,genes:150};

function shape(kind: string, i: number, n: number, h: number, h2: number, t: number): [number, number, number] {
  const u = i / n, T = Math.PI * 2;
  switch (kind) {
    case 'ring': { // crosshair: fast ring and cross
      if (h < .66) { const a = u * T * 1.5 + t * 1.6; const r = .92 + (h2 - .5) * .12; return [Math.cos(a) * r, Math.sin(a) * r, 1]; }
      const k = (h - .66) / .34, s = (h2 < .5 ? -1 : 1) * (.35 + k * .95), vert = (i & 1) === 0;
      return vert ? [0, s, .8] : [s, 0, .8];
    }
    case 'bars': { // rising candles
      const b = Math.floor(h * 5), x = -.8 + b * .4, top = .25 + .75 * (.5 + .5 * Math.sin(t * 2.6 + b * 1.3)) * (.6 + b * .1);
      const y = .9 - h2 * (top + .9) * .95; return [x + (u - .5) * .12, y, y < .9 - top ? .7 : 1];
    }
    case 'hex': { // shield of two hexagons
      const inner = h < .35, rot = (inner ? -1 : 1) * t * .35, r = inner ? .55 : 1, side = Math.floor(h2 * 6), f = (h2 * 6) % 1;
      const a0 = side * T / 6 + rot, a1 = a0 + T / 6; return [r * (Math.cos(a0) * (1 - f) + Math.cos(a1) * f), r * (Math.sin(a0) * (1 - f) + Math.sin(a1) * f), inner ? .7 : 1];
    }
    case 'wave': { const x = (h - .5) * 2.1, y = (h2 - .5) * .7 * Math.cos(x * 1.4) + Math.sin(x * 3 + t * 1.2) * .25; return [x, y, .9]; }
    case 'radar': {
      if (h < .35) { const a = t * 1.4, r = h2; return [Math.cos(a) * r, Math.sin(a) * r, 1.2]; }
      const ring = 1 + Math.floor(h2 * 3), a = u * T * 3; return [Math.cos(a) * ring * .33, Math.sin(a) * ring * .33, .6];
    }
    case 'helix': {
      const x = (h - .5) * 2.2, ph = x * 3.2 + t * 1.5;
      if (h2 < .8) { const s = h2 < .4 ? 1 : -1; return [x, Math.sin(ph) * .45 * s, .9 + .3 * Math.cos(ph) * s]; }
      const k = Math.round(x * 3) / 3, p2 = k * 3.2 + t * 1.5; return [k, Math.sin(p2) * .45 * ((h2 - .9) * 20), .5];
    }
  }
  return [0, 0, 1];
}

export default function Brain({ on, onSelect, selected, coreName, palette }: Props) {
  const palRef = useRef(palette || OPAL); palRef.current = palette || OPAL;
  const ref = useRef<HTMLCanvasElement>(null);
  const onRef = useRef(on); onRef.current = on;
  const selRef = useRef(selected); selRef.current = selected;
  const pickRef = useRef(onSelect); pickRef.current = onSelect;

  useEffect(() => {
    const cv = ref.current!, x = cv.getContext('2d')!;
    let raf = 0, W = 0, H = 0, dpr = 1, last = performance.now(), t = 0, amb = 0, hover: string | null = null;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const N = 300, CN = 900, DUST = 700;
    const nodes = NEURONS.map(nr => ({ nr, col: hex2(nr.color), act: 0, wake: 0, cx: 0, cy: 0, r: 0,
      P: Array.from({ length: N }, () => ({ x: 0, y: 0, h: Math.random(), h2: Math.random(), j: Math.random() * 6.28 })) }));
    const core = Array.from({ length: CN }, (_, i) => { const yy = Math.random() * 2 - 1, rr = Math.sqrt(1 - yy * yy), th = Math.random() * 6.283, k = i < CN * .8 ? .82 + Math.random() * .18 : 1 + Math.random() * .35; return { x: Math.cos(th) * rr * k, y: yy * k, z: Math.sin(th) * rr * k, c: i % 4, ph: Math.random() * 6.283, out: k > 1 }; });
    const dust = Array.from({ length: DUST }, () => { const a = Math.random() * 6.283, r = Math.pow(Math.random(), .35); return { a, r, s: .2 + Math.random() * .8 }; });
    let coreAct = 0, coreTone = [255, 255, 255];
    const sig: { f: any; to: any; k: number; col: number[]; dim: boolean }[] = [];
    const pos = (id: string) => id === 'core' ? { cx: W / 2, cy: H / 2, r: Math.min(W, H) * .1 } : nodes.find(n => n.nr.id === id)!;
    const TONE: any = { ok: [168, 245, 222], bad: [255, 120, 170], warn: [255, 210, 168] };

    function onFire(e: any) {
      const f: Fire = e.detail; const from = f.from === 'core' ? null : nodes.find(n => n.nr.id === f.from);
      const col = f.tone ? TONE[f.tone] : from ? from.col : [237, 234, 246];
      if (from) from.act = 1;
      if (f.from === 'core') coreAct = Math.max(coreAct, .6);
      sig.push({ f: f.from, to: f.to, k: 0, col, dim: false });
    }
    window.addEventListener('brain:fire', onFire);

    function size() { const b = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = b.width; H = b.height; cv.width = W * dpr; cv.height = H * dpr;
      const S = Math.min(W, H), R = S * .33;
      nodes.forEach(n => { const a = ANG[n.nr.id] * Math.PI / 180; n.cx = W / 2 + Math.cos(a) * R * Math.min(1.25, W / H); n.cy = H / 2 + Math.sin(a) * R; n.r = S * .075; }); }
    size(); const ro = new ResizeObserver(size); ro.observe(cv);

    function hit(ev: PointerEvent) { const b = cv.getBoundingClientRect(), mx = ev.clientX - b.left, my = ev.clientY - b.top;
      if (Math.hypot(mx - W / 2, my - H / 2) < Math.min(W, H) * .15) return 'core';
      const n = nodes.find(n => Math.hypot(mx - n.cx, my - n.cy) < n.r * 1.5); return n ? n.nr.id : null; }
    const move = (e: PointerEvent) => { hover = hit(e); cv.style.cursor = hover ? 'pointer' : 'default'; };
    const click = (e: PointerEvent) => { const h = hit(e); if (h) pickRef.current?.(h as any); };
    cv.addEventListener('pointermove', move); cv.addEventListener('pointerdown', click);

    function curve(a: any, b: any, k: number) {
      const mx = (a.cx + b.cx) / 2, my = (a.cy + b.cy) / 2, dx = b.cx - a.cx, dy = b.cy - a.cy, cx = mx - dy * .18, cy = my + dx * .18, q = 1 - k;
      return [q * q * a.cx + 2 * q * k * cx + k * k * b.cx, q * q * a.cy + 2 * q * k * cy + k * k * b.cy];
    }

    function frame(now: number) {
      const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt * (reduce ? .3 : 1);
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
      const S = Math.min(W, H), C = pos('core');
      // dust around the head
      x.globalCompositeOperation = 'lighter';
      for (const d of dust) { const a = d.a + t * .02 * d.s, rx = S * .48 * (W > H ? 1.25 : 1), ry = S * .47;
        x.fillStyle = `rgba(199,184,255,${(.05 + .07 * d.s * (1 - d.r)).toFixed(3)})`; x.fillRect(W / 2 + Math.cos(a) * rx * d.r, H / 2 + Math.sin(a) * ry * d.r, 1.2, 1.2); }
      // links
      for (const n of nodes) { const live = n.nr.live && onRef.current[n.nr.id]; n.wake += ((live ? 1 : 0) - n.wake) * Math.min(1, dt * 3);
        const steps = 28; for (let s = 1; s < steps; s++) { const [px, py] = curve(n, C, s / steps); x.fillStyle = `rgba(${n.col},${(.05 + .1 * n.wake + .25 * n.act).toFixed(3)})`; x.fillRect(px, py, 1.4, 1.4); } }
      // neurons
      for (const n of nodes) {
        n.act = Math.max(0, n.act - dt * 1.2); const sel = selRef.current === n.nr.id || hover === n.nr.id;
        const g = x.createRadialGradient(n.cx, n.cy, 0, n.cx, n.cy, n.r * 1.7), ga = .02 + .08 * n.wake + .25 * n.act + (sel ? .1 : 0);
        g.addColorStop(0, `rgba(${n.col},${ga.toFixed(3)})`); g.addColorStop(1, `rgba(${n.col},0)`); x.fillStyle = g; x.fillRect(n.cx - n.r * 1.7, n.cy - n.r * 1.7, n.r * 3.4, n.r * 3.4);
        const sc = n.r * (1 + .18 * n.act + (sel ? .06 : 0)), tt = t * (.25 + .75 * n.wake);
        for (let i = 0; i < N; i++) { const p = n.P[i]; let [tx, ty, b] = shape(n.nr.shape, i, N, p.h, p.h2, tt);
          const sl = 1 - n.wake; // a sleeping neuron shrinks into a dim cloud
          tx = tx * (1 - sl * .55) + Math.cos(p.j + t * .3) * .25 * sl; ty = ty * (1 - sl * .55) + Math.sin(p.j * 1.3 + t * .3) * .25 * sl;
          p.x += (tx - p.x) * Math.min(1, dt * 6); p.y += (ty - p.y) * Math.min(1, dt * 6);
          const al = (.3 + .45 * n.wake + .3 * n.act) * b; x.fillStyle = `rgba(${n.col},${Math.min(1, al).toFixed(3)})`;
          const s = 1.3 + n.act; x.fillRect(n.cx + p.x * sc - s / 2, n.cy + p.y * sc - s / 2, s, s); }
      }
      // core: an iridescent sphere
      coreAct = Math.max(0, coreAct - dt * .9); const cr = C.r * (1 + .12 * coreAct + .03 * Math.sin(t * 1.7)), ry = t * .4, rx = .35;
      const cg = x.createRadialGradient(C.cx, C.cy, 0, C.cx, C.cy, cr * 2); cg.addColorStop(0, `rgba(237,234,246,${(.08 + .15 * coreAct).toFixed(3)})`); cg.addColorStop(1, 'rgba(237,234,246,0)'); x.fillStyle = cg; x.fillRect(C.cx - cr * 2, C.cy - cr * 2, cr * 4, cr * 4);
      for (const p of core) { const X1 = p.x * Math.cos(ry) + p.z * Math.sin(ry), Z1 = -p.x * Math.sin(ry) + p.z * Math.cos(ry), Y1 = p.y * Math.cos(rx) - Z1 * Math.sin(rx), Z2 = p.y * Math.sin(rx) + Z1 * Math.cos(rx);
        const wob = 1 + .05 * Math.sin(p.y * 4 + p.ph + t * 1.6) + (p.out ? .06 * Math.sin(t * .8 + p.ph) : 0), d = (Z2 + 1.4) / 2.4, c = palRef.current[(p.c + Math.floor(t * .5 + p.y * 2 + 8)) % 4];
        x.fillStyle = `rgba(${c},${((p.out ? .25 : 1) * (.12 + .6 * d) + .3 * coreAct).toFixed(3)})`; const s = .7 + 1.1 * d; x.fillRect(C.cx + X1 * cr * wob - s / 2, C.cy + Y1 * cr * wob - s / 2, s, s); }
      // signals
      for (let i = sig.length - 1; i >= 0; i--) { const q = sig[i]; q.k += dt * (q.dim ? .7 : 1.25); const a = pos(q.f), b = pos(q.to);
        for (let tr = 0; tr < 10; tr++) { const k = q.k - tr * .025; if (k < 0 || k > 1) continue; const [px, py] = curve(a.cx !== undefined ? a : C, b, k);
          const al = (q.dim ? .35 : 1) * (1 - tr / 10); x.fillStyle = `rgba(${q.col},${al.toFixed(3)})`; const s = (q.dim ? 1.6 : 3) * (1 - tr / 14); x.fillRect(px - s / 2, py - s / 2, s, s); }
        if (q.k >= 1) { sig.splice(i, 1); if (!q.dim) { if (q.to === 'core') { coreAct = 1; coreTone = q.col; } else { const n = nodes.find(n => n.nr.id === q.to); if (n) n.act = 1; } } } }
      // quiet thoughts: rare faint signals between live neurons and the core
      if (!reduce && (amb -= dt) < 0) { amb = .5 + Math.random() * .9; const live = nodes.filter(n => n.wake > .5); if (live.length) { const n = live[Math.floor(Math.random() * live.length)]; const out = Math.random() < .5; sig.push({ f: out ? n.nr.id : 'core', to: out ? 'core' : n.nr.id, k: 0, col: n.col, dim: true }); } }
      // labels
      x.globalCompositeOperation = 'source-over'; x.textAlign = 'center'; x.font = `500 ${S < 420 ? 11 : 13}px Onest, sans-serif`;
      for (const n of nodes) { const sel = selRef.current === n.nr.id || hover === n.nr.id; x.fillStyle = n.wake > .5 ? (sel ? '#EDEAF6' : 'rgba(237,234,246,.78)') : 'rgba(140,143,168,.6)';
        x.fillText(n.nr.name, n.cx, n.cy + n.r * 1.55 + 6); if (!n.nr.live) { x.font = `400 ${S < 420 ? 10 : 11}px Onest, sans-serif`; x.fillStyle = 'rgba(140,143,168,.5)'; x.fillText('soon', n.cx, n.cy + n.r * 1.55 + 22); x.font = `500 ${S < 420 ? 11 : 13}px Onest, sans-serif`; } }
      x.font = `300 ${S < 420 ? 12 : 15}px Unbounded, sans-serif`; x.fillStyle = 'rgba(237,234,246,.9)'; x.fillText(coreName, C.cx, C.cy + C.r * 1.7 + 4);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('brain:fire', onFire); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerdown', click); };
  }, [coreName]);

  return <canvas ref={ref} className="brain" role="img" aria-label={`${coreName} and her neurons`} />;
}
