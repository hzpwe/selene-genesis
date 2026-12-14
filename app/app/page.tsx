'use client';
import { useEffect, useRef, useState } from 'react';
import bs58 from 'bs58';
import dynamic from 'next/dynamic';
const Practice = dynamic(() => import('./practice'));
import Brain from './brain';
import WavePattern from '@/components/ui/wave-pattern';
import Spotlight from '@/components/ui/spotlight';
import { DEF, DEF_ON } from './agents';
import Profile from './profile';
import Genesis from './genesis';
import { NAME, NAME_RU } from '@/lib/brand';
import { setVoice, voiceOn, startVoice, voiceFromLog } from '@/lib/voice';
import Bubbles from './bubbles';
import {freshPair} from '@/relay/evolution/launch-window.mjs';
import { Feed, Chart as TxChart, TradePanel, Toasts, k$, tradeProfile, autoExit } from './term';
import { Quiz, Advice, Tour, AskChat, quizTips, type Tip } from './onboard';
import Agent, { Leaderboard, NameAgent, LevelBadge, type AgentRow, type WalletInfo } from './agent';
import {
  PrivyProvider,
  usePrivy,
  useLoginWithOAuth,
  useLoginWithEmail,
  useLogin,
} from '@privy-io/react-auth';
import { toSolanaWalletConnectors, useCreateWallet, useExportWallet } from '@privy-io/react-auth/solana';
import AuthScreen from '@/components/ui/modern-login-signup';
import { cleanName, levelOf, skin as skinOf, tiny } from '@/lib/xp';
import { live, pairOf, progress } from '@/lib/live';
import './cabinet.css';
import './pro.css';

type Finder = 'manual';
type Pos = {
  hold?: boolean;
  pool: string;
  mint: string;
  sym: string;
  by: Finder;
  dev: string;
  entry: number;
  px: number;
  max: number;
  size: number;
  full: number;
  impact: number;
  t0: number;
  liq0: number;
  liq: number;
  hist: number[];
  note: string[];
  got: number;
  steps: boolean[];
  be: boolean;
  spike?: boolean;
};
type Closed = {
  sym: string;
  mint?: string;
  by: Finder;
  pnl: number;
  why: string;
  t: number;
  t0?: number;
  size?: number;
  maxX?: number;
  exitX?: number;
};
type Jr = { t: number; c: string; who: 'core'; text: string };
const blank = () => ({
  v: 6,
  s: { ...DEF },
  pos: [] as Pos[],
  closed: [] as Closed[],
  jr: [] as Jr[],
  real: 0,
  paused: false,
});
type State = ReturnType<typeof blank>;
const fmt = (v: number, d = 0) =>
  v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const sol = (v: number, d = 3) => `${v >= 0 ? '+' : '−'}${tiny(v, d)} SOL`;
