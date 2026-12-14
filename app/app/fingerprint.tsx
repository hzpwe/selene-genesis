'use client';
import { useEffect, useRef } from 'react';
export type Genes = { minFlow: number; take: number; stop: number; maxHold: number };

// A family of closed curves on a twisted torus. Flow controls the lobe count,
// the target and stop control radii, and the time limit sets the twist.
export default function Fingerprint({ genes }: { genes?: Genes }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current,
      ctx = el.getContext('2d');
    if (!ctx) return;
    const { minFlow, stop, take, maxHold } = genes ?? {
      minFlow: 0.7,
      take: 0.008,
      stop: 0.0055,
      maxHold: 120,
    };
    const lobes = Math.round(4 + (minFlow - 0.5) * 16);
    const twist = 0.4 + maxHold / 170;
    const tube = 0.2 + 12 * stop;
    const amplitude = 0.09 + take * 7;
    const tau = Math.PI * 2;
    const lines = 112,
      segments = 320;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0,
      visible = false,
      last = -Infinity,
      angle = 0;
    // Precompute independent of frame rate. Each point has a genuine depth coordinate.
    const paths = Array.from({ length: lines }, (_, i) => {
      const v = (tau * i) / lines;
      const coords = new Float32Array(segments * 3);
      for (let j = 0; j < segments; j++) {
        const u = (j * tau) / segments;
        const wave = lobes * u + twist * Math.sin(v);
        const r = 0.57 + tube * Math.cos(v) + amplitude * Math.cos(wave);
        const a = u + 0.36 * Math.sin(v) + 0.08 * Math.sin(wave);
        coords[j * 3] = r * Math.cos(a);
        coords[j * 3 + 1] = r * Math.sin(a);
        coords[j * 3 + 2] = tube * Math.sin(v) + 0.17 * Math.sin(wave);
      }
      return coords;
    });
    function render() {
      const w = el.width,
        h = el.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const scale = Math.min(w * 0.44, h * 0.46);
      ctx.setTransform(scale, 0, 0, scale, w / 2, h / 2);
      ctx.rotate(angle);
      const tilt = 0.54 + 0.23 * Math.sin(angle * 3),
        cos = Math.cos(tilt),
        sin = Math.sin(tilt);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = Math.max(0.0018, 1.05 / scale);
      paths.forEach((path, i) => {
        const opacity = 0.43 + 0.32 * Math.sin((i * tau) / lines);
        ctx.strokeStyle = 'rgba(111,95,246,' + opacity + ')';
        ctx.beginPath();
        for (let j = 0; j < path.length; j += 3) {
          const x = path[j],
            y = path[j + 1],
            z = path[j + 2];
          const k = 1 / (1 - (z * cos + y * sin) * 0.21);
          ctx.lineTo(x * k, (y * cos - z * sin) * k);
        }
        ctx.closePath();
        ctx.stroke();
      });
    }
    const resize = new ResizeObserver(() => {
      const d = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.max(1, el.clientWidth * d);
      el.height = Math.max(1, el.clientHeight * d);
      render();
    });
    const tick = (t: number) => {
      if (!visible || reduce.matches) return;
      if (t - last > 50) {
        angle = (t * 0.00009) % tau;
        render();
        last = t;
      }
      frame = requestAnimationFrame(tick);
    };
    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(el);
    resize.observe(el);
    reduce.addEventListener('change', update);
    return () => {
      resize.disconnect();
      observer.disconnect();
      cancelAnimationFrame(frame);
      reduce.removeEventListener('change', update);
    };
  }, [genes]);
  return <canvas aria-hidden="true" ref={ref} className="gene-form" />;
}
