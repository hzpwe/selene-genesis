'use client';
import { pct } from './launch-chart';
import { rank } from './training';
import { useEvolution } from './use-evolution';
// What Selene is doing right now, above the terminal.
export default function Strip({ onLab }: { onLab: () => void }) {
  const { state: s } = useEvolution();
  if (!s) return <div className="gnx-strip"><span>Selene is waking up…</span></div>;
  const p = rank(s), open = s.account.open[0], last = s.account.closed[0];
  return <div className="gnx-strip">
    <b>Selene, level {p.level}</b><i className="gnx-bar"><i style={{ width: p.done * 100 + '%' }} /></i>
    {open ? <span>In {open.name} <em className={open.net >= 0 ? 'win' : 'loss'}>{pct(open.net)}</em></span> : <span>Watching {s.watching.length} coins for an entry</span>}
    {last && <span>Last trade {last.name} <em className={last.net >= 0 ? 'win' : 'loss'}>{pct(last.net)}</em></span>}
    <button onClick={onLab}>See how she decides</button>
  </div>;
}