function load(pk: string): State {
  try {
    const j = JSON.parse(localStorage.getItem('selene:v6:' + pk) || 'null');
    if (j?.v === 6) return j;
  } catch {}
  return blank();
}
const PRIVY = process.env.NEXT_PUBLIC_PRIVY_APP_ID || '';
type Auth = {
  ready: boolean;
  authenticated: boolean;
  user: any;
  logout: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
  google: () => Promise<void>;
  x: () => Promise<void>;
  wallet: () => void;
  sendEmail: (e: string) => Promise<void>;
  code: (c: string) => Promise<any>;
  createWallet: () => Promise<any>;
  exportWallet: (a: string) => Promise<void>;
} | null;
function WithPrivy() {
  const p = usePrivy(),
    { initOAuth } = useLoginWithOAuth(),
    { sendCode, loginWithCode } = useLoginWithEmail(),
    { login } = useLogin();
  const { createWallet } = useCreateWallet(),
    { exportWallet } = useExportWallet();
  const auth = {
    ready: p.ready,
    authenticated: p.authenticated,
    user: p.user,
    logout: p.logout,
    getAccessToken: p.getAccessToken,
    google: () => initOAuth({ provider: 'google' }),
    x: () => initOAuth({ provider: 'twitter' }),
    wallet: () => login({ loginMethods: ['wallet'] }),
    sendEmail: (email: string) => sendCode({ email }),
    code: (c: string) => loginWithCode({ code: c }),
    createWallet: () => (createWallet as any)(),
    exportWallet: (address: string) => exportWallet({ address }),
  };
  return <Cabinet auth={auth} />;
}
export default function Page() {
  const [preview, setPreview] = useState<boolean | null>(null);
  useEffect(() => setPreview(new URLSearchParams(location.search).get('preview') === '1'), []);
  if (preview === null)
    return (
      <div className="entry-wait" role="status">
        SELENE
      </div>
    );
  if (preview || !PRIVY) return <Cabinet auth={null} preview={preview} />;
  return (
    <PrivyProvider
      appId={PRIVY}
      config={{
        loginMethods: ['google', 'twitter', 'wallet'],
        appearance: {
          theme: 'dark',
          accentColor: '#b5a2ff',
          walletChainType: 'solana-only',
          landingHeader: 'Enter SELENE',
          loginMessage: 'Your agent is waiting.',
          showWalletLoginFirst: false,
          walletList: ['phantom', 'solflare', 'backpack', 'detected_solana_wallets'],
        },
        embeddedWallets: { solana: { createOnLogin: 'users-without-wallets' } } as any,
        externalWallets: { solana: { connectors: toSolanaWalletConnectors() } },
      }}
    >
      <WithPrivy />
    </PrivyProvider>
  );
}
const localAgent = (k: string): AgentRow | null => {
  try {
    return JSON.parse(localStorage.getItem('selene:agent:' + k) || 'null');
  } catch {
    return null;
  }
};
const ownerOf = (u: any) =>
  u?.twitter?.username ? '@' + u.twitter.username : u?.google?.name || u?.google?.email || null;
const embeddedOf = (u: any) =>
  (u?.linkedAccounts || []).find(
    (a: any) => a.type === 'wallet' && a.chainType === 'solana' && a.walletClientType === 'privy',
  )?.address || null;
const solWallet = (u: any) =>
  (u?.linkedAccounts || []).find(
    (a: any) => a.type === 'wallet' && a.chainType === 'solana' && a.walletClientType !== 'privy',
  )?.address ||
  (u?.linkedAccounts || []).find((a: any) => a.type === 'wallet' && a.chainType === 'solana')?.address ||
  null;

