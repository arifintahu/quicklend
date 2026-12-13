<div align="center">

<img src="docs/images/logo.svg" alt="QuickLend logo" width="96" height="96" />

# QuickLend

**Non-custodial lending for EVM chains: earn interest, borrow against your crypto**

[Run locally](#run-locally) | [Deploy to a testnet](#deploy-to-a-testnet) | [Development](DEVELOPMENT.md) | [Security](SECURITY.md) | [Architecture](CLAUDE.md)

[![CI](https://github.com/arifintahu/quicklend/actions/workflows/ci.yml/badge.svg)](https://github.com/arifintahu/quicklend/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE) ![Status: testnet](https://img.shields.io/badge/status-testnet-orange)

</div>

**QuickLend** is an open source, over-collateralized lending protocol. Supply tokens to a shared
pool and earn interest; borrow other tokens against what you supplied. Prices come from Chainlink,
interest follows how much of each pool is borrowed, and anyone can liquidate an unsafe position for
a bonus. It ships with the contracts, a web app, an indexer API and a landing page, and runs on
your laptop with one command. Ready configs exist for **Base Sepolia** (default),
**Ethereum Sepolia** and **BNB Smart Chain testnet**.

<div align="center">
  <img src="docs/images/dashboard.png" alt="Dashboard in Simple mode: the safety runway says the collateral can lose 86% of its value before liquidation (health factor 7.38), a what-if slider projecting a 60% fall to health factor 2.95, and net worth, borrow room and net APY beside it" width="860" />
</div>

## Why QuickLend?

QuickLend is for you if you are...

- 🏗️ building a DeFi demo for a hackathon or grant and want a working lending market, not a mock
- 📚 learning how Compound/Aave-style lending works, from share math to liquidations
- 🧪 testing a wallet, bot or front end against a real protocol on a local chain or testnet
- 🔒 wanting readable contracts with the audit notes and tests next to the code
- ⚡ tired of wiring contracts, indexer and UI together by hand

## Features

- ✅ Supply and withdraw; qToken shares grow in value as borrowers pay interest
- ✅ Borrow against several collateral assets, limited per asset by loan-to-value (LTV)
- ✅ Risk in plain words: a "safety runway" that says how much value your collateral can lose before liquidation, with a what-if slider
- ✅ Simple and Pro modes: plain language for newcomers, health factor, LTV and liquidation price for everyone else
- ✅ Kinked interest-rate curves per market: cheap below the target utilization, steep above it
- ✅ Liquidations by anyone, 50% close factor (100% below health factor 0.95) and a liquidation bonus
- ✅ Bad debt written off against reserves, then shared across suppliers, never left on the last one out
- ✅ Chainlink prices with staleness, sign and L2-sequencer checks; oracle swaps need 48h notice
- ✅ Supply and borrow caps and a per-market borrow freeze; suppliers can always exit during a pause
- ✅ Event indexer and REST API for history, positions and analytics (Swagger docs)
- ✅ Testnet faucet in the app (fixed amount per token, once a day)
- ✅ One-command local stack with demo positions; one-command testnet deploy with verification
- ✅ Unit, fuzz, invariant and audit regression tests; CI on every pull request

## Technology stack

QuickLend is a [pnpm](https://pnpm.io) workspace orchestrated by [Turborepo](https://turborepo.com).

### Contracts

[Solidity](https://soliditylang.org) 0.8.39 built and tested with [Foundry](https://getfoundry.sh),
on [OpenZeppelin](https://www.openzeppelin.com/contracts) 5 and
[Solady](https://github.com/Vectorized/solady) math, with [Chainlink](https://docs.chain.link/data-feeds)
price feeds. The package also exports typed ABIs and deployment records to the apps.

### Backend

[Node.js](https://nodejs.org) 24 with [Fastify](https://fastify.dev) 5 and TypeBox schemas. An
indexer reads contract events with [viem](https://viem.sh) into [PostgreSQL](https://www.postgresql.org)
through [Drizzle](https://orm.drizzle.team); [Redis](https://redis.io) caches responses.

### Frontend

[Next.js](https://nextjs.org) 16 and [React](https://react.dev) 19 with
[wagmi](https://wagmi.sh), viem and [RainbowKit](https://rainbowkit.com) for wallets,
[TanStack Query](https://tanstack.com/query) and [Tailwind CSS](https://tailwindcss.com) 4; tested
with [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev).

See [CLAUDE.md](CLAUDE.md) for the architecture and coding standards, and [docs/](docs) for specs.

## Run locally

Requirements: Docker with Compose v2, Node.js 22+ with pnpm, and git.

```sh
git clone --recurse-submodules https://github.com/arifintahu/quicklend.git && cd quicklend
pnpm install
pnpm local
```

`pnpm local` starts a local chain (Anvil), deploys the contracts, seeds demo positions, then
starts PostgreSQL, Redis, the API, the web app, the landing page and a block explorer, and waits
until they answer:

| Service | URL |
|---|---|
| Web app | http://localhost:3000 |
| API (Swagger at `/docs`) | http://localhost:3001 |
| Landing page | http://localhost:3002 |
| Block explorer ([Xylem](https://github.com/arifintahu/xylem)) | http://localhost:3003 |
| Local chain RPC | http://localhost:8545 (chain id 31337) |

In your wallet, add that network and import Anvil's first test account
(`0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`, whose key is Anvil's public test key). Never send
real funds to it. Stop with `pnpm local:down`; `pnpm local:e2e` runs the browser tests.

The explorer reads the chain straight from your browser and names QuickLend's contracts from the
deployer's build output, so a transaction shows its decoded call, events and revert reason. The web
app's History page and wallet menu link to it.

## Deploy to a testnet

Requirements: [Foundry](https://getfoundry.sh) and some testnet gas from a public faucet.

```sh
cast wallet import quicklend-deployer --interactive   # the key is stored encrypted, not in the repo
cp packages/contracts/.env.example packages/contracts/.env  # set DEPLOYER_ACCOUNT, ETHERSCAN_API_KEY
pnpm contracts:deploy base-sepolia --dry-run           # simulate first
pnpm contracts:deploy base-sepolia                     # or: sepolia | bsc-testnet
```

This deploys the pool, the Chainlink oracle, interest-rate models and faucet test tokens, seeds
starting liquidity, verifies the contracts, and writes
`packages/contracts/deployments/<chainId>.json`. Commit that file: the apps read contract
addresses and the indexer's start block from it, so they only need the chain id.

Then host the web app (for example on Vercel with root `apps/web`) and the API with a PostgreSQL
database, set the variables below, and run the migrations once with
`pnpm --filter @quicklend/api exec drizzle-kit migrate`.

Risk parameters, caps, rate curves and price feeds per network are in
`packages/contracts/deployments/config/*.json`.

### Web app environment variables

| Variable | Default | Description |
|---|---|---|
| `NEXT_PUBLIC_CHAIN_ID` | `31337` | `84532` Base Sepolia, `11155111` Sepolia, `97` BSC testnet, `31337` local |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | Public URL of the API |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | demo id | Your [Reown](https://cloud.reown.com) project id; set it for any public deployment |
| `NEXT_PUBLIC_RPC_URL` | chain's public RPC | Your own RPC endpoint |
| `NEXT_PUBLIC_CHAIN_NAME` / `NEXT_PUBLIC_BLOCK_EXPLORER_URL` | from the chain | Display overrides |
| `NEXT_PUBLIC_LENDING_POOL_ADDRESS` / `NEXT_PUBLIC_UI_DATA_PROVIDER_ADDRESS` | deployment record | Override the committed addresses |

### API environment variables

| Variable | Default | Description |
|---|---|---|
| `CHAIN_ID` | `31337` | Chain to index, same values as the web app |
| `RPC_URL` | `http://127.0.0.1:8545` | RPC endpoint (use your own provider on testnets) |
| `DATABASE_URL` | local Postgres | `postgresql://user:pass@host:5432/quicklend` |
| `REDIS_URL` | `redis://localhost:6379` | Redis for response caching |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated origins of the web app |
| `CONFIRMATIONS` | `0` local, `3` testnets | Blocks to wait before indexing, so chain reorganizations don't leave bad rows |
| `START_BLOCK` | deployment block | First block to index |
| `INDEXER_POLL_INTERVAL_MS` | `4000` | How often the indexer checks for new blocks |
| `LENDING_POOL_ADDRESS` / `UI_DATA_PROVIDER_ADDRESS` | deployment record | Override the committed addresses |
| `PORT` | `3001` | |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW` | `100` / `60000` | Requests per IP per window (ms) |

## How it works

- **Supply:** you receive qToken shares. Their underlying value grows as borrowers pay interest;
  part of the interest (10%) goes to protocol reserves.
- **Borrow:** limited by each collateral's LTV (USDC 80%, WETH 75%, WBTC 70% by default). Debt
  grows through a borrow index.
- **Withdraw, turn off collateral, transfer qTokens:** only while your account stays within LTV.
- **Liquidation:** below health factor 1, anyone can repay part of your debt and take collateral
  plus a 5% bonus.
- **Interest:** each market has a kinked curve, for example USDC: 0% + up to 4% until 90%
  utilization, then up to +60% more.
- **Admin:** a two-step owner lists markets, sets caps, freezes borrowing, pauses, collects reserves
  and rotates the oracle (48h timelock). While paused, repaying and withdrawing by accounts without
  debt still work. Ownership can't be renounced.

## Security

QuickLend is **not audited by a third party**. Internal reviews, findings and fixes are in
[packages/contracts/SECURITY_AUDIT.md](packages/contracts/SECURITY_AUDIT.md); the latest found no
critical issue and no way for an outside attacker to drain the pool. Report vulnerabilities as
described in [SECURITY.md](SECURITY.md).

### Before mainnet

Acceptable on a testnet, required before real funds:

1. Pool and oracle owned by a `TimelockController` (48h or more) run by a multisig: deploy with
   `OWNER=<timelock>`. With a plain wallet as owner, the owner could list a self-priced asset and
   drain the pool.
2. Per-feed heartbeats and `sequencerUptimeFeed` set on L2s (the testnet configs are loose).
3. Rate curves and caps reviewed per asset.
4. An independent third-party audit.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for the workspace layout, commands and tests.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, and report security
issues privately as described in [SECURITY.md](SECURITY.md).

## License

© QuickLend contributors. Licensed under the [MIT License](LICENSE).
