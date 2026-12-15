'use client';
import { useEffect, useRef, useState } from 'react';
import { forward, fresh, record } from '@/relay/evolution/darwin.mjs';
import type { Account, Position } from './use-evolution';
import type { GeneSet } from './genes';
type Coin = { name: string; pool: string; mint: string; created: number; ticket: string };
type Tape = Coin & { seen: number; done: boolean; bars: number[][] };
export type Call = Position & { mint?: string };
const KEY = 'selene:real:v1';
export type Taken = { id: string; genes: GeneSet; at: number; level: number };
export function readTaken(): Taken | null { try { const t = JSON.parse(localStorage.getItem(KEY) || 'null'); return t?.genes && t.at ? t : null; } catch { return null; } }
export function writeTaken(t: Taken | null) { try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY); } catch {} }
const blank = (): Account => fresh().account as unknown as Account;
// Follows live coins with one fixed genome in this tab and reports when it would buy and when it would leave.
export function useCopy(taken: Taken | null) {
  const [book, set] = useState<Account>(blank), [coins, count] = useState(0), [note, say] = useState('');
  const ledger = useRef(book), tapes = useRef(new Map<string, Tape>());
  useEffect(() => {
    if (!taken) return;
    let stop = false, timer: ReturnType<typeof setTimeout>;
    const since = Date.now(); // never act on signals from before this tab was listening
    ledger.current = blank(); tapes.current.clear(); set(ledger.current);
    async function poll() {
      try {
        if (document.hidden) return;
        const r = await fetch('/api/genesis/alive', { signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw Error();
        const now = Date.now(), found: Coin[] = (await r.json()).coins.filter((c: Coin) => c.ticket);
        for (const c of found) if (!tapes.current.has(c.pool)) tapes.current.set(c.pool, { ...c, seen: now, done: false, bars: [] });
        const held = new Set(ledger.current.open.map((p) => p.pool));
        const due = [...tapes.current.values()].filter((t) => !t.done && (held.has(t.pool) || now - t.created < taken!.genes.maxAge * 60000 + 90000))
          .sort((a, b) => Number(held.has(b.pool)) - Number(held.has(a.pool)) || b.created - a.created).slice(0, 10);
        await Promise.all(due.map(async (t) => {
          const f = await fetch('/api/genesis/first-hour?follow=' + encodeURIComponent(t.ticket), { signal: AbortSignal.timeout(20000) }).catch(() => null);
          if (f?.ok) tapes.current.set(t.pool, record(t, await f.json()) as Tape);
        }));
        if (stop) return;
        const next = forward({ ...fresh(), account: ledger.current, champion: { id: taken!.id, genes: taken!.genes, since, mode: 'probe' } } as any, [...tapes.current.values()] as any, Date.now());
        ledger.current = next.account as unknown as Account; set(ledger.current); count(due.length); say('');
        for (const [k, t] of tapes.current) if (now - t.created > 3500000) tapes.current.delete(k);
      } catch { if (!stop) say('The coin feed did not answer. Trying again in 20 seconds.'); }
      finally { if (!stop) timer = setTimeout(poll, 20000); }
    }
    poll();
    return () => { stop = true; clearTimeout(timer); };
  }, [taken?.id, taken?.at]);
  const mint = (p: Position) => tapes.current.get(p.pool)?.mint;
  return { open: book.open.filter((p) => p.entry > 0).map((p) => ({ ...p, mint: mint(p) })) as Call[], closed: book.closed.map((p) => ({ ...p, mint: mint(p) })) as Call[], coins, note };
}
