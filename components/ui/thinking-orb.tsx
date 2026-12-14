'use client';
// Thinking Orbs (PanelUI, MIT, via 21st.dev): a swarm of dots that takes a different shape for each thing SELENE is doing.
import { useEffect, useRef } from 'react';
import { OrbView, type OrbState, type ThinkingOrbsFinish } from '@/lib/orbs';
export type { OrbState } from '@/lib/orbs';
export function ThinkingOrb({ state = 'thinking', size = 28, colour = '#EDEAF6', finish = 'dots', className }: { state?: OrbState; size?: number; colour?: string; finish?: ThinkingOrbsFinish; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null), v = useRef<OrbView | null>(null);
  useEffect(() => { if (!cv.current) return; v.current = new OrbView(cv.current, { state, colour, finish, size }); return () => v.current?.destroy(); }, []);
  useEffect(() => { v.current?.set(state); }, [state]);
  return <canvas ref={cv} className={className} aria-hidden="true" style={{ width: size, height: size, display: 'block' }} />;
}
export default ThinkingOrb;