function Cabinet({ auth, preview = false }: { auth: Auth; preview?: boolean }) {
  const [agent, setAgent] = useState<AgentRow | null>(null),
    [uid, setUid] = useState<string | null>(null),
    [needName, setNeedName] = useState(false),
    [cloud, setCloud] = useState(false);
  const signing = useRef(false);
  const [busy, setBusy] = useState<string | null>(null),
    [codeSent, setCodeSent] = useState<string | null>(null),
    [stage, setStage] = useState<string | null>(null);
  // Back from Google / X: Privy is finishing the sign-in, show the loader at once
  useEffect(() => {
    if (!/privy_oauth/.test(location.search)) return;
    setStage('verify');
    const t = setTimeout(() => setStage((s) => (s === 'verify' ? null : s)), 20_000);
    return () => clearTimeout(t);
  }, []);
  const act = async (k: string, f: () => any) => {
    setErr('');
    setBusy(k);
    try {
      await f();
      if (k === 'email')
        setCodeSent(
          (document.querySelector('.au input[type=email]') as HTMLInputElement)?.value || 'your email',
        );
    } catch (e: any) {
      setErr(String(e?.message || e).replace(/^Error: /, ''));
    } finally {
      if (k !== 'google' && k !== 'twitter') setBusy(null);
    }
  };
  const [pk, setPk] = useState<string | null>(preview ? 'demo' : null);
  const [st, setSt] = useState<State>(() => (preview ? load('demo') : blank()));
  const [err, setErr] = useState('');
  const [intro, setIntro] = useState(false),
    [ob, setOb] = useState<null | 'quiz' | 'advice' | 'tour'>(null),
    [qa, setQa] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!pk) return;
    try {
      if (!preview && !localStorage.getItem('selene:intro:' + pk)) setOb('quiz');
    } catch {}
    const f = () => setOb('tour'),
      fq = () => setOb('quiz');
    addEventListener('selene:quiz', fq);
    addEventListener('selene:intro', f);
    return () => {
      removeEventListener('selene:intro', f);
      removeEventListener('selene:quiz', fq);
    };
  }, [pk]);
  const closeIntro = () => {
    setIntro(false);
    try {
      if (pk) localStorage.setItem('selene:intro:' + pk, '1');
    } catch {}
  };
  useEffect(() => {
    if (pk)
      try {
        localStorage.setItem('selene:v6:' + pk, JSON.stringify(st));
      } catch {}
  }, [pk, st]);

  // Privy: after Google / X / wallet sign-in, open a session and load the agent
  useEffect(() => {
    if (!auth?.ready || !auth.authenticated || !auth.user || uid || signing.current) return;
    signing.current = true;
    (async () => {
      try {
        setStage('verify');
        const token = await auth.getAccessToken(),
          owner = ownerOf(auth.user);
        // Every user gets their own Solana wallet: create it if Privy has not yet
        let wallet = solWallet(auth.user);
        setStage('wallet');
        if (!wallet) {
          try {
            const w = await auth.createWallet();
            wallet = w?.address || w?.wallet?.address || null;
          } catch {}
        }
        const j = await fetch('/api/auth/privy', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token, wallet, owner }),
        }).then((r) => r.json());
        if (!j.ok) throw new Error(j.error);
        setStage('agent');
        await new Promise((r) => setTimeout(r, 450));
        const key = wallet || j.uid;
        setUid(j.uid);
        setCloud(!!j.db);
        setPk(key);
        setSt(load(key));
        const a = j.db ? j.agent : localAgent(key);
        setAgent(a);
        setNeedName(!a);
      } catch (e: any) {
        setErr('Could not sign in: ' + (e?.message || e));
      } finally {
        signing.current = false;
        setStage(null);
      }
    })();
  }, [auth?.ready, auth?.authenticated, auth?.user?.id]);
  // Wallet-only and demo users keep the agent in this browser
  useEffect(() => {
    if (!pk || uid) return;
    const a = localAgent(pk) ?? (preview ? { name: 'Selene', skin: 'opal', xp: 0 } : null);
    setAgent(a);
    setNeedName(!a);
  }, [pk, uid]);
  async function saveAgent(p: { name?: string; skin?: string }): Promise<string | void> {
    if (uid && cloud) {
      const j = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...p,
          name: p.name ?? agent?.name,
          wallet: auth?.user ? solWallet(auth.user) : null,
          owner: auth?.user ? ownerOf(auth.user) : null,
        }),
      })
        .then((r) => r.json())
        .catch((e) => ({ ok: false, error: String(e) }));
      if (!j.ok) return j.error || 'Could not save';
      setAgent(j.agent);
      setNeedName(false);
      return;
    }
    const name = p.name != null ? cleanName(p.name) : agent?.name || '';
    if (name.length < 2) return 'Name: 2–20 letters or digits';
    const xp = agent?.xp || 0;
    if (p.skin && skinOf(p.skin).lvl > levelOf(xp).level) return 'Skin is locked';
    const a: AgentRow = { name, skin: p.skin || agent?.skin || 'opal', xp };
    try {
      localStorage.setItem('selene:agent:' + pk, JSON.stringify(a));
    } catch {}
    setAgent(a);
    setNeedName(false);
  }

  async function connect() {
    setErr('');
    const w: any = (window as any).phantom?.solana || (window as any).solana;
    if (!w?.isPhantom) {
      setErr('Phantom not found. Install the Phantom extension and reload the page, or try the demo.');
      return;
    }
    try {
      const r = await w.connect();
      const key = r.publicKey.toString();
      const { nonce } = await fetch('/api/auth', { cache: 'no-store' }).then((r) => r.json());
      const message = `${NAME}: sign in to the cabinet\nWallet: ${key}\nChallenge: ${nonce}\nThis is only a signature, no funds move.`;
      const sig = await w.signMessage(new TextEncoder().encode(message), 'utf8');
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pubkey: key, message, signature: bs58.encode(sig.signature) }),
      });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || 'sign-in failed');
      setUid(j.uid);
      setCloud(j.db);
      const agent = j.db ? j.agent : localAgent(key);
      setAgent(agent);
      setNeedName(!agent);
      setPk(key);
      setSt(load(key));
    } catch (e: any) {
      setErr(
        e?.message?.includes('User rejected')
          ? 'Signature cancelled.'
          : 'Could not sign in: ' + (e?.message || e),
      );
    }
  }
  function logout() {
    if (preview) {
      location.assign('/app');
      return;
    }
    try {
      localStorage.removeItem('selene:last');
    } catch {}
    if (uid) {
      fetch('/api/auth/privy', { method: 'DELETE' }).catch(() => {});
      auth?.logout().catch(() => {});
    }
    setUid(null);
    setAgent(null);
    setNeedName(false);
    setPk(null);
    setSt(blank());
  }

  return (
    <>
      <Spotlight />
      {/* Background: colorful waves */}
      <div className="haze-bg" aria-hidden="true">
        <WavePattern
          params={{ amplitude: 0.02, frequency: 2, waveCount: 6, brightness: 0.001, colorSeparation: 0.05 }}
        />
      </div>
      {!pk ? (
        auth ? (
          <AuthScreen
            stage={err ? null : stage || (auth.authenticated && !uid ? 'verify' : null)}
            busy={busy}
            err={err}
            codeSent={codeSent}
            onGoogle={() => act('google', auth.google)}
            onX={() => act('twitter', auth.x)}
            onWallet={() => act('wallet', auth.wallet)}
            onEmail={(e) => act('email', () => auth.sendEmail(e))}
            onCode={(c) => act('code', () => auth.code(c))}
            onDemo={() => {
              setPk('demo');
              setSt(load('demo'));
            }}
            brand={NAME}
          />
        ) : (
          <Connect
            onConnect={connect}
            onDemo={() => {
              setPk('demo');
              setSt(load('demo'));
            }}
            err={err}
          />
        )
      ) : (
        <Dashboard
          key={pk}
          onXP={(xp) => setAgent((a) => (a ? { ...a, xp } : a))}
          pk={pk}
          st={st}
          setSt={setSt}
          onLogout={logout}
          agent={agent}
          onSaveAgent={saveAgent}
          demo={!(uid && cloud)}
          wallet={
            uid && pk !== uid
              ? {
                  address: pk,
                  embedded: embeddedOf(auth?.user) === pk,
                  onExport: () => auth?.exportWallet(pk),
                }
              : null
          }
        />
      )}
      {pk && needName && <NameAgent onSave={(n) => saveAgent({ name: n })} />}
      {pk && !needName && ob === 'quiz' && (
        <Quiz
          onDone={(a) => {
            setQa(a);
            setOb('advice');
          }}
          onSkip={() => setOb('tour')}
        />
      )}
      {pk && !needName && ob === 'advice' && (
        <Advice
          title="Your starting profile"
          sub="From your answers. Accept what fits, decline the rest."
          tips={quizTips(qa)}
          onApply={(patch, on) =>
            setSt((x: State) => ({ ...x, s: { ...x.s, ...patch }, paused: on ? false : x.paused }))
          }
          onClose={() => setOb('tour')}
        />
      )}
      {pk && !needName && ob === 'tour' && (
        <Tour
          onClose={() => {
            setOb(null);
            closeIntro();
          }}
        />
      )}
    </>
  );
}

