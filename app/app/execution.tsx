import { useEffect, useRef, useState } from 'react';
import { tradeProfile } from './term';

const standard = 'https://api.mainnet-beta.solana.com';
const fields = [
  ['slip', 'Slippage limit', '%', 100],
  ['prio', 'Priority fee', 'SOL', 1],
  ['tip', 'Jito tip', 'SOL', 1],
] as const;
export default function Execution({ practice }: { practice: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saved, save] = useState(tradeProfile);
  const [draft, set] = useState(() => fields.map(([key]) => String(saved[key])));
  const [rpc, change] = useState('');
  const [status, report] = useState('');
  const [pending, wait] = useState(false);
  const [custom, mark] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    try {
      mark(!!sessionStorage.getItem('selene:rpc'));
    } catch {}
    return () => request.current?.abort();
  }, []);
  function open() {
    set(fields.map(([key]) => String(saved[key])));
    try {
      change(sessionStorage.getItem('selene:rpc') || standard);
    } catch {
      change(standard);
    }
    report('');
    dialog.current?.showModal();
  }
  async function check() {
    let url;
    try {
      url = new URL(rpc.trim());
      if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw Error();
    } catch {
      report('Enter an HTTPS endpoint without embedded login credentials.');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 7000);
    wait(true);
    report('Checking Solana slot…');
    try {
      const start = performance.now();
      const r = await fetch(url, {
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getSlot',
          params: [{ commitment: 'confirmed' }],
        }),
      });
      if (!r.ok) throw Error();
      const { result } = await r.json();
      if (!Number.isSafeInteger(result) || result < 0) throw Error();
      report('Confirmed slot ' + result + ' · ' + Math.round(performance.now() - start) + ' ms');
    } catch {
      report('RPC unavailable. Check the URL, browser access and request limits.');
    } finally {
      clearTimeout(timer);
      wait(false);
    }
  }
  function apply() {
    const values = draft.map(Number);
    if (
      fields.some(
        ([, , , max], i) =>
          !draft[i].trim() || !Number.isFinite(values[i]) || values[i] < 0 || values[i] > max,
      )
    ) {
      report('Use 0–100% slippage and 0–1 SOL per fee.');
      return;
    }
    const [slip, prio, tip] = values;
    const next = { ...saved, slip, prio, tip };
    try {
      const url = new URL(rpc.trim());
      if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw Error();
      if (url.href === new URL(standard).href) sessionStorage.removeItem('selene:rpc');
      else sessionStorage.setItem('selene:rpc', url.href);
      localStorage.setItem('selene:execution:v1', JSON.stringify(next));
      mark(url.href !== new URL(standard).href);
      save(next);
      window.dispatchEvent(new Event('selene:execution'));
      dialog.current?.close();
    } catch {
      report('Check the HTTPS URL and browser storage permissions.');
    }
  }
  return (
    <div className="execbar">
      <button onClick={open}>
        RPC · {custom ? 'Custom' : 'Solana'} <span>↗</span>
      </button>
      <button onClick={open}>
        Slippage <b>{saved.slip}%</b>
      </button>
      <button className="feeedit" onClick={open}>
        Fees <b>{+(saved.prio + saved.tip).toFixed(7)} SOL</b>
      </button>
      <dialog ref={dialog} className="execdialog" onClose={() => request.current?.abort()}>
        <div className="execrow">
          <h2>Trade settings</h2>
          <button aria-label="Close settings" onClick={() => dialog.current?.close()}>
            ×
          </button>
        </div>
        <p>
          {practice
            ? 'The USD archive uses fixed fees. Switch to SOL replay to apply these settings.'
            : 'SOL replay rejects adverse price gaps above the limit. The live simulator checks buy impact.'}
        </p>
        {fields.map(([key, title, unit, max], i) => (
          <label className="execrow" key={key}>
            {title}
            <span>
              <input
                aria-label={title}
                type="number"
                step="any"
                min="0"
                max={max}
                value={draft[i]}
                onChange={(e) => set(draft.map((v, k) => (i === k ? e.target.value : v)))}
              />
              {unit}
            </span>
          </label>
        ))}
        <div className="slips">
          {[0.5, 1, 3, 5, 10].map((v) => (
            <button
              key={v}
              aria-pressed={Number(draft[0]) === v}
              onClick={() => set([String(v), ...draft.slice(1)])}
            >
              {v}%
            </button>
          ))}
        </div>
        <label>
          Solana RPC
          <input
            type="password"
            autoComplete="off"
            disabled={pending}
            value={rpc}
            onChange={(e) => {
              change(e.target.value);
              report('');
            }}
          />
        </label>
        <p>Tab only · Reads the confirmed slot on demand. Prices come from the market feed.</p>
        <div className="execrow">
          <button
            disabled={pending}
            onClick={() => {
              change(standard);
              report('');
            }}
          >
            Use default
          </button>
          <button disabled={pending} onClick={check}>
            Test RPC
          </button>
        </div>
        <p role="status">{status}</p>
        <button className="saveexec" disabled={pending} onClick={apply}>
          Save settings
        </button>
      </dialog>
    </div>
  );
}
