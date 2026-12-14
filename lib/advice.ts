import { tiny } from './xp';
const sol = (v: number, d = 3) => `${v >= 0 ? '+' : '−'}${tiny(v, d)}`;
// What SELENE would change, from a wallet's trading style (/api/style) and the current settings
export function advice(ts: any, s: any): { title: string; text: string; patch?: any }[] {
  if (!ts || !ts.closed) return [];
  const out: { title: string; text: string; patch?: any }[] = [], p = (x: number) => Math.round(Math.abs(x - 1) * 100);
  const w = ts.winX?.med, l = ts.loseX?.med;
  if (w != null && l != null && 1 - l > w - 1) { const stop = Math.max(8, Math.min(25, p(w))); out.push({ title: `Cut losers at −${stop}%`, text: `Your typical loss is −${p(l)}%, bigger than your typical win (+${p(w)}%). With a stop at −${stop}% one winner pays for one loser.`, patch: { stop } }); }
  if (w != null && w < 1.3) out.push({ title: 'Let winners run a little longer', text: `You usually close a winner at +${p(w)}%. Selling ${s.l1p}% at +30% and trailing the rest ${s.trail}% from the high keeps the early profit and leaves room for a bigger move.`, patch: { l1x: 1.3 } });
  if (ts.winRate != null && ts.winRate < .4) out.push({ title: 'Fewer, cleaner entries', text: `Only ${Math.round(ts.winRate * 100)}% of your trades win. Selene can be pickier about which coins are alive before she enters.`, patch: { liveMin: Math.min(75, (s.liveMin || 55) + 8) } });
  if (ts.ageMin?.med != null && ts.ageMin.med > 3) out.push({ title: 'Get in earlier', text: `You enter coins at about ${Math.round(ts.ageMin.med)} min old. Most of the move on fresh pump.fun coins happens in the first minutes.`, patch: { entryMaxMin: 2 } });
  if (ts.holdMin?.med != null && ts.holdMin.med > 15) out.push({ title: 'Do not sit in dead coins', text: `You hold for about ${Math.round(ts.holdMin.med)} min. If nothing happens, Selene leaves after ${s.holdMinutes} min.` });
  if (ts.pnlSol < 0 && ts.size?.med) { const size = Math.max(.02, +(ts.size.med * .7).toFixed(2)); out.push({ title: 'Smaller size while it is red', text: `The wallet is ${sol(ts.pnlSol)} SOL overall. A smaller trade (${size} SOL) keeps losses cheap while the settings prove themselves.`, patch: { size } }); }
  if (ts.sellsPerCoin > 3) out.push({ title: 'One plan for every exit', text: `You split each coin into about ${Math.round(ts.sellsPerCoin)} sells by hand. Selene does it with a fixed ladder, so no exit depends on mood.` });
  if (!out.length) out.push({ title: 'Your numbers look healthy', text: 'Wins are bigger than losses. Selene keeps your settings as they are.' });
  return out.slice(0, 4);
}
