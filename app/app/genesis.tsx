'use client';
import { useEffect, useState } from 'react';
import './genesis.css';
import Comparison, { type Curves } from './comparison';
import Fingerprint from './fingerprint';
import Forward from './forward';
type Metrics = { trades: number; return: number; drawdown: number };
type Pool = { pool: string; name: string; mint: string; venue: string; created: number; bars: number };
type Run = {
  lesson?: {
    threshold: number;
    evidence: { label: string; mean: number; count: number; losses: number }[];
    skip?: string;
    accepted?: boolean;
    result?: Metrics;
  };
  quote?: string;
  curves?: Curves;
  assisted?: boolean;
  memoryGeneration?: number;
  sources?: Pool[];
  counts: Record<string, number>;
  stale: number;
  baselineStale: number;
  unfilled: number;
  trace: { round: number; train: number; validation: number | null }[];
  day: number;
  status: string;
  rounds: number;
  xp: number;
  prior: { observed: string[] };
  baseline: Metrics;
  validation: Metrics;
  record: {
    id: string;
    generation: number;
    metrics: Metrics;
    genes: { minFlow: number; take: number; stop: number; maxHold: number };
  };
};
const pct = (x: number) => (x * 100).toFixed(3) + '%';
const date = (day: number) => new Date(day).toISOString().slice(0, 10);
type Props = { demo: boolean; onXP: (xp: number) => void; profile: any };
export default function Genesis(props: Props) {
  const [scope, setScope] = useState('dex');
  return (
    <>
      <div className="ck-tabs lab-tabs" aria-label="Market">
        {(props.demo ? ['dex'] : ['dex', 'meme', 'sol']).map((k) => (
          <button
            key={k}
            className={scope === k ? 'on' : ''}
            aria-pressed={scope === k}
            onClick={() => setScope(k)}
          >
            {k === 'dex' ? 'Pump.fun & PumpSwap' : k === 'meme' ? 'Solana tokens' : 'SOL benchmark'}
          </button>
        ))}
      </div>
      <Experiment key={scope} scope={scope} {...props} />
    </>
  );
}
function Experiment({ scope, demo, onXP, profile }: Props & { scope: string }) {
  const meme = scope === 'meme',
    dex = scope === 'dex';
  const [list, setList] = useState<Run[]>([]),
    [busy, setBusy] = useState(!demo),
    [message, setMessage] = useState(''),
    [useStyle, setStyle] = useState(false),
    [selected, select] = useState('');
  const [archiveRun, setArchive] = useState<Run | null>(null);
  const run = archiveRun ?? list.find((r) => r.record.id === selected) ?? list.at(-1);
  const ready = profile?.ok && profile.closed >= 20;
  useEffect(() => {
    const controller = new AbortController();
    if (demo) {
      if (!dex) return;
      setBusy(true);
      fetch('/api/genesis', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scope, archive: true, preview: true }),
        signal: controller.signal,
      })
        .then((r) => r.json())
        .then((j) => {
          if (!j.runs?.[0]) throw Error('Replay unavailable');
          if (!controller.signal.aborted) setArchive(j.runs[0]);
        })
        .catch(() => {
          if (!controller.signal.aborted) setMessage('Archive unavailable. Try a new preview.');
        })
        .finally(() => {
          if (!controller.signal.aborted) setBusy(false);
        });
      return () => controller.abort();
    }
    fetch('/api/genesis?scope=' + scope, { signal: controller.signal })
      .then((r) => r.json())
      .then((j) => {
        if (j.error) throw Error();
        setList(j.runs);
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage('History unavailable. Check your session.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [demo, scope]);
  async function start(archive = false) {
    setBusy(true);
    setMessage('');
    try {
      const hint =
        useStyle && ready
          ? {
              ok: true,
              closed: profile.closed,
              holdMin: { med: profile.holdMin.med },
              winX: { firstSellX: profile.winX.firstSellX },
              loseX: { med: profile.loseX.med },
            }
          : null;
      const j = await fetch('/api/genesis', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scope, archive, preview: demo || archive, profile: hint }),
      }).then((r) => r.json());
      if (j.error) {
        setMessage(j.error);
        return;
      }
      if (j.archive) {
        setArchive(j.runs[0] ?? null);
        setMessage(
          j.fallback
            ? 'Fresh data unavailable. Showing the 13 Dec Solana archive. Nothing saved.'
            : 'Replayed 13 Dec 2026 · Preview only',
        );
        return;
      }
      setArchive(null);
      setList(j.runs);
      select('');
      if (j.xp != null) onXP(j.xp);
      if (j.reused) setMessage('Already saved for this UTC day.');
      if (j.status === 'insufficient-data')
        setMessage('Too few eligible trades to select a candidate. Try the next market day.');
    } catch {
      setMessage('Could not load simulation. Retry when connected.');
    } finally {
      setBusy(false);
    }
  }
  const g = run?.record.genes,
    m = run?.record.metrics;
  return (
    <section className="lab card glow" aria-busy={busy}>
      <div className="lab-stage">
        <div className="lab-primary">
          <div className="instrument">
            {archiveRun ? 'Archive · 13 Dec 2026' : demo ? 'Paper preview' : 'Paper mode'}
          </div>
          <h1>Genesis Lab</h1>
          <p>{dex ? 'Pump.fun & PumpSwap' : meme ? 'WIF · BONK · PENGU · TRUMP' : 'SOL / USDC'}</p>
          <div className="lab-counts">
            <div>
              <small>Generation</small>
              <strong>{run ? String(run.record.generation).padStart(2, '0') : '—'}</strong>
            </div>
            <div>
              <small>Strategies</small>
              <strong>32</strong>
            </div>
            <div>
              <small>Rounds</small>
              <strong>{run?.rounds ?? 8}</strong>
            </div>
          </div>
          <button className="cta" disabled={busy} onClick={() => start(demo && dex)}>
            {busy ? 'Loading…' : demo && dex ? 'Run Solana replay' : demo ? 'Run preview' : 'Run generation'}{' '}
            <span aria-hidden="true">↗</span>
          </button>
          {demo && dex ? (
            <button className="ghost sm" disabled={busy} onClick={() => start(false)}>
              Fetch latest SOL session ↗
            </button>
          ) : (
            dex && (
              <button
                className="ghost sm"
                disabled={busy}
                onClick={() => (archiveRun ? (setArchive(null), setMessage('')) : start(true))}
              >
                {archiveRun ? 'Close archived replay' : 'Replay 13 Dec 2026 · offline data'}
              </button>
            )
          )}
          {dex && (
            <p className="lab-note">
              <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">
                Data provided by CoinGecko
              </a>{' '}
              · Solana · Research only
            </p>
          )}
        </div>
        <div className="gene-stage">
          <Fingerprint genes={g} />
          <span>{run ? 'GENOME / ' + run.record.id.slice(0, 8).toUpperCase() : 'BASELINE GENOME'}</span>
        </div>
        <aside className="lab-readout">
          <strong>{run ? 'Selected genome' : 'Baseline parameters'}</strong>
          {[
            [dex ? 'Close in range' : 'Buy flow', pct(g?.minFlow ?? 0.7), ((g?.minFlow ?? 0.7) - 0.5) / 0.4],
            ['Stop', pct(g?.stop ?? 0.0055), (g?.stop ?? 0.0055) / 0.01],
            ['Take profit', pct(g?.take ?? 0.008), (g?.take ?? 0.008) / 0.015],
            [
              'Max hold',
              Math.ceil((g?.maxHold ?? 120) / 60) * (meme ? 5 : 1) + ' min',
              (g?.maxHold ?? 120) / 180,
            ],
          ].map(([label, value, fraction]) => (
            <div key={label}>
              <div>
                {label}
                <b>{value}</b>
              </div>
              <i style={{ width: 100 * Number(fraction) + '%' }} />
            </div>
          ))}
          <p>
            {archiveRun
              ? 'Archived simulation · Unsaved'
              : run
                ? date(run.day) + ' UTC'
                : 'Run a simulation to select a candidate.'}
          </p>
        </aside>
      </div>
      {dex && run && (
        <p>
          Solana · {run.quote === 'SOL' ? 'Native SOL' : 'Historical USD reference'} · {m.trades} test trades
          ·{' '}
          {m.return < 0
            ? 'Loss after costs. Keep this strategy in simulation.'
            : 'Research only. Further testing required.'}
        </p>
      )}
      <div role="status">{message}</div>
      {run?.curves && <Comparison curves={run.curves} day={run.day} scope={scope} key={run.record.id} />}
      {run && !run.curves && <p>Earlier run · Only final metrics were recorded.</p>}
      <details className="lab-rounds methods" open={!run}>
        <summary>Simulation settings &amp; data sources</summary>
        {dex ? (
          <>
            <p>Solana · 3 PumpSwap pools and 1 pump.fun curve · 08:00–24:00 UTC on the selected day</p>
            <p>
              {run && run.quote !== 'SOL'
                ? 'Legacy replay uses SOL pools converted to USDC at each minute.'
                : 'Pool prices and paper orders use native SOL.'}{' '}
              Entry signals use the close’s position within the candle range. Fees are modeled at 2% round
              trip plus estimated impact.
            </p>
            <p>
              Research only · Pools are selected retrospectively by recent activity. No XP or leaderboard
              placement.
            </p>
          </>
        ) : (
          <>
            <p>
              Binance spot ·{' '}
              {meme ? 'WIF, BONK, PENGU, TRUMP / USDC · 5 min candles' : 'SOL / USDC · 1 min candles'}
            </p>
            <p>
              {meme
                ? 'Three complete UTC days. One day each for training, validation and testing. Up to four simultaneous positions.'
                : 'Last complete UTC day. 216 training, 72 validation and 72 test episodes.'}
            </p>
          </>
        )}
        <p>
          32 strategies · 8 rounds · 5% equity per position ·{' '}
          {dex && (!run || run.quote === 'SOL') ? '0.05 SOL' : '5 USDC'} reference order
          {!dex && ' · 0.2% round trip plus estimated impact'}
        </p>
        <label>
          <input
            type="checkbox"
            disabled={!ready || busy}
            checked={!!ready && useStyle}
            onChange={(e) => setStyle(e.target.checked)}
          />{' '}
          Use wallet style{' '}
          {ready
            ? '· ' + profile.closed + ' closed trades'
            : '· analyse a wallet with 20+ closed trades below'}
        </label>
        <p>
          {demo
            ? 'Preview only. Sign in with storage enabled to save generations.'
            : 'One saved generation per market per UTC day. New runs inherit genes from the previous candidate.'}
        </p>
      </details>
      {dex && (
        <details className="lab-rounds">
          <summary>Solana launch watchlist</summary>
          <Launches />
        </details>
      )}
      {!dex && (
        <Forward
          disabled={busy}
          scope={scope}
          demo={demo}
          updated={(runs, xp) => {
            setList(runs);
            select('');
            setMessage('');
            if (xp != null) onXP(xp);
          }}
        />
      )}

      {run && (
        <>
          <div className="lab-head">
            <h2>Generation {run.record.generation}</h2>
            <span>
              {date(run.day)} UTC ·{' '}
              {dex
                ? 'Research replay · unranked'
                : run.status === 'limited-sample'
                  ? 'Insufficient data or stale marks · unranked'
                  : run.status === 'passed-paper-holdout'
                    ? 'Passed paper holdout'
                    : 'Not validated'}
              {!demo && !dex && ' · +' + run.xp + ' XP'}
            </span>
          </div>
          <div className="lab-metrics">
            {[
              ['Holdout return', pct(m.return)],
              ['Baseline', pct(run.baseline.return)],
              ['Drawdown', pct(m.drawdown)],
              ['Trades', m.trades],
            ].map(([label, value]) => (
              <div key={label}>
                <small>{label}</small>
                <b>{value}</b>
              </div>
            ))}
          </div>
          <p>
            Validation {pct(run.validation.return)} · {run.rounds} rounds ·{' '}
            {run.prior.observed.length ? 'Wallet prior' : 'Default prior'} · No live execution
          </p>
          {run.lesson && (
            <details className="lesson" open>
              <summary>
                Learning from losses ·{' '}
                {run.lesson.accepted
                  ? 'Tested a new filter'
                  : run.lesson.skip
                    ? 'Filter rejected'
                    : 'Insufficient evidence'}
              </summary>
              <p>
                Training trades grouped by where the signal candle closed within its range. Threshold{' '}
                {pct(run.lesson.threshold)}. Returns include estimated costs.
              </p>
              {run.lesson.evidence.map((g) => (
                <p key={g.label}>
                  {g.label} · {g.losses} losses / {g.count} trades · {g.count ? pct(g.mean) : '—'} mean return
                  per trade
                </p>
              ))}
              {run.lesson.skip && (
                <p>
                  Proposed exclusion · {run.lesson.skip}.{' '}
                  {run.lesson.result
                    ? 'Separate holdout return ' +
                      pct(run.lesson.result.return) +
                      ' over ' +
                      run.lesson.result.trades +
                      ' trades.'
                    : 'Validation did not justify the change. Original rules retained.'}
                </p>
              )}
            </details>
          )}
          {run.assisted && <p>Four of 32 initial strategies used community averages.</p>}
          {run.memoryGeneration && (
            <p>Forward-tested memory · G{run.memoryGeneration} seeded four strategies.</p>
          )}
          {dex && run.sources && (
            <div className="lab-metrics">
              {run.sources.map((p) => (
                <div key={p.pool}>
                  <small>
                    {p.venue} · {p.bars} bars
                  </small>
                  <b>
                    <PoolLink pool={p} />
                  </b>
                  <small>{run.counts[p.pool] ?? 0} test trades</small>
                </div>
              ))}
            </div>
          )}
          {meme && (
            <div className="lab-metrics">
              {['WIF', 'BONK', 'PENGU', 'TRUMP'].map((token) => (
                <div key={token}>
                  <small>{token}/USDC</small>
                  <b>{run.counts[token + 'USDC'] ?? 0} trades</b>
                </div>
              ))}
            </div>
          )}
          <p>
            Skipped entries without volume · {run.unfilled} &nbsp; Stale exit marks · {run.stale} candidate,{' '}
            {run.baselineStale} baseline
          </p>
          <details className="lab-rounds">
            <summary>Selection history · {run.rounds} rounds</summary>
            <p>
              Scores use log return minus twice the maximum drawdown. Higher is better. The final holdout is
              excluded from selection.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Round</th>
                  <th>Top training score</th>
                  <th>Best validation so far</th>
                </tr>
              </thead>
              <tbody>
                {run.trace.map((row) => (
                  <tr key={row.round}>
                    <td>{row.round}</td>
                    <td>{row.train.toFixed(5)}</td>
                    <td>{row.validation?.toFixed(5) ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          {!archiveRun && list.length > 1 && (
            <div className="lab-history">
              {[...list].reverse().map((r) => (
                <button
                  key={r.record.id}
                  aria-pressed={r === run}
                  className="ghost sm"
                  onClick={() => select(r.record.id)}
                >
                  G{r.record.generation} · {date(r.day)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function PoolLink({ pool }: { pool: Pool }) {
  return (
    <a
      target="_blank"
      rel="noopener noreferrer"
      href={'https://www.geckoterminal.com/solana/pools/' + pool.pool}
      title={pool.mint}
    >
      {pool.name} ↗
    </a>
  );
}

function Launches() {
  const [items, setItems] = useState<Pool[] | null>(null),
    [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch('/api/genesis/launches', { signal: controller.signal });
        if (!r.ok) throw Error();
        const j = await r.json();
        setItems(j.pools);
        setError(false);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    };
    refresh();
    const timer = setInterval(refresh, 300000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, []);
  return (
    <div className="lab-launches">
      <strong>New pump.fun pools · last hour</strong>
      <p>GeckoTerminal · Watchlist only. These launches are separate from yesterday’s replay.</p>
      {error
        ? 'New pools unavailable · Replay remains available'
        : !items
          ? 'Loading…'
          : !items.length
            ? 'No matching SOL pools in the latest sample.'
            : items.map((p) => (
                <span key={p.pool}>
                  <PoolLink pool={p} /> · {new Date(p.created).toISOString().slice(11, 16)} UTC
                </span>
              ))}
    </div>
  );
}
