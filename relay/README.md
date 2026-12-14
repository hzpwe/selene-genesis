# SELENE relay

One connection to the CoinGecko WebSocket API (`wss://stream.coingecko.com/v1`), shared by every visitor of the site.
The API key lives only here. Visitors get new Solana launchpad tokens and graduations, and live trades of the pools they follow.

Deploy on Render (free): New → Web Service → this repo, Root Directory `relay`, Build `npm install`, Start `node server.js`.
Environment: `COINGECKO_API_KEY` (Analyst plan or above), optional `ALLOWED_ORIGINS` (comma-separated).
Then set `NEXT_PUBLIC_RELAY_URL=wss://<your-service>.onrender.com` on the site.
