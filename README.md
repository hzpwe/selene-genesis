# SELENE 2.0 · selene-evolution

SELENE combines a Solana paper terminal, charts, wallet analysis, chat, voice and a personal evolution lab. This branch is under development. The public site may run a different revision.

## Start locally

Use Node.js 22 or 24, then run the following from the repository root.

```sh
npm ci
npm test
npm run dev
```

Open [SELENE](http://localhost:3000/) and select **Evolution map**. Pick a node to inspect its validation return and parents. The chart below compares the selected finalist against a fixed baseline on the test period. The December 13 sample predates the first-hour entry rule. **Check latest pairs** requests fresh data and falls back to the dated sample if unavailable.

Choose **Trading** and **Practice · 13 Dec** to step through the first hour of individual Solana pools. This historical exercise uses dollar quotes. The live paper ticket uses SOL and needs a configured relay.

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

No production deployment or real-money trading is part of this branch.

## How CoinGecko API is used

Genesis calls the Solana network endpoints for DEX pools, minute OHLCV and new pools through CoinGecko Demo REST with a server-side demo key, or public GeckoTerminal without one. See [the adapter](relay/evolution/dex.mjs) and [experiment design](relay/evolution/README.md). Copy [.env.example](.env.example) to .env.local only for optional integrations. Data provided by [CoinGecko](https://www.coingecko.com/en/api).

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

Open Trading in preview mode. The practice account starts at 1,000 simulated dollars. XPAY, BEAT and TENEO have aligned four-minute opens for the last 60 slots of the 13 December archive. Orders fill at the displayed sampled price with a 1% fee per side, without depth or slippage. Leaving practice clears the book. This manual simulation is independent of Genesis performance.

Genesis groups training trades by the position of the signal close within its candle, split halfway between the candidate threshold and 1. Each group needs ten observations. It tests excluding the worse negative group on validation and only reports a separate holdout if both scores exist, marks are fresh, score improves and drawdown does not increase. This diagnostic never changes the ranked strategy. The archive rejects the filter. It has no social feed, trader identities or live execution.

Wallet analysis estimates closed cycles from simple SOL balance changes and a single wallet token transfer. It excludes unmatched partial positions. Limited history, fees, airdrops, transfers, same-second ordering and complex routes can distort or omit results.
