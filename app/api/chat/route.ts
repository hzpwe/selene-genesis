// Chat with Selene on the home page.
// With ANTHROPIC_API_KEY a language model answers with tools (token check, market now, strategy).
// Without a key the built-in mode works: it checks a token by CA and tells about the market and how she trades.
import { NextResponse } from 'next/server';
import { checkToken } from '@/lib/check';
import { megafilter, newPools, solUsd } from '@/lib/coingecko';
import { isMeme } from '@/lib/selene';
import { advice } from '@/lib/advice';
import { DEF } from '@/app/app/agents';
import { GET as styleGET } from '@/app/api/style/route';
import { GET as evolutionGET } from '@/app/api/genesis/evolution/route';
import { GENE, type Gene } from '@/app/app/genes';
import { MISTAKES } from '@/relay/evolution/darwin.mjs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CA = /[1-9A-HJ-NP-Za-km-z]{32,44}/;
const hits = new Map<string, number[]>();
const money = (v: number) => v >= 1e6 ? `$${(v / 1e6).toFixed(1)} M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)} K` : `$${Math.round(v)}`;

const STRATEGY = 'I learn by evolution. 64 trading genomes compete on new Solana memecoins, and the fittest one trades a paper account. Every losing trade gets a named mistake, such as buying the top or giving back a winner, and that mistake changes the genes behind it. I keep a change only if it also wins on newer coins. Open Genesis Lab to see my current genome.';

function card(v: any) {
  if (!v) return null;
  return { sym: v.sym, name: v.name, mint: v.mint, pool: v.pool, pass: v.pass, why: v.why, score: v.score, liq: v.liq, mcap: v.mcap || v.fdv, ageMin: v.ageMin, priceUsd: v.priceUsd, pc1: v.pc1, buyers1: v.buyers1,
    checks: v.checks.map((c: any) => ({ k: c.k, ok: c.ok, v: c.v })) };
}
function verdictText(v: any) {
  if (!v) return 'I couldn’t find a pool for this address on CoinGecko. Check the CA: it must be a Solana token address.';
  const bad = v.checks.filter((c: any) => c.ok === false).map((c: any) => `${c.k.toLowerCase()} (${c.v})`);
  const unknown = v.checks.filter((c: any) => c.ok == null).length;
  if (v.pass) return `${v.sym}: clean, score ${v.score} of 100. Liquidity ${money(v.liq)}, market cap ${money(v.mcap || v.fdv)}, in the last hour ${v.buyers1 || '—'} wallets bought.${unknown ? ` For ${unknown} checks there’s no data yet.` : ''} This isn’t advice to buy — it’s what I see right now.`;
  return `${v.sym}: I wouldn’t take it. ${bad.length ? 'Failed: ' + bad.join('; ') + '.' : v.why} Score ${v.score} of 100.`;
}
async function market() {
  const [a, b, sol] = await Promise.all([megafilter('stretch'), newPools(1), solUsd()]);
  const seen = new Set<string>(); const list = [...a, ...b].filter(p => isMeme(p) && !seen.has(p.pool) && seen.add(p.pool));
  const hot = [...list].sort((x, y) => (y.b1 + y.s1) - (x.b1 + x.s1)).slice(0, 3);
  return { count: list.length, sol, hot: hot.map(p => ({ sym: p.sym, mint: p.mint, ageMin: Math.round(p.ageMin), liq: Math.round(p.liq), tx1: p.b1 + p.s1 })) };
}


