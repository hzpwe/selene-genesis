'use client';
// Блик под курсором на карточках: пишет координаты в --mx/--my ближайшей карточки
import { useEffect } from 'react';

export default function Spotlight() {
  useEffect(() => {
    if (matchMedia('(pointer: coarse)').matches) return;
    let last: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      const el = (e.target as HTMLElement)?.closest?.('.glow') as HTMLElement | null;
      if (last && last !== el) last.style.removeProperty('--on');
      if (!el) { last = null; return; }
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`); el.style.setProperty('--on', '1');
      last = el;
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);
  return null;
}
