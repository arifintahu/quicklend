# QuickLend

A non-custodial, over-collateralized lending protocol for EVM chains. Supply ERC-20 tokens to earn
interest (as yield-bearing qToken shares) or borrow against your collateral. Prices come from
Chainlink; risky positions are liquidated by anyone for a bonus.

**Status:** testnet. Ready configs for **Base Sepolia** (default), **Ethereum Sepolia** and
**BNB Smart Chain testnet**. Not audited by a third party: do not deploy with real funds before
the [mainnet checklist](#before-mainnet) is done.

## Monorepo

pnpm workspaces + Turborepo.

| Path | Package | What it is |
|---|---|---|
| `packages/contracts` | `@quicklend/contracts` | Solidity (Foundry): `LendingPool`, `qToken`, `ChainlinkPriceOracle`, `InterestRateModel`, `UiPoolDataProvider`. Also exports typed ABIs and deployment records to the apps. |
| `apps/web` | `@quicklend/web` | Next.js 16 / React 19 dApp (wagmi, viem, RainbowKit) |
| `apps/api` | `@quicklend/api` | Fastify 5 indexer + REST API (PostgreSQL via Drizzle, Redis) |
| `apps/landing` | `@quicklend/landing` | Marketing site (Next.js) |

Architecture and coding standards live in [CLAUDE.md](CLAUDE.md). Deeper specs are in [`docs/`](docs).

## Prerequisites

- Node.js 22+ (24 recommended) and pnpm. Any pnpm version works: the repo pins `pnpm@12.29.0`
  and pnpm switches to it automatically.
- [Foundry](https://getfoundry.sh) (`forge`, `cast`, `anvil`) for contract work
- Docker (Desktop) for the local stack

```bash
git clone --recurse-submodules <repo-url> quicklend
cd quicklend
pnpm install
```

## Run everything locally (one command)

```bash
pnpm local          # or: make up
```

This starts Anvil, deploys and seeds the contracts, then starts PostgreSQL, Redis, the
indexer/API, the web app and the landing page, and waits until they answer:

| Service | URL |
|---|---|
| Web app | http://localhost:3000 |
| API + Swagger | http://localhost:3001 (docs at `/docs`) |
| Landing page | http://localhost:3002 |
| Anvil RPC | http://localhost:8545 (chain id 31337) |

To use it from a browser wallet, add the network above and import Anvil account #0
(`0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`; its key is Anvil's public test key). Demo
positions for several wallets are seeded from
`packages/contracts/deployments/config/local-wallets.json`.

```bash
pnpm local:logs     # follow logs
pnpm local:e2e      # Playwright end-to-end tests against the stack
pnpm local:down     # stop and wipe volumes
```

## Develop

```bash
pnpm dev            # all apps in watch mode (needs Postgres/Redis/Anvil, e.g. from pnpm local)
pnpm build          # build everything (Turborepo, cached)
pnpm lint           # ESLint + forge fmt --check
pnpm typecheck
pnpm test           # Vitest (apps) + forge test (contracts)
pnpm --filter @quicklend/web dev            # one package
pnpm --filter @quicklend/contracts abi      # regenerate typed ABIs after changing contracts
```

Contracts only:

```bash
cd packages/contracts
forge test                         # unit, fuzz, invariant and audit regression tests
FOUNDRY_PROFILE=ci forge test      # 5,000 fuzz runs
forge coverage
```

## Deploy to a testnet

1. Create a deployer keystore (the key never touches a file in the repo), then fund it with
   testnet gas from a faucet:
   ```bash
   cast wallet import quicklend-deployer --interactive
   ```
2. `cp packages/contracts/.env.example packages/contracts/.env` and set `DEPLOYER_ACCOUNT`,
   optionally `ETHERSCAN_API_KEY` (one Etherscan V2 key verifies on every chain) and your own RPC URLs.
3. Simulate, then deploy:
   ```bash
   pnpm contracts:deploy base-sepolia --dry-run
   pnpm contracts:deploy base-sepolia          # or: sepolia | bsc-testnet
   ```
   This deploys the pool, the Chainlink oracle (real testnet feeds), test tokens with a public
   faucet, and seeds initial liquidity. It writes `packages/contracts/deployments/<chainId>.json`
   and regenerates the typed deployment export. **Commit that file.**
4. Point the apps at the chain. Addresses and the indexer start block are read from the
   committed record, so only the chain id is required:
   - Web (e.g. Vercel, root `apps/web`): `NEXT_PUBLIC_CHAIN_ID=84532`, `NEXT_PUBLIC_API_URL`,
     `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`
   - API: `CHAIN_ID=84532`, `RPC_URL`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGINS`; then run
     `pnpm --filter @quicklend/api exec drizzle-kit migrate`

Per-network risk parameters and Chainlink feeds are in `packages/contracts/deployments/config/*.json`.
The feed addresses were checked on-chain against live testnet feeds on 2026-12-13. To add a chain,
add a config there plus RPC/Etherscan entries in `foundry.toml` and the chain in
`apps/web/src/lib/wagmi.ts` / `apps/api/src/lib/viem.ts`.

Users get test tokens from the **Test tokens** card on the dashboard (`faucet()`: a fixed amount,
once per day per address). They still need native gas from the network's public faucet.

## Protocol

- **Supply:** mints qToken shares. Each share's underlying value grows as borrowers pay interest;
  10% of interest goes to protocol reserves.
- **Borrow:** limited by each collateral's LTV (USDC 80%, WETH 75%, WBTC 70% by default). Debt
  accrues through a global borrow index.
- **Withdraw, disable collateral, transfer qTokens:** allowed only while the account stays
  within LTV.
- **Liquidation:** once the health factor (based on liquidation thresholds) drops below 1, anyone
  can repay up to 50% of a debt, or 100% below HF 0.95, and receive collateral plus a 5% bonus.
  Debt left with no collateral behind it is written off against reserves first, then suppliers pro rata.
- **Interest:** linear model, 2% base + 10% × utilization.
- **Oracle:** Chainlink, with staleness, sign and optional L2 sequencer checks. Feeds are
  write-once; swapping the oracle takes a 48h on-chain timelock.
- **Admin:** `Ownable2Step` owner can list markets, pause, withdraw reserves and rotate the oracle
  (timelocked). `renounceOwnership` is disabled.

## Security

- [`packages/contracts/SECURITY_AUDIT.md`](packages/contracts/SECURITY_AUDIT.md) has the
  internal review history. The 2026-12-13 review found no Critical issues and no outside-attacker
  drain path. Its High/Medium findings (bad-debt write-off, oracle-outage lockout, fee-on-transfer
  liquidations) are fixed, with regression tests in `packages/contracts/test/audit/`.
- Invariant tests check solvency (`cash + borrows >= supplied + reserves`), supplier claims and
  debt-share consistency under random supply, borrow, repay, liquidation, time and price moves.

### Before mainnet

These are acceptable on a testnet and block mainnet:

1. Put pool and oracle ownership behind a `TimelockController` (≥ 48h) controlled by a multisig.
   Use `OWNER=<timelock>` at deploy. Market listing is not timelocked inside the contracts, so an
   EOA owner could list a self-priced asset and drain the pool. There is a test showing the
   timelock blocks this.
2. Use a kinked interest-rate model; the linear one caps at 12% APR.
3. Add supply/borrow caps and a per-market borrow freeze.
4. Set `sequencerUptimeFeed` on L2s, and use per-feed heartbeats (the testnet configs are loose).
5. Get an independent third-party audit.

## License

MIT