// A wallet: how it trades (its own pump.fun swaps) and what SELENE would change
async function walletOf(w: string, base: string) {
  try {
    const r = await styleGET(new Request(new URL(`/api/style?w=${w}&pages=3`, base).toString())); const ts: any = await r.json();
    if (!ts?.ok || !ts.closed) return { w, empty: true };
    const pc = (x: number | null) => x == null ? null : Math.round((x - 1) * 100);
    const sec = (m: number | null) => m == null ? null : m < 1 ? `${Math.round(m * 60)}s` : `${m.toFixed(1)}min`;
    return { w, closed: ts.closed, winRatePct: Math.round((ts.winRate || 0) * 100), pnlSol: +(+ts.pnlSol || 0).toFixed(3), sizeSolMedian: ts.size?.med ?? null, holdMedian: sec(ts.holdMin?.med), entryCoinAgeMedian: sec(ts.ageMin?.med),
      entryMcapUsd: { p25: Math.round(ts.mcap?.p25 || 0), med: Math.round(ts.mcap?.med || 0), p75: Math.round(ts.mcap?.p75 || 0) }, typicalWinPct: pc(ts.winX?.med), typicalLossPct: pc(ts.loseX?.med), sellsPerCoin: ts.sellsPerCoin ?? null,
      tips: advice(ts, DEF) };
  } catch { return { w, empty: true }; }
}
// What SELENE's own evolution looks like right now, in words a person understands
async function evolutionBrief() {
  try {
    const s: any = await (await evolutionGET()).json();
    if (s.error) return null;
    const read = (g: any) => Object.fromEntries(Object.entries(g).map(([k, v]) => [GENE[k as Gene]?.name ?? k, GENE[k as Gene]?.show(v as number)]));
    const label = (k: string) => (MISTAKES as any)[k]?.label ?? k;
    if (!s.champion) return { status: 'recording the first coins, no champion genome yet', recorded: s.ready, needed: 18 };
    return { generation: s.generation, coinsStudied: s.studied, lessonsKept: s.learned, championGenome: read(s.champion.genes), provenOnNewerCoins: s.champion.mode === 'full',
      paperAccount: { startSol: s.account.start, nowSol: s.account.equity, trades: s.account.trades, wins: s.account.wins, inTradeNow: s.account.open.filter((p: any) => p.entry > 0).map((p: any) => p.name) },
      lastTrades: s.account.closed.slice(0, 5).map((t: any) => ({ coin: t.name, netPct: Math.round(t.net * 1000) / 10, exit: t.reason, mistake: t.mistake ? label(t.mistake) : null })),
      costliestMistakes: s.mistakes.slice(0, 3).map((m: any) => ({ mistake: label(m.kind), times: m.count })),
      lastLessons: s.lessons.slice(0, 4).map((l: any) => ({ mistake: label(l.kind), result: l.verdict, changes: l.changes.map((c: any) => `${GENE[c.gene as Gene].name}: ${GENE[c.gene as Gene].show(c.from)} to ${GENE[c.gene as Gene].show(c.to)}`) })) };
  } catch { return null; }
}
const ADDR = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;
async function context(text: string, base: string) {
  const out: any = {}; let card: any = null, wallet: any = null;
  const mk = /рын|сейчас|горяч|market|hot|now|trend|what.?s up|new coins/i.test(text) ? market().catch(() => null) : null;
  const addrs = [...new Set(text.match(ADDR) || [])].slice(0, 2);
  for (const a of addrs) {
    const v = /pump$/.test(a) ? await checkToken(a).catch(() => null) : null;
    if (v) { card = card || card_(v); out.token = card; continue; }
    const w = await walletOf(a, base); if (!w.empty) { wallet = wallet || w; (out.wallets ||= []).push(w); continue; }
    const v2 = await checkToken(a).catch(() => null); if (v2) { card = card || card_(v2); out.token = card; } else (out.unknown ||= []).push(a);
  }
  if (mk) out.market = await mk;
  if (/how do you|you trade|your|learn|mistake|genome|gene|evol|generation|strateg|today|profit|result|геном|учи|ошиб|эволюц|стратег|торгуе|поколен/i.test(text)) { const me = await evolutionBrief(); if (me) out.evolution = me; }
  return { data: out, card, wallet };
}
const card_ = (v: any) => card(v);
const SYSTEM = `You are SELENE, the AI agent inside the SELENE trading terminal on Solana. You explain markets and simulate strategies. You cannot place orders or handle funds.
Who you are: a calm, sharp, confident trader with a glass-like mind. You speak in the first person, briefly (2–6 sentences, or a short list when it helps), in the language the user writes in.
What you know: Solana, pump.fun bonding curves and migration to PumpSwap, Jupiter, memecoin risk (bundles, snipers, dev dumps, clusters of linked wallets, fresh wallets, top-10 concentration), KOL wallets, position sizing, stops, laddered take-profits, trailing stops.
How you work: when DATA is given below, base every number on it and never invent numbers. For a wallet, describe its style (size, hold time, entry age and market cap, win rate, typical win vs loss, result) and say what you would change, referring to the tips. For a token, say whether you would touch it and why.
Trading has simulated SOL orders. You learn by evolution: 64 trading genomes of 13 genes compete on real new Solana memecoins, the fittest one trades a paper account, each losing trade gets a named mistake, and that mistake changes the genes behind it. A change is kept only if it also wins on newer coins. DATA.evolution holds your current genome, trades and lessons; when it says no champion yet, say you are still recording your first coins. Genesis Lab shows all of it live and keeps the old 13 December experiments in an archive. My agent shows a step-by-step replay of decisions and wallet analysis. Trading presets execute simulated buys in SOL and sells in percentages.
Never give financial advice or promise profit; frame things as what you see and what you would do.`;
let okModel = '';
// One request to Gemini. Walks the model list until one answers; every failure is logged, never swallowed.
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'];
async function askGemini(method: string, history: { role: string; content: string }[], data: any) {
  let contents = history.slice(-12).map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] }));
  while (contents.length && contents[0].role !== 'user') contents = contents.slice(1);
  const sys = SYSTEM + (Object.keys(data).length ? `\n\nDATA (live, use it):\n${JSON.stringify(data).slice(0, 12000)}` : '');
  const models = [...new Set([okModel, process.env.GEMINI_MODEL?.trim(), ...MODELS].filter(Boolean) as string[])];
  const until = Date.now() + 40000;
  for (const model of models) {
    // Short thinking keeps the chat fast. A model that rejects the option is asked again without it.
    for (const thinking of [{ thinkingConfig: { thinkingLevel: 'low' } }, {}]) {
      if (Date.now() > until) throw new Error('Gemini timeout');
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:${method}`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY!.trim() },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: { maxOutputTokens: 2048, ...thinking } }),
        signal: AbortSignal.timeout(20000),
      }).catch((e: any) => { console.error('gemini', model, e?.name || 'network error'); return null; });
      if (r?.ok) return { r, model };
      if (r) console.error('gemini', model, r.status, (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 240));
      if (r?.status !== 400) break;
    }
  }
  throw new Error('No Gemini model answered');
}
const answerOf = (j: any) => (j.candidates?.[0]?.content?.parts || []).filter((p: any) => !p.thought).map((p: any) => p.text || '').join('');
// Streams Gemini's answer as it is written: calls onText for every piece. Returns the full text.
async function geminiStream(history: { role: string; content: string }[], data: any, onText: (t: string) => void) {
  const { r, model } = await askGemini('streamGenerateContent?alt=sse', history, data);
  const rd = r.body!.getReader(), dec = new TextDecoder(); let buf = '', full = '';
  while (true) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line.startsWith('data:')) continue;
      try { const t = answerOf(JSON.parse(line.slice(5))); if (t) { full += t; onText(t); } } catch { } } }
  if (!full) throw new Error('Empty Gemini answer');
  okModel = model; return full;
}
async function gemini(history: { role: string; content: string }[], data: any) {
  const { r, model } = await askGemini('generateContent', history, data);
  const text = answerOf(await r.json()).trim();
  if (!text) throw new Error('Empty Gemini answer');
  okModel = model; return text;
}

// Built-in mode without a language model
async function local(text: string, ctx?: any) {
  if (ctx?.wallet) { const w = ctx.wallet; return { text: `${w.w.slice(0, 4)}…${w.w.slice(-4)}: ${w.closed} closed trades, ${w.winRatePct}% winners, result ${w.pnlSol >= 0 ? '+' : ''}${w.pnlSol} SOL. Typical size ${w.sizeSolMedian ?? '—'} SOL, holds ${w.holdMedian ?? '—'}, enters coins at ${w.entryCoinAgeMedian ?? '—'} old and ~$${Math.round((w.entryMcapUsd?.med || 0) / 1000)}K market cap. Typical win ${w.typicalWinPct ?? '—'}%, typical loss ${w.typicalLossPct ?? '—'}%. What I’d change: ${w.tips.map((t: any) => t.title).join('; ')}.`, wallet: w }; }
  if (ctx?.card) return { text: verdictText(ctx.card ? { ...ctx.card, checks: ctx.card.checks } : null), card: ctx.card };
  const m = text.match(CA);
  if (m) { const v = await checkToken(m[0]).catch(() => null); return { text: verdictText(v), card: card(v) }; }
  const t = text.toLowerCase();
  if (/рын|сейчас|нов|что там|горяч|актив|market|hot|now|new|trend|what.?s up/.test(t)) {
    const mk = await market();
    return { text: `Right now I see ${mk.count} fresh meme pairs. SOL $${mk.sol.toFixed(2)}. Most active: ${mk.hot.map(h => `${h.sym} (${h.ageMin} min, ${money(h.liq)}, ${h.tx1} trades per hour)`).join(', ')}. Send me any CA and I’ll break it down.`, hot: mk.hot };
  }
  if (/first hour/.test(t)) return {text: "Open Genesis Lab and choose Replay. Press Reset and step forward with +1 min. I compare what happened after similar candles, including skipped entries. Fresh scans keep up to 2,000 outcomes in this browser while the lab is open."};
  if (/как|стратег|торгу|прода|вход|выход|стоп|лесен|how|strateg|trade|sell|entry|exit|stop|ladder/.test(t)) return { text: STRATEGY };
  if (/кто ты|ты кто|привет|hello|hi\b|hey|who are you|здрав/.test(t)) return { text: 'I’m Selene, an AI that watches new Solana meme pairs. Send me a token address (CA) and I’ll tell you if it’s alive or junk. Or ask what’s on the market now and how I trade.' };
  return { text: 'Send me a token address (CA) and I’ll check it on CoinGecko: liquidity, real traders, bundle, developer, rights. I can also tell you what’s on the market now and how I trade.' };
}

// Language model mode: Anthropic Messages API with tools
const TOOLS = [
  { name: 'check_token', description: 'Check a Solana token by address (CA): liquidity, real traders, bundle, developer, rights, trap, overall score.', input_schema: { type: 'object', properties: { ca: { type: 'string' } }, required: ['ca'] } },
  { name: 'market_now', description: 'Fresh Solana meme pairs right now: how many, the most active, the SOL price.', input_schema: { type: 'object', properties: {} } },
];
async function llm(history: { role: string; content: string }[]) {
  const key = process.env.ANTHROPIC_API_KEY!, model = process.env.CHAT_MODEL || 'claude-haiku-5-5';
  const system = `You are Selene, an AI trader of fresh Solana meme pairs. Answer in English, briefly (2–5 sentences), calm and confident, in the first person. Take data only from the tools, never make anything up. Don’t give financial advice or promise profit: say what you see. How you trade: ${STRATEGY}`;
  const msgs: any[] = history.slice(-12).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }));
  let lastCard: any = null, hot: any = null;
  for (let i = 0; i < 4; i++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 600, system, tools: TOOLS, messages: msgs }) });
    if (!r.ok) throw new Error('LLM ' + r.status);
    const j = await r.json();
    msgs.push({ role: 'assistant', content: j.content });
    const uses = (j.content || []).filter((c: any) => c.type === 'tool_use');
    if (!uses.length) return { text: (j.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n').trim(), card: lastCard, hot };
    const results = await Promise.all(uses.map(async (u: any) => {
      let out: any;
      try {
        if (u.name === 'check_token') { const v = await checkToken(String(u.input?.ca || '').match(CA)?.[0] || ''); lastCard = card(v); out = lastCard || { error: 'pool not found' }; }
        else { const mk = await market(); hot = mk.hot; out = mk; }
      } catch (e: any) { out = { error: String(e?.message || e) }; }
      return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out) };
    }));
    msgs.push({ role: 'user', content: results });
  }
  return { text: 'I need a bit more time — ask me again.', card: lastCard, hot };
}

export async function POST(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim(), now = Date.now();
  const h = (hits.get(ip) || []).filter(t => now - t < 60_000); h.push(now); hits.set(ip, h);
  if (h.length > 12) return NextResponse.json({ text: 'Too many questions in a minute. Give me a few seconds.' }, { status: 429 });
  try {
    const body = await req.json();
    const history = (Array.isArray(body.messages) ? body.messages : []).filter((m: any) => m && typeof m.content === 'string').map((m: any) => ({ role: m.role, content: m.content.slice(0, 800) }));
    const lastUser = [...history].reverse().find((m: any) => m.role === 'user');
    if (!lastUser) return NextResponse.json({ text: 'Ask me something or send a token CA.' });
    // Streaming: one JSON object per line — status, then meta (cards), then text pieces, then done
    if (body.stream) {
      const enc = new TextEncoder();
      const rs = new ReadableStream({ async start(c) {
        const put = (o: any) => c.enqueue(enc.encode(JSON.stringify(o) + '\n'));
        try {
          const a = lastUser.content.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/);
          put({ t: 'status', s: a ? (/pump$/.test(a[0]) ? 'Checking the token on-chain' : 'Reading the wallet’s trades') : 'Thinking' });
          const ctx = await context(lastUser.content, req.url);
          put({ t: 'meta', card: ctx.card, wallet: ctx.wallet });
          let sent = false;
          if (process.env.GEMINI_API_KEY) { try { await geminiStream(history, ctx.data, t => { sent = true; put({ t: 'text', d: t }); }); put({ t: 'done', mode: 'llm' }); c.close(); return; } catch { } }
          if (!sent) { const o: any = await local(lastUser.content, ctx); put({ t: 'meta', card: o.card || ctx.card, wallet: o.wallet || ctx.wallet, hot: o.hot }); put({ t: 'text', d: o.text }); }
          put({ t: 'done', mode: 'local' });
        } catch { put({ t: 'text', d: 'Something went wrong. Try again.' }); put({ t: 'done' }); }
        c.close();
      } });
      return new Response(rs, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
    }
    const ctx = await context(lastUser.content, req.url);
    let out: any, mode = 'local';
    if (process.env.GEMINI_API_KEY) { try { out = { text: await gemini(history, ctx.data), card: ctx.card, wallet: ctx.wallet }; mode = 'llm'; } catch { out = null; } }
    if (!out && process.env.ANTHROPIC_API_KEY) { try { out = { ...(await llm(history)), wallet: ctx.wallet }; mode = 'llm'; } catch { out = null; } }
    if (!out) out = await local(lastUser.content, ctx);
    return NextResponse.json({ ...out, mode });
  } catch (e: any) {
    return NextResponse.json({ text: 'Something went wrong. Try again.' }, { status: 500 });
  }
}
