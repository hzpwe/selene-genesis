# Genesis Lab

This branch runs retrospective paper experiments on demand. No daemon, scheduler, wallet signer, swaps or deposits are involved. A saved candidate can seed the next day's population regardless of whether it passed the holdout. Nothing promotes it to live execution.

## Spot data and selection

- Public Binance spot candles are quoted directly in USDC. The SOL control uses 1,440 one-minute candles from the last complete UTC day, split into 216 training, 72 validation and 72 test slots.
- The meme basket uses WIF, BONK, PENGU and TRUMP. Each pair requires 864 consecutive five-minute candles across three complete UTC days. Each day has 72 aligned slots across all four pairs. Day one trains, day two validates and day three tests. The next run advances one day. Only the newest day contributes to ranking. Missing pairs or gaps fail the entire request.
- Each slot uses the first candle's taker-buy fraction as a signal, the next open as entry and up to three subsequent closes as exit marks. A zero-volume entry is skipped. A zero-volume exit waits for a new print. An unresolved exit at the horizon uses the last available close and disqualifies the run from ranking and the pass bonus.
- Each qualifying leg receives 5% of the same starting equity per slot. Four simultaneous positions cap simulated exposure at 20%. The engine updates equity and drawdown at slot boundaries. Costs include 20 basis points plus 5 USDC divided by the signal candle's turnover. Turnover below 500 USDC excludes a trade. These approximations ignore intrabar paths, latency, depth and venue-specific order minimums. They do not model execution on Solana DEXs.
- Buy flow ranges from 50–90%, stop from 0.1–1% and target from 0.1–1.5%. Hold limits span one to three bars. The engine converts wallet hold times into bar units before applying the prior.
- The UTC day seeds 32 strategies. The initial population mixes defaults, mutations, the preceding candidate and optional approximate wallet observations. Wallet input is an unverified hint. Only the bounded prior and summary of observations are saved by Genesis. Wallet addresses and transaction lists are excluded from generation records.
- Eight rounds select training elites on the training partition. Validation uses the next 72 slots. Score is log equity minus twice maximum drawdown. The final 72 episodes are excluded from selection. At least 20 trades are required for a score. A paper pass requires positive return, a better score than the default, and at most 15% drawdown.
- A preview is stateless and repeatable. Historical market data is public, so the leaderboard is descriptive, not a blind competition or a forward performance estimate.

## Pump.fun and PumpSwap research

The watchlist displays up to eight pump.fun pools created in the last hour from GeckoTerminal’s recent Solana pools. The daily replay selects three PumpSwap pools and one pump.fun pool by reported recent volume. This selection uses information available after the test period, so even a profitable result is exploratory. DEX runs earn no XP and never enter the leaderboard.

Fresh DEX runs use SOL candles directly and a 0.05 SOL reference order. The legacy 13 December snapshot retains its original conversion into USDC using matching minute prices. No funds move. The signal uses the close’s position within the SOL candle range because the data lacks taker direction. The replay covers 08:00–24:00 UTC in 240 four-minute slots, with 144 for training, 48 for validation and 48 for testing. The assumed round trip costs 2% plus the turnover-based impact estimate. Actual execution can differ.

The first saved daily snapshot and each owner's lineage use genesis_dex_market and genesis_dex_runs. The server reuses stored snapshots before requesting history. A provider throttle can interrupt a fresh run. The demo Run Solana replay button uses a bundled snapshot derived from the same public sources and runs on the server without a history request. This preview never changes saved generations.

## Persistence

Use an isolated PostgreSQL database for this branch. USDC history and rankings use separate market keys in genesis_usdc_market and genesis_usdc_runs. Earlier data remains untouched. Table creation is additive on first database access. A transaction locks the authenticated agent, reads and verifies the record chain, freezes one snapshot per market and UTC day and appends at most one run per owner, market and day. Repeating a saved day returns the existing result. The record digest covers genes, dataset identifier, ancestry and holdout trade count, return and drawdown. Ancillary UI metadata is outside the digest. The history API returns the latest 20 records.

