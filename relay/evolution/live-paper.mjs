// Local paper ledger in SOL. Only live signals may reserve a future fill.
const size = 0.05, fee = 0.01;
export function account() {
  return { cash: 1, order: null, trades: [], last: '', note: 'Scanning new pairs' };
}
export function arm(book, scan, signal, now) {
  if (book.order || !scan?.source || !signal) return book;
  const {source, ticket, bars} = scan;
  const last = bars.at(-1);
  const id = source.pool + ':' + signal.t;
  if (book.last === id) return book;
  const skip = note => ({...book, note});
  if (!ticket || !last || last.t !== signal.t || !(last.price > 0) ||
      now < last.t * 1000 || now - last.t * 1000 >= 120000 ||
      now < source.created || ![1,5,10].includes(signal.minutes))
    return skip('Waiting for a fresh closed candle');
  if (book.cash < size) return skip('Insufficient paper SOL');
  if (signal.count < 3) return skip(source.name + ' · observing · ' + signal.count + '/3 matching samples');
  if (!signal.enter || !(signal.mean > 0)) return skip(source.name + ' · skip · nonpositive average after fees');
  // Never claim an entry at a price known before the decision.
  const entry = Math.floor(now / 60000) * 60 + 60;
  const exit = entry + signal.minutes * 60;
  if (exit * 1000 >= source.created + 3600000) return skip('Too close to the end of the first hour');
  return {...book, last:id, note:'Signal confirmed · waiting for next close',
    order:{source, ticket, entry, exit, reference:last.price, count:signal.count, mean:signal.mean, buy:0}};
}
export function settle(book, scan, now) {
  const x = book.order;
  if (!x || x.source.pool !== scan?.source?.pool || now < x.entry * 1000) return book;
  const price = t => scan.bars.find(b => b.t === t && b.t * 1000 <= Math.min(scan.now, now))?.price;
  const buy = x.buy || price(x.entry);
  const cancel = note => ({...book, order:null, note});
  if (!Number.isFinite(buy) || buy <= 0)
    return now >= (x.entry + 120)*1000 ? cancel('Entry cancelled · missing candle') : book;
  if (buy > x.reference * 1.05) return cancel('Entry cancelled · price rose over 5%');
  const held = x.buy ? book : {...book,cash:book.cash-size,order:{...x,buy},note:'Position open'};
  const sell = price(x.exit);
  if (!Number.isFinite(sell) || sell <= 0) {
    if (now < (x.exit + 120)*1000) return held;
    return {...held,note:'Exit unpriced · no new entries. Reset to start a new session.'};
  }
  for(let t=x.entry; t<=x.exit; t+=60) {
    if (!(price(t)>0)) return {...held,note:'Gap in candle history · settlement paused'};
  }
  const gross = size * (1-fee) / buy * sell;
  if (!Number.isFinite(gross)) return held;
  const proceeds = gross * (1-fee);
  const trade = {name:x.source.name,pool:x.source.pool,entry:x.entry,exit:x.exit,buy,sell,
    fees:(size+gross)*fee, net:proceeds-size};
  return {...held,cash:held.cash+proceeds,order:null,note:'Position closed',
    trades:[trade,...held.trades].slice(0,30)};
}