function VoiceBtn() {
  const [on, setOn] = useState(false);
  const [talk, setTalk] = useState(false);
  useEffect(() => {
    setOn(voiceOn());
    startVoice();
    const f = (e: any) => setTalk(!!e.detail);
    window.addEventListener('voice:speak', f);
    return () => window.removeEventListener('voice:speak', f);
  }, []);
  return (
    <button
      className={'voice' + (on ? ' on' : '') + (talk ? ' talk' : '')}
      aria-pressed={on}
      title={on ? 'Mute Selene' : 'Let Selene speak'}
      onClick={() => {
        setVoice(!on);
        setOn(!on);
      }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      >
        <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />
      </svg>
    </button>
  );
}
function Connect({
  onConnect,
  onLogin,
  busy,
  onDemo,
  err,
}: {
  onConnect: () => void;
  onLogin?: () => void;
  busy?: boolean;
  onDemo: () => void;
  err: string;
}) {
  return (
    <main className="connect">
      <div className="c-brain">
        <Brain on={DEF_ON} coreName={NAME} />
      </div>
      <div className="c-box">
        <a className="mark brand" href="/">
          {NAME}
        </a>
        <h1>Cabinet</h1>
        <p>
          Explore live Solana markets, test strategies in Genesis Lab and track your agent’s evolution. All
          trades are simulated.
        </p>
        <div className="row">
          {onLogin ? (
            <button className="cta" onClick={onLogin} disabled={busy}>
              <i className="glint" />
              {busy ? 'Opening your cabinet…' : 'Sign in with Google, X or wallet'}
            </button>
          ) : (
            <button className="cta" onClick={onConnect}>
              <i className="glint" />
              Connect Phantom
            </button>
          )}
          <button className="ghost" onClick={onDemo}>
            Try the demo without a wallet
          </button>
        </div>
        {err && <p className="err">{err}</p>}
        <p className="fine">
          Sign in with Google, X or a Solana wallet. A wallet is created for you if you have none. No funds
          move. Trading is paper for now: real prices, no real money. Token data by CoinGecko API. SOL/USDC by
          Binance.
        </p>
      </div>
    </main>
  );
}
function Dashboard({
  onXP,
  pk,
  st,
  setSt,
  onLogout,
  agent,
  onSaveAgent,
  demo,
  wallet,
}: {
  onXP: (xp: number) => void;
  pk: string;
  st: State;
  setSt: (f: any) => void;
  onLogout: () => void;
  agent: AgentRow | null;
  onSaveAgent: (p: { name?: string; skin?: string }) => Promise<string | void>;
  demo: boolean;
  wallet?: WalletInfo | null;
}) {
  const s = st.s;
  const [profile, setProfile] = useState<any>(null);
  const [practice, setPractice] = useState(pk === 'demo');
  const [tab, setTab] = useState<'trade' | 'agent' | 'board'>(() => {
    const value = new URLSearchParams(location.search).get('tab');
    return value === 'agent' || value === 'board' ? value : 'trade';
  });
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get('preview') === '1') {
      url.searchParams.set('tab', tab);
      history.replaceState(history.state, '', url);
    }
    window.scrollTo(0, 0);
  }, [tab]);
  const stRef = useRef(st);
  stRef.current = st;
  const solRef = useRef(0);
  const upd = (f: (x: State) => State) => setSt((x: State) => f(x));
  const log = (x: State, who: Jr['who'], text: string, c = '') => ({
    ...x,
    jr: [{ t: Date.now(), who, c, text }, ...x.jr].slice(0, 80),
  });

  const [solUsd, setUsd] = useState(0);
  useEffect(() => {
    let alive = true;
    live.start();
    async function spot() {
      try {
        const j = await fetch('/api/spot').then((r) => r.json());
        if (alive && j.price > 0) {
          solRef.current = live.solUsd = j.price;
          setUsd(j.price);
        }
      } catch {}
    }
    spot();
    const timer = setInterval(spot, 30000);
    const mark = setInterval(() => {
      live.keep = new Set(stRef.current.pos.map((p) => p.mint));
      live.gc();
      for (const t of live.toks.values()) {
        const pair = pairOf(t, live.solUsd);
        live.verdict.set(t.mint, {
          tone: pair.pass && pair.score >= 60 ? 'ok' : pair.pass ? 'wait' : 'bad',
          text: pair.why,
        });
      }
      if (!stRef.current.pos.length) return;
      upd((x) => {
        let next = x;
        for (const pos of x.pos) {
          const t = live.toks.get(pos.mint);
          if (!t || !t.pu || Date.now() - t.last > 30000) continue;
          const r = t.pu / pos.entry;
          const p = { ...pos, px: t.pu, max: Math.max(pos.max, r) };
          next = { ...next, pos: next.pos.map((q) => (q.mint === p.mint ? p : q)) };
          if (p.hold || x.paused) continue;
          if (
            r <= 1 - x.s.stop / 100 ||
            r <= p.max * (1 - x.s.trail / 100) ||
            Date.now() - p.t0 >= x.s.holdMinutes * 60000
          )
            next = close(next, p.pool, 100, 'risk exit');
          else if (!p.be && r >= x.s.l1x) next = close(next, p.pool, x.s.l1p, 'take profit');
        }
        return next;
      });
    }, 2000);
    return () => {
      alive = false;
      clearInterval(timer);
      clearInterval(mark);
    };
  }, []);
  const [selMint, setSelMint] = useState<string | null>(null);
  const lastSpoken = useRef(st.jr[0]?.t || 0);
  useEffect(() => {
    const item = st.jr[0];
    if (item && item.t > lastSpoken.current) {
      lastSpoken.current = item.t;
      voiceFromLog(item.text, item.c);
    }
  }, [st.jr]);
  const total = st.real + st.pos.reduce((sum, p) => sum + p.size * (p.px / p.entry - 1), 0);
  function close(x: State, pool: string, pct: number, reason: string) {
    if (!(pct > 0 && pct <= 100)) return x;
    const p0 = x.pos.find((p) => p.pool === pool);
    if (!p0) return x;
    const p = { ...p0 },
      r = p.entry ? p.px / p.entry : 1,
      part = pct >= 100 ? p.size : (p.size * pct) / 100,
      g = part * (r * (1 - p.impact) - 1);
    let n: State = { ...x, real: x.real + g };
    p.size -= part;
    p.got = (p.got || 0) + g;
    if (!p.be) p.be = true;
    if (p.size <= 1e-9) {
      n.pos = x.pos.filter((q) => q.pool !== pool);
      n.closed = [
        {
          sym: p.sym,
          mint: p.mint,
          by: p.by,
          pnl: p.got,
          why: reason,
          t: Date.now(),
          t0: p.t0,
          size: p.full,
          maxX: p.max,
          exitX: r,
        },
        ...x.closed,
      ];
    } else n.pos = x.pos.map((q) => (q.pool === pool ? p : q));
    n = log(
      n,
      'core',
      `Sold ${pct}% of ${p.sym} · ${reason} at ${fmt(r, 2)}x: ${sol(g)}`,
      g >= 0 ? 'ok' : 'bad',
    );
    return n;
  }

  function sellPart(pool: string, pct: number) {
    upd((x) => {
      const p = x.pos.find((p) => p.pool === pool);
      const t = p && live.toks.get(p.mint);
      if (!t?.pu || Date.now() - t.last > 30000)
        return log(x, 'core', 'No fresh quote for this position', 'warn');
      return close(
        { ...x, pos: x.pos.map((pos) => (pos === p ? { ...pos, px: t.pu } : pos)) },
        pool,
        pct,
        'manual',
      );
    });
  }
  const [ask, setAsk] = useState(false),
    [adv, setAdv] = useState<{ tips: Tip[]; who: string } | null>(null);
  const [quick, setQuickV] = useState(s.size);
  useEffect(() => {
    try {
      const q = +(localStorage.getItem('selene:quick') || '');
      if (q > 0) setQuickV(q);
    } catch {}
  }, []);
  const setQuick = (v: number) => {
    setQuickV(v);
    try {
      localStorage.setItem('selene:quick', String(v));
    } catch {}
  };
  function buyNow(mint: string, size: number) {
    const t = live.toks.get(mint),
      usd = solRef.current || live.solUsd;
    if (!t || !t.pu || Date.now() - t.last > 30000 || !usd || !(size > 0) || !Number.isFinite(size)) {
      upd((x) => log(x, 'core', 'Order rejected. Check size and wait for a fresh price.', 'bad'));
      return;
    }
    if (!freshPair(t.mig ?? t.born, Date.now()) || t.custom) {
      upd((x) => log(x, "core", "Entry closed. Only SOL pairs in their first hour qualify.", "bad"));
      return;
    }
    const p = pairOf(t, usd);
    live.keep.add(mint);
    const pf = tradeProfile(),
      fee = pf.prio + pf.tip + size * 0.01,
      imp = p.liq ? Math.min(0.5, (size * usd) / p.liq) : 0.01,
      hold = !autoExit();
    if (imp * 100 > pf.slip) {
      upd((x) =>
        log(
          x,
          'core',
          `${t.sym}: price impact ${(imp * 100).toFixed(1)}% is above your slippage ${pf.slip}%, not bought`,
          'bad',
        ),
      );
      return;
    }
    upd((x) => {
      const ex = x.pos.find((q) => q.mint === mint);
      const today = new Date().toISOString().slice(0, 10);
      const pnl = x.closed
        .filter((c) => new Date(c.t).toISOString().startsWith(today))
        .reduce((a, c) => a + c.pnl, 0);
      if (pnl <= -x.s.dayLoss || x.pos.reduce((a, p) => a + p.size, 0) + size > x.s.budget)
        return log(x, 'core', 'Daily loss or position budget reached', 'warn');
      if (!ex && x.pos.length >= x.s.maxPos) return log(x, 'core', 'Position limit reached', 'warn');
      if (ex) {
        const tok = ex.size / ex.entry + size / (p.priceUsd * (1 + imp / 2)),
          ns = ex.size + size;
        return log(
          {
            ...x,
            real: x.real - fee,
            pos: x.pos.map((q) =>
              q.mint === mint
                ? { ...q, size: ns, got: q.got - fee, full: q.full + size, entry: ns / tok }
                : q,
            ),
          },
          'core',
          `Added ${fmt(size, 2)} SOL to ${t.sym} at ${k$(p.mcap)} market cap`,
          'ok',
        );
      }
      const pos: Pos = {
        hold,
        pool: p.pool,
        mint,
        sym: t.sym,
        by: 'manual' as any,
        dev: t.dev,
        entry: p.priceUsd * (1 + imp / 2),
        px: p.priceUsd,
        max: 1,
        size,
        full: size,
        impact: imp / 2,
        t0: Date.now(),
        steps: [false, false, false],
        be: false,
        liq0: p.liq,
        liq: p.liq,
        hist: [1],
        note: [],
        got: -fee,
      };
      return log(
        { ...x, real: x.real - fee, pos: [...x.pos, pos] },
        'core',
        `Bought ${t.sym} for ${fmt(size, 2)} SOL at ${k$(p.mcap)} market cap · fee ${fee.toFixed(4)} SOL${hold ? ' · auto exits off' : ''}`,
        'ok',
      );
    });
  }
  const toggle = (on: boolean) =>
    upd((x) =>
      log(
        { ...x, paused: !on },
        'core',
        on ? 'Paper exits enabled' : 'SELENE paused. Your positions stay open.',
        on ? 'ok' : 'warn',
      ),
    );
  const posOf = selMint ? st.pos.find((p) => p.mint === selMint) || null : null;
  const xp = agent?.xp || 0,
    lv = levelOf(xp);
  const applyPatch = (patch: Record<string, number>, on?: boolean) =>
    upd((x) =>
      log(
        { ...x, s: { ...x.s, ...patch }, paused: on ? false : x.paused },
        'core',
        `Settings updated${on ? ', SELENE is on' : ''}`,
        'ok',
      ),
    );
  return (
    <main className="dash pro">
      <header className="tx-top">
        <a className="tx-logo brand" href="/">
          {NAME}
        </a>
        <nav className="tx-nav" aria-label="Sections">
          <a href="/">Overview</a>
          {(
            [
              ['trade', 'Trading'],
              ['agent', 'Genesis Lab'],
              ['board', 'Leaders'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </nav>
        <span className="sp" />
        <VoiceBtn />
        {tab === 'trade' && !practice && (
          <>
            <span className="tx-stat">
              <i className={live.up ? '' : 'off'} />
              {live.up ? 'Live' : 'Connecting'}
            </span>
            {solUsd > 0 && (
              <span className="tx-stat">
                <span className="tx-sol xs" />
                <b>${fmt(solUsd, 2)}</b>
              </span>
            )}
          </>
        )}
        <div className="tx-lv" title={`${fmt(xp)} XP · Genesis Lab runs give XP`}>
          <span className="tx-ring" style={{ ['--p' as any]: `${(lv.into / lv.span) * 100}%` }}>
            <b>{lv.level}</b>
          </span>
          <div>
            <b>Level {lv.level}</b>
            <small>
              {fmt(lv.into)} / {fmt(lv.span)} XP
            </small>
          </div>
        </div>
        {tab === 'trade' && !practice && (
          <>
            <span className="tx-pill">
              <span className="m">PnL</span>
              <b className={total >= 0 ? 'up' : 'dn'}>{sol(total)}</b>
            </span>
            <button className="tx-pill" onClick={() => toggle(st.paused)} aria-pressed={!st.paused}>
              <span className="tx-orb" />
              Exits
              <span className={'tx-sw xs' + (st.paused ? '' : ' on')}>
                <i />
              </span>
            </button>
          </>
        )}
        <button className="tx-pill acc" data-tour="ask" onClick={() => setAsk(true)}>
          Ask Selene <img src="/selene.jpg" alt="" width="24" height="24" />
        </button>
        <button
          className="tx-icon"
          onClick={() => dispatchEvent(new Event('selene:intro'))}
          title="Guide"
          aria-label="Guide"
        >
          ?
        </button>
        <button
          className="tx-icon"
          onClick={onLogout}
          title={pk === 'demo' ? 'Exit demo' : 'Sign out'}
          aria-label={pk === 'demo' ? 'Exit demo' : 'Sign out'}
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
          </svg>
        </button>
      </header>
      {tab === 'trade' ? (
        <>
          <div className="modebar">
            <button aria-pressed={practice} onClick={() => setPractice(true)}>
              Archive · Paper
            </button>
            <button aria-pressed={!practice} onClick={() => setPractice(false)}>
              Live feed · Paper
            </button>
          </div>
          <div hidden={!practice}>{practice && <Practice />}</div>
          {!practice && (
            <div className="tx-grid" key="t">
              <Feed
                sel={selMint}
                onPick={setSelMint}
                held={st.pos.map((p) => p.mint)}
                quick={quick}
                onQuick={setQuick}
                onBuy={buyNow}
              />
              <TxChart mint={selMint} entry={posOf?.entry} />
              <TradePanel
                mint={selMint}
                pos={posOf}
                settings={s}
                paused={st.paused}
                onBuy={buyNow}
                onSell={sellPart}
                onToggle={toggle}
                onEdit={() => setTab('agent')}
              >
                <Bubbles mint={selMint} />
              </TradePanel>
            </div>
          )}
        </>
      ) : tab === 'agent' ? (
        <div className="tx-agent reveal" key="lab">
          <Genesis demo={demo} onXP={onXP} profile={profile} />
          {agent && <Agent agent={agent} demo={demo} wallet={wallet} onSave={onSaveAgent} />}
          <Profile
            onProfile={setProfile}
            st={st}
            pk={pk}
            solUsd={solUsd}
            onTrade={() => setTab('trade')}
            onApply={(v) => {
              if (v.size > 0) setQuick(v.size);
              upd((x) => log({ ...x, s: { ...x.s, ...v } }, 'core', 'Settings updated'));
            }}
            onToggle={toggle}
            onAdvice={(tips, who) => setAdv({ tips, who })}
          />
        </div>
      ) : (
        <div className="reveal tx-board" key="b">
          <Leaderboard me={agent?.name} />
        </div>
      )}
      <p className="disc">
        Simulated orders only. Archive prices are historical. Live quotes depend on the feed. Meme coins are
        extremely risky. Not financial advice. Token data by CoinGecko API. SOL/USDC by Binance. Charts by
        TradingView.
      </p>

      {adv && (
        <Advice
          title={
            adv.who && adv.who !== pk
              ? `Trade like ${adv.who.slice(0, 4)}…${adv.who.slice(-4)}`
              : 'What SELENE would change'
          }
          sub="Accept what fits you, decline the rest."
          tips={adv.tips}
          onApply={applyPatch}
          onClose={() => setAdv(null)}
        />
      )}
      <AskChat
        demo={demo}
        open={ask}
        onClose={() => setAsk(false)}
        onAdvice={(tips, who) => setAdv({ tips, who })}
      />
      <Toasts jr={st.jr} />
    </main>
  );
}
