'use client';
// Handoff Beam (21st.dev): a light along the bottom edge of its child, morphing between idle, listening, thinking and speaking.
import { useEffect, useRef, type ReactNode, type CSSProperties } from 'react';
import { Beam, type BeamPhase, type BeamLevel } from '@/lib/beam';
export { createSimulatedVoice, type BeamPhase } from '@/lib/beam';
export const SELENE_BEAM = ['#C7B8FF', '#FFB3E1', '#EDEAF6', '#A8F5DE', '#8FE9FF'];
export function HandoffBeam({ phase, level, analyser = null, children, radius = 12, reach = 22, palette = SELENE_BEAM, className, style }: { phase: BeamPhase; level?: BeamLevel; analyser?: AnalyserNode | null; children?: ReactNode; radius?: number; reach?: number; palette?: 'ember' | 'mono' | string[]; className?: string; style?: CSSProperties }) {
  const host = useRef<HTMLDivElement>(null), b = useRef<Beam | null>(null);
  useEffect(() => { if (!host.current) return; b.current = new Beam(host.current, { phase, level, palette, reach }); return () => { b.current?.destroy(); b.current = null; }; }, []);
  useEffect(() => { b.current?.setPhase(phase); b.current?.setLevel(level); }, [phase, level]);
  useEffect(() => { b.current?.setAnalyser(analyser); }, [analyser]);
  return <div ref={host} data-phase={phase} className={className} style={{ position: 'relative', overflow: 'hidden', borderRadius: radius, ...style }}>{children}</div>;
}
export default HandoffBeam;
