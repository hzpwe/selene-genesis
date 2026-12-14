import snapshot from '@/relay/evolution/snapshots/dex-2026-12-13.json';
import { simulate } from '@/relay/evolution/run.mjs';
import Comparison from '../app/comparison';

export const dynamic = 'force-static';
export default function Sample() {
  const { curves } = simulate(snapshot);
  return (
    <main
      style={{ position: 'absolute', inset: 0, background: '#090907', color: '#f5f2ea', padding: '8px 3vw' }}
    >
      {curves ? <Comparison curves={curves} scope="dex" day={snapshot.day} /> : 'Replay unavailable'}
    </main>
  );
}