A saved spot run earns 40 XP, plus 20 for passing the holdout. Thin holdouts are marked and excluded from the leaderboard. No training candidate means no saved generation or XP. Existing XP remains. Level n starts at 20 × n × (n − 1) XP. Cosmetic skins cannot alter execution. Ranking sums eligible holdout returns or weights win rate by trade count over the last seven complete UTC days. Old client-reported trade statistics are excluded.

## Checks

From the repository root run `npm test`, `npx tsc --noEmit` and `npm run build`. Unit tests use deterministic fixtures. For a live-data smoke test open `/app`, enter demo, name your agent and select Genesis Lab → Run preview. A failed DEX preview uses the labeled historical archive. Saving requires fresh or previously frozen market data.

For a database smoke test sign in against a disposable database, run twice and reload. Expect one generation and one award for spot, or one generation and zero awards for DEX. A second owner starts with empty history. A later day must link to the previous record. No production credentials are needed.

## Forward testing

Open either spot tab with a signed-in, database-backed agent. Enable **Daily paper evolution** and choose **Sync now**. Daily evolution and community learning are independent opt-ins per market. Each market has its own virtual account starting at 1,000 USDC. The terminal and retrospective DEX replay keep separate state.

On UTC day D, a sync settles outstanding commitments through D−1 in chronological order, runs or reuses the saved generation for D−1 and freezes its genes for D+1. If training produces no candidate, the last available generation can continue. Without any candidate, no plan is created. PostgreSQL rejects late locks. There is no retroactive enrollment. A day locked on Monday for Tuesday settles on Wednesday at the earliest. Pausing stops new commitments and existing ones remain binding. Retries reuse snapshots, generation awards and settlements.

The forward test evaluates every slot of the committed day after the close. It sizes each position at 5% of opening slot equity, uses that amount for the turnover gate and cost estimate, and compounds gains and losses. The gate requires signal turnover at least 100 times the order. The baseline uses the same opening account and its own subsequent equity. The spot pass rules also apply here. Forward settlement has no separate XP or leaderboard award. Prices are candle proxies and do not guarantee fills. The dashboard shows seven recent reports. Ask the chat “Why my last SOL trade?” or “Почему последняя сделка BONK?” to read the latest matching entry locally. The journal and these chat exchanges stay out of remote model context.

## Individual memory and community learning

Each saved spot lineage has its own randomly assigned seed combined with the date. Demo previews retain the date seed. The most recent earlier successful forward strategy can seed four of 32 population slots, independently of sharing. Four more slots can cross the personal prior or parent with the community average. These seeds still have to compete in training and validation.

Community learning requires consent at lock time and through use. The server selects one successful contribution per other consenting agent in the same market in the 30 days before the replay's test day. At least five other accounts are required. The server rounds each mean to one of 21 bounded values. Only four numerical genes enter that calculation. No participant list or individual contribution is returned to the learning agent. This threshold does not guarantee distinct human participants or formal anonymity. Disabling sharing clears contributions and prevents future use. Previously saved descendants remain unchanged.

## Running the daily worker in isolation

Initialize the branch web app against an isolated PostgreSQL database and create an agent. Set GENESIS_DATABASE_URL for the worker to that same test database. From the repository root, run `node relay/evolution/daily.mjs` after the UTC day closes. Schedule that command daily on an existing machine for operation while browsers are closed. The command performs one pass and exits nonzero if any account fails. It never schedules itself, uses a wallet or connects to a model. No hosting or scheduler is provisioned by this branch.

Run `npm test` for offline unit checks. The optional integration check needs `@electric-sql/pglite@0.6.3` available locally. Run `node relay/evolution/check-db.mjs` to exercise six synthetic agents and advance a simulated clock inside the test process. It uses a fresh in-memory database and no network or credentials.
