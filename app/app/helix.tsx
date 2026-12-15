'use client';
import { useEffect, useRef } from 'react';
import { names, toUnit } from '@/relay/evolution/darwin.mjs';
import type { Gene, GeneSet } from './genes';
// The champion's genome. One rung is one gene, its weight is the gene's value, lit rungs changed after the last mistake.
export default function Helix({ genes, changed, focus, onFocus }: { genes: GeneSet | null; changed: Gene[]; focus: Gene | null; onFocus: (g: Gene | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), props = useRef({ genes, changed, focus });
  props.current = { genes, changed, focus };
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, seen = true, w = 0, h = 0, accent = '#ff8a2b', shown: number[] = names.map(() => 0.5), phase = 0.4, last = 0;
    const size = () => {
      const px = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * px; cv.height = h * px; ctx.setTransform(px, 0, 0, px, 0, 0);
      accent = getComputedStyle(cv).color; draw();
    };
    const turn = (x: number) => phase + (x / w) * Math.PI * 4.2;
    function draw() {
      const { genes, changed, focus } = props.current, mid = h / 2, A = h * 0.36;
      ctx.clearRect(0, 0, w, h); ctx.globalCompositeOperation = 'lighter';
      names.forEach((k, i) => { const to = genes ? toUnit(k, genes[k as Gene]) : 0.5; shown[i] += (to - shown[i]) * (still.matches ? 1 : 0.06); });
      // Rungs
      names.forEach((k, i) => {
        const x = (w * (i + 0.5)) / names.length, a = turn(x), y = Math.sin(a) * A, z = Math.cos(a), hot = changed.includes(k as Gene), on = focus === k;
        const weight = 0.12 + shown[i] * 0.88, lines = 3 + Math.round(weight * 12);
        ctx.strokeStyle = hot || on ? accent : '#efe6da';
        for (let n = 0; n < lines; n++) {
          const off = (n - (lines - 1) / 2) * 1.5;
          ctx.globalAlpha = (genes ? 1 : 0.35) * (hot || on ? 0.75 : 0.32) * (0.72 + 0.28 * Math.abs(z));
          ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x + off, mid - y);
          ctx.bezierCurveTo(x + off * 2.4, mid - y * 0.35, x - off * 2.4, mid + y * 0.35, x - off, mid + y); ctx.stroke();
        }
      });
      // Two strands, each a bundle of filaments
      for (const side of [1, -1]) for (let n = 0; n < 13; n++) {
        const spread = (n - 6) / 6;
        ctx.strokeStyle = n % 4 === 0 ? accent : '#f3ebe0'; ctx.lineWidth = 0.75; ctx.beginPath();
        for (let x = -4; x <= w + 4; x += 6) {
          const a = turn(x), z = Math.cos(a) * side, y = mid - side * Math.sin(a) * A + spread * (5 + 5 * Math.abs(z)) * Math.cos(a * 0.5 + n);
          x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.globalAlpha = 0.24 + 0.36 * (1 - Math.abs(spread)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    const loop = (t: number) => { if (t - last > 32) { phase += Math.min(60, t - last) * 0.00016; last = t; draw(); } frame = requestAnimationFrame(loop); };
    const go = () => { cancelAnimationFrame(frame); if (seen && !still.matches) frame = requestAnimationFrame(loop); else draw(); };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }), ro = new ResizeObserver(size);
    io.observe(cv); ro.observe(cv); still.addEventListener('change', go); addEventListener('selene:appearance', size);
    return () => { cancelAnimationFrame(frame); io.disconnect(); ro.disconnect(); still.removeEventListener('change', go); removeEventListener('selene:appearance', size); };
  }, []);
  return <canvas ref={ref} className="gnx-helix" aria-hidden="true" onPointerLeave={() => onFocus(null)}
    onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); onFocus(names[Math.min(names.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * names.length)))] as Gene); }} />;
}
