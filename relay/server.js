// SELENE relay: one connection to the CoinGecko WebSocket (the API key stays here), shared by every visitor.
// It streams new Solana launchpad tokens and graduations to everyone, and live trades of the pools each visitor follows.
import http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

const KEY = process.env.COINGECKO_API_KEY;
const PORT = process.env.PORT || 8080;
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://selene-mu.vercel.app,http://localhost:3000').split(',');
const PER_SOCKET = 100; // CoinGecko: 100 pool subscriptions per channel per socket
if (!KEY) console.warn('COINGECKO_API_KEY is not set');

const id = ch => JSON.stringify({ channel: ch });
const send = (ws, o) => { if (ws.readyState === 1) ws.send(typeof o === 'string' ? o : JSON.stringify(o)); };

// ── Upstream sockets to CoinGecko ─────────────────────────
const recent = []; // new tokens of the last 20 minutes, replayed to visitors who connect later
let upNew = null;
const trades = []; // up to 8 trade sockets (CoinGecko Analyst: 10 connections), each with up to 100 pools
const want = new Map(); // pool -> number of visitors following it

function upstream(onOpen, onMsg) {
  const ws = new WebSocket(`wss://stream.coingecko.com/v1?x_cg_pro_api_key=${KEY}`);
  ws.on('open', () => onOpen(ws));
  ws.on('message', raw => { let j; try { j = JSON.parse(raw); } catch { return; } const p = j && j.message && typeof j.message === 'object' ? j.message : j; if (p && p.c) onMsg(p); else if (p && (p.code || p.type)) console.log('cg', JSON.stringify(p).slice(0, 160)); });
  ws.on('close', () => { ws.dead = true; });
  ws.on('error', e => console.log('cg error', e.message));
  return ws;
}

function startNew() {
  upNew = upstream(ws => {
    send(ws, { command: 'subscribe', identifier: id('OnchainNewToken') });
    setTimeout(() => send(ws, { command: 'message', identifier: id('OnchainNewToken'), data: JSON.stringify({ network_ids: ['solana'], event_types: ['launchpad_new', 'launchpad_graduated'], action: 'set_filter' }) }), 500);
  }, p => {
    if (p.n !== 'solana' || !/launchpad_(new|graduated)/.test(p.ty)) return;
    if (!(Number(p.t) > 0)) return;
    const e = { k: 'token', ty: p.ty, mint: p.ta, name: p.tn, sym: p.tsy, pool: p.pa, from: p.fpa, t: (p.t || Date.now() / 1000) * 1000 };
    recent.push(e); while (recent.length && recent[0].t < Date.now() - 20 * 60000) recent.shift(); if (recent.length > 3000) recent.splice(0, 500);
    const s = JSON.stringify(e); for (const c of wss.clients) send(c, s);
  });
  const me = upNew; me.on('close', () => { if (upNew === me) upNew = null; else return; if (wss.clients.size) setTimeout(() => { if (!upNew && wss.clients.size) startNew(); }, 2000); });
}

function tradeSocket() {
  const sock = { pools: new Set(), ws: null, ready: false };
  sock.ws = upstream(ws => { send(ws, { command: 'subscribe', identifier: id('OnchainTrade') }); setTimeout(() => { sock.ready = true; if (sock.pools.size) setPools(sock, [...sock.pools], 'set_pools'); }, 500); }, p => {
    if (p.c !== 'G2' || !p.pa) return;
    const o = { k: 'trade', pool: p.pa, tx: p.tx, w: p.txf, bn: p.bn, buy: p.ty === 'b', to: p.to, toq: p.toq, usd: p.vo, pu: p.pu, t: p.t }, e = JSON.stringify(o);
    for (const c of wss.clients) if (c.pools && c.pools.has(p.pa)) send(c, e);
  });
  sock.ws.on('close', () => { sock.ready = false; setTimeout(() => { const pools = [...sock.pools]; const n = tradeSocket(); trades[trades.indexOf(sock)] = n; pools.forEach(x => n.pools.add(x)); }, 2000); });
  return sock;
}
function setPools(sock, pools, action) { if (!sock.ready || !pools.length) return; send(sock.ws, { command: 'message', identifier: id('OnchainTrade'), data: JSON.stringify({ 'network_id:pool_addresses': pools.map(p => `solana:${p}`), action }) }); }
function follow(pool) {
  want.set(pool, (want.get(pool) || 0) + 1); if (want.get(pool) > 1) return true;
  let sock = trades.find(s => s.pools.size < PER_SOCKET);
  if (!sock) { if (trades.length >= 8) { want.delete(pool); return false; } sock = tradeSocket(); trades.push(sock); }
  sock.pools.add(pool); setPools(sock, [pool], 'set_pools'); return true;
}
function unfollow(pool) {
  const n = (want.get(pool) || 0) - 1; if (n > 0) { want.set(pool, n); return; } want.delete(pool);
  const sock = trades.find(s => s.pools.has(pool)); if (sock) { sock.pools.delete(pool); setPools(sock, [pool], 'unset_pools'); }
}

// ── Visitors ──────────────────────────────────────────────
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' }); res.end(`selene relay: ${wss.clients.size} visitors, ${want.size} pools, ${recent.length} recent tokens`);
});
const wss = new WebSocketServer({ server, maxPayload: 65536, verifyClient: ({ origin }) => !origin || ORIGINS.includes(origin) });
wss.on('connection', ws => {
  if (!upNew) startNew(); // first visitor wakes the stream
  ws.pools = new Set(); ws.alive = true;
  send(ws, { k: 'hello', recent });
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    let j; try { j = JSON.parse(raw); } catch { return; }
    if(!j || (j.follow!=null&&!Array.isArray(j.follow)) || (j.unfollow!=null&&!Array.isArray(j.unfollow)))return;
    for (const p of (j.follow || []).slice(0, 300)) { if (typeof p !== 'string' || ws.pools.has(p) || ws.pools.size >= 400) continue; if (follow(p)) ws.pools.add(p); }
    for (const p of (j.unfollow || [])) if (ws.pools.delete(p)) unfollow(p);
  });
  ws.on('close', () => { for (const p of ws.pools) unfollow(p); ws.pools.clear(); });
});
setInterval(() => { for (const c of wss.clients) { if (!c.alive) { c.terminate(); continue; } c.alive = false; c.ping(); } }, 30000);

// Nobody on the site for a minute: close the CoinGecko stream so no credits are spent
setInterval(() => { if (!wss.clients.size && upNew && !(idleSince > 0)) idleSince = Date.now(); if (wss.clients.size) idleSince = 0; if (idleSince && Date.now() - idleSince > 60000 && upNew) { const u = upNew; upNew = null; idleSince = 0; u.close(); } }, 10000);
let idleSince = 0;
server.listen(PORT, () => console.log('relay on', PORT));
