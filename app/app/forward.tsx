'use client';
import { useState, useEffect } from 'react';
type Report = {
  day: number;
  generation: number;
  balance: number;
  capital: number;
  passed: boolean;
  result: { return: number; drawdown: number; stale: number };
  baseline: { return: number };
  strategy: { minFlow: number };
  journal: {
    symbol: string;
    start: number;
    end: number;
    flow: number;
    entry: number;
    exit: number;
    order: number;
    cost: number;
    pnl: number;
    reason: string;
  }[];
};
type State = {
  active: boolean;
  share: boolean;
  pending: { generation: number; day: number }[];
  reports: Report[];
};
const date = (v: number) => new Date(v).toISOString().slice(0, 10);
const pct = (v: number) => (v * 100).toFixed(2) + '%';
const time = (v: number) => new Date(v * 1000).toISOString().slice(11, 16);

export default function Forward({
  scope,
  demo,
  updated,
  disabled,
}: {
  scope: string;
  demo: boolean;
  disabled: boolean;
  updated: (runs: any[], xp: number) => void;
}) {
  const [state, set] = useState<State | null>(null),
    [busy, wait] = useState(false),
    [message, say] = useState(''),
    [selected, select] = useState(0);
  useEffect(() => {
    if (demo) return;
    const ctrl = new AbortController();
    fetch('/api/genesis/forward?scope=' + scope, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((j) => {
        if (!ctrl.signal.aborted) {
          if (j.error) say(j.error);
          else set(j);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) say('Account unavailable.');
      });
    return () => ctrl.abort();
  }, [scope, demo]);
  async function send(action: string, active = state?.active, share = state?.share) {
    wait(true);
    say('');
    try {
      const r = await fetch('/api/genesis/forward', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, action, active, share }),
      });
      const j = await r.json();
      if (!r.ok) throw Error();
      set(j);
      if (j.runs) {
        updated(j.runs, j.xp);
        select(0);
      }
      say(
        action === 'configure'
          ? 'Settings saved.'
          : j.active && !j.pending.length
            ? 'No eligible generation yet.'
            : 'Account up to date.',
      );
    } catch {
      say('Refresh and retry. A saved plan stays locked.');
    } finally {
      wait(false);
    }
  }
  const latest = state?.reports[0];
  const report = state?.reports.find((r) => r.day === selected) ?? latest;
  return (
    <section className="lab-forward">
      <div className="lab-head">
        <strong>Forward test · virtual USDC</strong>
        <small>{demo ? 'DEMO' : state ? (state.active ? 'ENABLED' : 'PAUSED') : '—'}</small>
      </div>
      <p>
        Start with 1,000 USDC in this market. Lock a strategy before tomorrow starts in UTC. Results use the
        full day after it closes. Each position uses 5% of the current balance.
      </p>
      {demo ? (
        <small>Sign in with storage enabled to keep a paper account.</small>
      ) : (
        state && (
          <>
            <div className="lab-metrics">
              <div>
                <small>Balance · USDC</small>
                <b>{(latest?.balance ?? 1000).toFixed(2)}</b>
              </div>
              <div>
                <small>Net · USDC</small>
                <b>{((latest?.balance ?? 1000) - 1000).toFixed(2)}</b>
              </div>
            </div>
            <label>
              <input
                type="checkbox"
                checked={state.active}
                disabled={disabled || busy}
                onChange={() => send('configure', !state.active)}
              />{' '}
              Daily paper evolution
            </label>
            <p>
              Sync now to train and lock the next day. Runs while away require the daily worker. Pausing keeps
              existing commitments.
            </p>
            <label>
              <input
                type="checkbox"
                checked={state.share}
                disabled={disabled || busy}
                onChange={() => send('configure', state.active, !state.share)}
              />{' '}
              Learn with other agents
            </label>
            <p>
              Share four strategy parameters after a successful forward test. Learn from averages of at least
              five other participants. Turning this off removes your contributions from future averages.
            </p>
            {state.pending.map((p) => (
              <p key={p.day}>
                Locked · {date(p.day)} UTC · G{p.generation}
              </p>
            ))}
            <button
              className="ghost sm"
              disabled={disabled || busy || (!state.active && !state.pending.length)}
              onClick={() => send('sync')}
            >
              {busy ? 'Updating…' : 'Sync now'}
            </button>
          </>
        )
      )}
      <div role="status">{message}</div>
      {state && report && (
        <>
          <div className="lab-history">
            {state.reports.map((r) => (
              <button
                key={r.day}
                className="ghost sm"
                aria-pressed={r === report}
                onClick={() => select(r.day)}
              >
                {date(r.day)}
              </button>
            ))}
          </div>
          <p>
            G{report.generation} · {pct(report.result.return)} · Baseline {pct(report.baseline.return)} ·
            Drawdown {pct(report.result.drawdown)} · {report.passed ? 'Passed' : 'Unvalidated'} ·{' '}
            {report.result.stale} stale marks
          </p>
          <details key={report.day} className="lab-rounds">
            <summary>Trade journal · {report.journal.length} · UTC</summary>
            <p>Ask in chat “Why my last {scope === 'sol' ? 'SOL' : 'meme'} trade?” for the latest day.</p>
            <div className="lab-trades">
              {report.journal.map((t, i) => (
                <div key={i}>
                  <strong>
                    {t.symbol} · {time(t.start)}–{time(t.end)} · {t.reason} · {t.pnl.toFixed(3)} USDC
                  </strong>
                  <p>
                    Buy flow {pct(t.flow)} ≥ {pct(report.strategy.minFlow)} · Size {t.order.toFixed(2)} USDC ·
                    Costs {t.cost.toFixed(3)} USDC
                  </p>
                  <small>
                    {t.entry} → {t.exit}
                  </small>
                </div>
              ))}
            </div>
          </details>
        </>
      )}
    </section>
  );
}
