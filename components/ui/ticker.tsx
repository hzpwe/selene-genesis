'use client';
// Число, которое плавно докручивается до нового значения
import { useEffect, useRef, useState } from 'react';

export default function Ticker({ value, format, ms = 900 }: { value: number; format: (v: number) => string; ms?: number }) {
  const [v, setV] = useState(value);
  const from = useRef(value), raf = useRef(0), shown = useRef(value);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(value); shown.current = value; return; }
    from.current = shown.current; const t0 = performance.now();
    cancelAnimationFrame(raf.current);
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 4);
      const x = from.current + (value - from.current) * e; shown.current = x; setV(x);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [value, ms]);
  return <>{format(v)}</>;
}
