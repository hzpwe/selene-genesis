// Private forward reports stay out of chat storage and model requests.
export const tradeQuestion = (q: string) =>
  /(last|latest|последн|почему|объясни|why|explain)/i.test(q) &&
  /(\btrade\b|сделк|вошла|вышла|продала|купила)/i.test(q);
export async function tradeAnswer(q: string, demo: boolean) {
  const ru = /[а-яё]/i.test(q);
  const symbol = q.match(/\b(bonk|pengu|trump|wif)\b/i)?.[1]?.toUpperCase();
  const scope = symbol || /мем|meme/i.test(q) ? 'meme' : 'sol';
  const title = scope === 'sol' ? 'SOL/USDC' : 'Memes/USDC';
  const login = ru
    ? 'Войди в аккаунт, чтобы открыть журнал симуляции.'
    : 'Sign in to access your paper journal.';
  if (demo) return login;
  try {
    const r = await fetch('/api/genesis/forward?scope=' + scope);
    if (r.status === 401) return login;
    if (!r.ok) throw Error();
    const { reports } = await r.json();
    const matches = (t: { symbol: string }) => !symbol || t.symbol === symbol + 'USDC';
    const report = reports.find((day: { journal: { symbol: string }[] }) => day.journal.some(matches));
    if (!report)
      return ru
        ? `В последних отчётах ${symbol ?? title} ещё нет сделок. Проверь Genesis Lab → Forward test.`
        : `No trades in recent ${symbol ?? title} reports. Check Genesis Lab → Forward test.`;
    const t = report.journal.filter(matches).at(-1);
    const reasons: Record<string, string[]> = {
      target: ['цель достигнута', 'target hit'],
      stop: ['сработал стоп', 'stop hit'],
      time: ['истекло время позиции', 'time limit'],
      stale: ['последняя доступная цена, выход не подтверждён', 'last price, exit unconfirmed'],
    };
    const reason = reasons[t.reason][ru ? 0 : 1];
    const at = new Date(t.start * 1000).toISOString().slice(0, 16).replace('T', ' ');
    const flow = (t.flow * 100).toFixed(2) + '% ≥ ' + (report.strategy.minFlow * 100).toFixed(2) + '%';
    const amount = t.pnl.toFixed(3) + ' USDC';
    return ru
      ? `Симуляция · ${t.symbol} · ${at} UTC. Вход по доле покупок ${flow}. Выход — ${reason}. Итог с учётом издержек ${amount}.`
      : `Paper · ${t.symbol} · ${at} UTC. Buy flow ${flow}. Exit · ${reason}. Net after costs ${amount}.`;
  } catch {
    return ru ? 'Журнал временно недоступен.' : 'Paper journal unavailable.';
  }
}
