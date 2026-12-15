'use client';
import { useEffect, useState } from 'react';
import type { GeneSet, Gene } from './genes';
type Fit = { trades: number; wins: number; mean: number; score: number | null };
export type Position = {
  pool: string; name: string; created: number; ticket?: string; signal: number; start: number; entry: number; net: number; best: number; size: number;
  genome: string; genes: GeneSet; mode: string; sold?: boolean; price?: number; end?: number; exit?: number; reason?: string; pnl?: number; mistake?: string;
};
export type Account = { start: number; equity: number; trades: number; wins: number; open: Position[]; closed: Position[]; curve: [number, number][] };
export type Survivor = { id: string; parents: string[]; origin: string; lesson?: string; score: number; mean: number; trades: number };
export type Lesson = { generation: number; at: number; kind: string; count: number; verdict: 'kept' | 'rejected' | 'failed-check'; changes: { gene: Gene; from: number; to: number }[]; before: number | null; after: number | null };
export type Champion = { id: string; genes: GeneSet; since: number; generation: number; origin: string; lesson?: string; parents: string[]; train: Fit; check: Fit; mode: 'full' | 'probe' };
export type EvolutionState = {
  checked: number; generation: number; studied: number; xp: number; level: number; versus?: { coins: number; trader: { trades: number; wins: number; mean: number }; champion: { trades: number; wins: number; mean: number } | null }; learned: number; ready: number; size: number; stale: boolean; champion: Champion | null;
  lineage: { generation: number; at: number; coins: number; champion: string | null; promoted: boolean; best: number; median: number; survivors: Survivor[] }[];
  lessons: Lesson[]; mistakes: { kind: string; count: number; cost: number }[]; account: Account; watching: { name: string; pool: string; created: number; move: number | null }[];
};
export function useEvolution() {
  const [state, set] = useState<EvolutionState | null>(null), [failed, fail] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    async function read() {
      if (document.hidden) return;
      try {
        const r = await fetch('/api/genesis/evolution', { signal: c.signal });
        if (!r.ok) throw Error();
        const next: EvolutionState = await r.json();
        // An order waiting for its fill has no price yet
        next.account.open = next.account.open.filter((p) => p.entry > 0);
        set(next); fail(false);
      } catch { if (!c.signal.aborted) fail(true); }
    }
    read();
    const t = setInterval(read, 45000);
    document.addEventListener('visibilitychange', read);
    return () => { clearInterval(t); c.abort(); document.removeEventListener('visibilitychange', read); };
  }, []);
  return { state, failed };
}
