# SELENE Genesis · 2.0

[Open SELENE](https://selene-mu.vercel.app/) · [Genesis Lab](https://selene-mu.vercel.app/app?preview=1&tab=agent) · [My agent](https://selene-mu.vercel.app/app?preview=1&tab=identity)

Explore the first hour of new Solana pools. The public demo opens without a wallet. The preview parameter selects a local demo profile on the production site.

- **Trading → New pairs · SOL** scans Solana pools every minute while visible. CoinGecko Pro supplies onchain pools and closed candles when configured. The signed pool selection expires after the first hour. SOL replay is a separate historical XPAY simulation. No wallet funds are used.

  The manual paper account starts with 1 virtual SOL per browser tab and fills at the next minute close with the displayed fees and slippage limit. Next to it, your own copy of Selene trades another virtual SOL with the current champion genome on the coins the tab can see.
- **Genesis Lab** shows a trading agent that evolves on live memecoins. See [Live evolution](#live-evolution). The dated 13 December experiments stay in the archive at the bottom of the page.
- **My agent → Market memory** reads the [public observer](https://github.com/hzpwe/selene-observer) every 90 seconds while visible. Check the scan timestamp. The worker requests a run every five minutes but updates may be delayed. Reading the report does not trigger a scan or train a model.
- **Leaders** includes a historical comparison of holding periods. Signed-in features, live trade streaming and persistent rankings require additional services listed below.

## Live evolution

Selene learns to trade new memecoins by natural selection. The engine is [darwin.mjs](relay/evolution/darwin.mjs), one pass is [evolve.mjs](relay/evolve.mjs), and every pass is committed to the [public observer](https://github.com/hzpwe/selene-observer), so the history of each generation can be checked.

1. **Find.** The CoinGecko megafilter returns pump.fun and PumpSwap coins up to ten minutes old with at least $5k market cap and $2k liquidity, busiest first. Tokens that were not launched on pump.fun are dropped.
2. **Record.** Each coin is recorded as one minute candles until it is 32 minutes old. Absurd prices from thin pools are repaired or dropped.
3. **Trade.** A genome has 13 genes: entry window, momentum limits, buyer control, volume, deepest dip, stop, target, share sold at the target, trailing stop and longest hold. An entry fills at the next candle's open. Each side costs 1.5%. When one candle touches both the stop and the target, the stop counts, and it fills below its level.
4. **Name the mistake.** Losing trades, exits that came too early and missed runners get a cause, for example bought the top, gave back a winner, stopped out before the run or caught in a rug.
5. **Change the gene.** Each cause points at specific genes. Six corrected copies of the champion per mistake enter the next generation beside crossovers of the 12 fittest genomes and random newcomers, 64 in total.
6. **Prove it.** Parents are ranked on the older 70% of coins by a lower confidence bound of the average trade. A challenger replaces the champion only if it also beats it on the newest 30%.
7. **Trade forward.** The champion's paper account takes only coins and candles that appear after it was chosen. It risks 5% of the account when its edge held on the newer coins and 1% when it did not.

This is paper trading on past and current candles. Repeated checks on the newer coins can still favour lucky genomes, which is why the forward account is shown separately. Real fills, failed transactions and priority fees can be worse.

## Start locally

Use Node.js 22 or 24, then run the following from the repository root.

```sh
npm ci
npm test
npm run dev
```

Open [Genesis Lab](http://localhost:3000/app?preview=1&tab=agent) without a wallet. Choose **Replay · 13 Dec**, reset and step through eight candles. The first seven signals collect evidence or skip. The eighth simulates an entry. Advance five more minutes to inspect the outcome. The 59 [XPAY candles](relay/evolution/snapshots/xpay-sol.json) come from CoinGecko onchain data for [the PumpSwap pool](https://www.geckoterminal.com/solana/pools/CRy5q5VjHXmpZKkNPwnDJ7W4mKnsr2Tmg81iGNGsEXzh) in native SOL. The replay has isolated memory.

**Latest scan** checks the newest Solana pools every minute while the lab is visible. The server reads up to eight pages of new pools until it finds an eligible pair at least four minutes old. It requests candles for one high-volume eligible pool, preferring at least four minutes of age. Missing data or a provider cooldown pauses fresh signals. Closed candles from the first hour feed a small adaptive rule. For each candle direction it compares one-, five- and ten-minute holds using settled outcomes, requiring at least three examples and positive mean after fees. Entry is the next open. Missing minutes invalidate that observation. The last 2,000 outcomes persist in this browser. Samples can overlap and pool selection is retrospective. This is exploratory evidence. Browser collection pauses when the lab is closed.

**Background observations.** On Node 22.12+ run `npm run observe` alongside the app from the repository root, or `npm run observe -- --once` on a schedule. Run one writer per directory. The optional worker uses public GeckoTerminal data by default. It revisits one due pool per pass after 12 minutes and samples one new pool. It stores derived outcomes in `.selene/observer.json` via atomic rename. My agent → Market memory shows the latest scan and mean returns over up to 2,000 overlapping outcomes from the past day. There are no wallet identifiers, chat messages or user trades in this file. Vercel reads the public hzpwe/selene-observer snapshot when available. Set `SELENE_OBSERVER=github` to use that source locally. After 30 minutes without a successful scan the report is marked stale and excluded from live decisions. Local observations and the dated replay still work independently. Fresh shared outcomes are combined with browser observations by pool, time and horizon only for live analysis. The replay never trains on them.

**Trading → SOL replay** starts with 1 simulated SOL. Green amounts buy in one click. Advance one minute, then click a red percentage to sell. The pencil edits the active P1–P3 preset in this browser. The gear opens RPC, slippage and fee settings. Execution checks the next open against your slippage limit and deducts 1% per side plus the configured priority fee and tip. Replay positions last for the browser tab. RPC testing reads a slot only. The streaming terminal requires the relay.

**My agent → Play** steps through XPAY candles. The bars compare completed 1, 5 and 10 minute outcomes after matching candle directions. The live count reads local storage. Replaying a candle does not add to that count.

**Evolution map** is a separate 32-strategy benchmark. Select a node to inspect its validation return and parents. The December 13 benchmark predates the first-hour entry rule and includes older pools. **Test yesterday** requests a new benchmark and falls back to the dated sample if unavailable.

## Built from 1 December 2026 for Long Tail

The existing terminal and portrait are the starting point. Genesis Lab adds a separate research agent that evolves 32 trading rules over eight rounds, compares a candidate against fixed rules on a held-out period and visualizes the genes, test curves and source pools. The opt-in signed-in spot experiments support memory and forward commitments. The DEX replay is retrospective, unranked and never trades.

![SELENE overview](docs/screenshots/overview.jpg)
![Genesis Lab](docs/screenshots/genesis.jpg)

## How Solana is used

Genesis filters for Solana pools quoted in wrapped SOL on PumpSwap and pump.fun. CoinGecko onchain data drives pool selection, the momentum signal, entries, exits and simulated costs. Follow pool addresses below the chart to verify sources. Fresh sessions use SOL prices. The 13 December archive preserves its original USDC conversion and shows a loss. Pool selection is retrospective. No wallet is needed for replay. Phantom authentication and wallet analysis are optional.

## Configuration

- Set a private random `SESSION_SECRET` of at least 32 characters for signed sessions. Phantom signs a login challenge. Privy uses `NEXT_PUBLIC_PRIVY_APP_ID` and verifies the access token server-side.
- Set `DATABASE_URL` to an isolated PostgreSQL database for authenticated history, XP and ranking. Remote connections require trusted TLS. Without storage the lab offers preview only.
- The existing [relay](relay/README.md) supplies live token trades to the terminal when configured through `NEXT_PUBLIC_RELAY_URL`. PumpPortal launch metadata alone cannot populate a trade chart. SOL/USDC is an approximate USD reference. Manual paper positions use browser storage under a separate versioned key. Earlier local positions are left untouched. Simulated exits require an open terminal and fresh quotes.
- Wallet style analysis depends on the existing Helius and CoinGecko configuration. The optional language model and voice integrations retain their existing environment variables. Chat has a built-in fallback. Voice can use browser speech synthesis when recorded audio is unavailable.

All trades in the public demo are simulated.

## How CoinGecko API is used

Genesis calls the Solana network endpoints for DEX pools, minute OHLCV and new pools through CoinGecko Pro REST for Analyst (set COINGECKO_PLAN=pro and COINGECKO_API_KEY on the server), Demo REST for COINGECKO_PLAN=demo, or public GeckoTerminal without a key. See [the adapter](relay/evolution/dex.mjs) and [experiment design](relay/evolution/README.md). Copy [.env.example](.env.example) to .env.local only for optional integrations. Data provided by [CoinGecko](https://www.coingecko.com/en/api).

The existing terminal and wallet analysis use CoinGecko where configured. Genesis replay is independent of the relay.

**WebSocket** (`wss://stream.coingecko.com/v1`, Analyst plan), in `relay/server.js` and `lib/live.ts`:

| Channel | Use |
|---|---|
| `OnchainNewToken` with `network_ids: ["solana"]`, `event_types: ["launchpad_new", "launchpad_graduated"]` | Reported launches and migrations |
| `OnchainTrade` with `set_pools` / `unset_pools` | Live trades of every followed pool (wallet, side, token amount, USD value, price, block). Up to 8 sockets × 100 pools, shared by all visitors |

**REST** (`lib/coingecko.ts`, `app/api/*`):

| Endpoint | Use |
|---|---|
| `/onchain/pools/megafilter` | Fresh Solana pools with filters (fallback discovery, liquidity map) |
| `/onchain/networks/solana/new_pools`, `/trending_pools`, `/onchain/pools/trending_search` | Market context, trending coins |
| `/onchain/networks/solana/pools/{pool}/trades` | Trade history for a coin pasted by CA, whale trades |
| `/onchain/networks/solana/pools/{pool}/ohlcv/{tf}` | Candles for the chart and the token card |
| `/onchain/networks/solana/pools/multi/{pools}` | Batch prices for open positions |
| `/onchain/networks/solana/tokens/{mint}`, `/tokens/multi/{mints}`, `/tokens/{mint}/pools`, `/tokens/{mint}/info` | Token data, pools, authorities, socials |
| `/onchain/networks/solana/tokens/{mint}/top_holders`, `/holders_chart`, `/top_traders` | Holder concentration, holder growth, smart traders |
| `/simple/price?ids=solana` | SOL/USD for P&L |

The wallet profile also uses CoinGecko pool data to date each coin the wallet traded, so entry age and market cap at entry are estimates.

## Archive trading and loss review

Open Trading and choose Older practice sessions. The legacy account starts at 1,000 simulated dollars. XPAY, TENEO and LOOP use sampled four-minute opens within their first hours on 13 December. Orders fill at the displayed sampled price with a 1% fee per side, without depth or slippage. Leaving practice clears the book. This manual simulation is independent of Genesis performance.

Genesis groups training trades by the position of the signal close within its candle, split halfway between the candidate threshold and 1. Each group needs ten observations. It tests excluding the worse negative group on validation and only reports a separate holdout if both scores exist, marks are fresh, score improves and drawdown does not increase. This diagnostic never changes the ranked strategy. The archive rejects the filter. It has no social feed, trader identities or live execution.

Wallet analysis estimates closed cycles from simple SOL balance changes and a single wallet token transfer. It excludes unmatched partial positions. Limited history, fees, airdrops, transfers, same-second ordering and complex routes can distort or omit results.
