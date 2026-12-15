# SELENE

**An AI agent that learns to trade new Solana memecoins by evolution.**

[Open SELENE](https://selene-mu.vercel.app/) · [Genesis Lab](https://selene-mu.vercel.app/app?preview=1&tab=agent) · [Terminal](https://selene-mu.vercel.app/app?preview=1&tab=trade) · [Public training log](https://github.com/hzpwe/selene-observer)

No wallet or account is needed. Accounts are switched off for now, so everyone gets the full demo.

![Genesis Lab](docs/screenshots/genesis.jpg)

64 trading genomes compete on live pump.fun coins around the clock. The fittest one trades a paper account. Every losing trade gets a named mistake, and that mistake rewrites the genes behind it. A change survives only if it also wins on newer coins.

| Screen | What it does |
|---|---|
| **Genesis Lab** | The champion's 13 genes as a living helix, the family tree of every generation, what each mistake changed, open and closed paper trades |
| **Trading** | A live terminal: new, final stretch and migrated coins seconds after launch, filters, 1 second candles, trades, holder bubble map with clusters, KOL and developer traces, one click paper orders |
| **My agent** | Level and experience. At level 2 you can take the genome to your own wallet: Selene calls entries and exits, you approve each order on Jupiter or in Phantom. She never holds keys or funds |
| **Leaders** | The 12 fittest genomes alive, tested on the same coins |
| **Ask Selene** | A chat that knows her current genome, trades and lessons, checks any token or wallet |

![Terminal](docs/screenshots/terminal.jpg)

**Levels.** A closed paper trade gives 5 XP, a win 15, a lesson that survives its check 20. Experience alone never opens a level: the last 20 trades together must also end in profit after all costs.

## Live evolution

Selene learns to trade new memecoins by natural selection. The engine is [darwin.mjs](relay/evolution/darwin.mjs), one pass is [evolve.mjs](relay/evolve.mjs), and its state is committed to the [public observer](https://github.com/hzpwe/selene-observer) every few minutes, so the history of the generations can be checked.

1. **Find.** The CoinGecko megafilter returns pump.fun and PumpSwap coins up to ten minutes old with at least $5k market cap and $2k liquidity, busiest first. Tokens that were not launched on pump.fun are dropped.
2. **Record.** Each coin is recorded as one minute candles until it is 32 minutes old. Absurd prices from thin pools are repaired or dropped.
3. **Trade.** A genome has 13 genes: entry window, momentum limits, buyer control, volume, deepest dip, stop, target, share sold at the target, trailing stop and longest hold. An entry fills at the next candle's open. Each side costs 1.5%. When one candle touches both the stop and the target, the stop counts, and it fills below its level.
4. **Name the mistake.** Losing trades, exits that came too early and missed runners get a cause, for example bought the top, gave back a winner, stopped out before the run or caught in a rug.
5. **Change the gene.** Each cause points at specific genes. Six corrected copies of the champion per mistake enter the next generation beside crossovers of the 12 fittest genomes and random newcomers, 64 in total.
6. **Prove it.** Parents are ranked on the older 70% of coins by a lower confidence bound of the average trade. A challenger replaces the champion only if it also beats it on the newest 30%, with at least two trades there.
7. **Trade forward.** The champion's paper account takes only coins and candles that appear after it was chosen. It risks 5% of the account when its edge held on the newer coins and 1% when it did not.

Evolution does not start from zero. The first genome is a fast scalping style measured on 90 real closed trades: entry about 47 seconds after launch, first sale near +16%, losses cut near −27%. It won 47% of the time and still lost money, so it is the baseline to beat. My agent compares both on the same coins. One minute candles cannot reproduce entries in the first seconds, so her entry window starts at one minute.

This is paper trading on past and current candles. Repeated checks on the newer coins can still favour lucky genomes, which is why the forward account is shown separately. Real fills, failed transactions and priority fees can be worse.

## Start locally

Use Node.js 22 or 24, then run the following from the repository root.

```sh
npm ci
npm test
npm run dev
```

Open [Genesis Lab](http://localhost:3000/app?preview=1&tab=agent). No key is needed: without one the app reads the public GeckoTerminal API, which is slower and has tighter limits.

Copy [.env.example](.env.example) to `.env.local` for more. `SELENE_OBSERVER=github` shows the live training state, and `COINGECKO_API_KEY` with `COINGECKO_PLAN=pro` unlocks the megafilter, holders and traders. To train your own agent, set `COINGECKO_API_KEY` and `COINGECKO_PLAN=pro`, keep the app running and repeat `node relay/evolve.mjs`. It writes to `.selene/`.

The public agent runs the same script in [GitHub Actions](https://github.com/hzpwe/selene-observer/actions). It reads candles through the deployed site, so the API key never leaves the server.

## Built from 1 December 2026 for Long Tail

The terminal, the evolution engine, the portrait and the public training log were built for this hackathon. The dated 13 December experiments that came first are kept in the archive at the bottom of Genesis Lab.

## How Solana is used

- Every decision is made on live Solana data: pump.fun bonding curves and PumpSwap pools quoted in SOL, from launch to graduation. Each traded pool is linked, so results can be checked on-chain.
- The terminal reads every swap of a followed pool with its wallet and block. From that it builds the holder bubble map, launch bundles, snipers, and the developer's trades.
- Helius RPC reads the pump.fun bonding curve account for Mayhem mode and cashback flags, a developer's previous launches and wallet balances.
- Wallet analysis rebuilds closed trades of any public wallet from its own swaps.
- At level 2 a user can trade the genome's calls from their own wallet through Jupiter or Phantom. Orders are always approved by the user.

## Configuration

- Set a private random `SESSION_SECRET` of at least 32 characters for signed sessions. Phantom signs a login challenge. Privy uses `NEXT_PUBLIC_PRIVY_APP_ID` and verifies the access token server-side.
- Set `DATABASE_URL` to an isolated PostgreSQL database for authenticated history, XP and ranking. Remote connections require trusted TLS. Without storage the lab offers preview only.
- The existing [relay](relay/README.md) supplies live token trades to the terminal when configured through `NEXT_PUBLIC_RELAY_URL`. PumpPortal launch metadata alone cannot populate a trade chart. SOL/USDC is an approximate USD reference. Manual paper positions use browser storage under a separate versioned key. Earlier local positions are left untouched. Simulated exits require an open terminal and fresh quotes.
- Wallet style analysis depends on the existing Helius and CoinGecko configuration. The chat uses Gemini through `GEMINI_API_KEY`. Without it she answers from built-in replies.

All trades in the public demo are simulated.

## How CoinGecko API is used

Genesis calls the Solana network endpoints for DEX pools, minute OHLCV and new pools through CoinGecko Pro REST for Analyst (set COINGECKO_PLAN=pro and COINGECKO_API_KEY on the server), Demo REST for COINGECKO_PLAN=demo, or public GeckoTerminal without a key. See [the adapter](relay/evolution/dex.mjs) and [experiment design](relay/evolution/README.md). Powered by [CoinGecko API](https://www.coingecko.com/en/api).

The existing terminal and wallet analysis use CoinGecko where configured. Genesis replay is independent of the relay.

**WebSocket** (`wss://stream.coingecko.com/v1`, Analyst plan), in `relay/server.js` and `lib/live.ts`:

| Channel | Use |
|---|---|
| `OnchainNewToken` with `network_ids: ["solana"]`, `event_types: ["launchpad_new", "launchpad_graduated"]` | Reported launches and migrations |
| `OnchainTrade` with `set_pools` / `unset_pools` | Live trades of every followed pool (wallet, side, token amount, USD value, price, block). Up to 8 sockets × 100 pools, shared by all visitors |

**REST** (`lib/coingecko.ts`, `app/api/*`):

| Endpoint | Use |
|---|---|
| `/onchain/pools/megafilter` | The coins the genomes trade: up to ten minutes old, $5k market cap, $2k liquidity, busiest first |
| `/onchain/networks/solana/new_pools`, `/trending_pools`, `/onchain/pools/trending_search` | Market context, trending coins |
| `/onchain/networks/solana/pools/{pool}/trades` | Trade history for a coin pasted by CA, whale trades |
| `/onchain/networks/solana/pools/{pool}/ohlcv/{tf}` | One minute candles in SOL: the training tapes, every paper fill, the charts |
| `/onchain/networks/solana/pools/multi/{pools}` | Batch prices for open positions |
| `/onchain/networks/solana/tokens/{mint}`, `/tokens/multi/{mints}`, `/tokens/{mint}/pools`, `/tokens/{mint}/info` | Token data, pools, authorities, socials |
| `/onchain/networks/solana/tokens/{mint}/top_holders`, `/holders_chart`, `/top_traders` | Holder concentration, holder growth, smart traders |
| `/simple/price?ids=solana` | SOL/USD for P&L |

The wallet profile also uses CoinGecko pool data to date each coin the wallet traded, so entry age and market cap at entry are estimates.

## Wallet analysis

Wallet analysis estimates closed cycles from simple SOL balance changes and a single wallet token transfer. It excludes unmatched partial positions. Limited history, fees, airdrops, transfers, same-second ordering and complex routes can distort or omit results.
