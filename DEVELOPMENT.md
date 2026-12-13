# Development

Workspace layout, commands and tests. For architecture and coding standards see
[CLAUDE.md](CLAUDE.md); for running and deploying see [README.md](README.md).

## Prerequisites

- Node.js 22+ (24 recommended) and pnpm. Any pnpm works: the repo pins `pnpm@12.29.0` in
  `package.json` and pnpm switches to it on its own.
- [Foundry](https://getfoundry.sh) `v1.7+` (`forge`, `cast`, `anvil`)
- Docker with Compose v2 for the local stack

```bash
git clone --recurse-submodules https://github.com/arifintahu/quicklend.git && cd quicklend
pnpm install
```

If you cloned without `--recurse-submodules`: `git submodule update --init --recursive`.

## Workspace layout

| Path | Package | Contents |
|---|---|---|
| `packages/contracts` | `@quicklend/contracts` | Solidity sources (`src/`), tests (`test/`), deploy and seed scripts (`script/`), network configs and deployment records (`deployments/`), generated typed ABIs (`ts/`) |
| `apps/web` | `@quicklend/web` | Next.js dApp: `app/` pages, atomic `components/`, wagmi `hooks/`, `lib/` (contracts, chain, calculations) |
| `apps/api` | `@quicklend/api` | Fastify API + event indexer: `api/` routes, `services/`, `repositories/`, `indexer/`, `db/` schema; `drizzle/` migrations |
| `apps/landing` | `@quicklend/landing` | Marketing site |

## Commands

Run from the repository root; Turborepo caches and orders them.

```bash
pnpm build        # build every package
pnpm dev          # watch mode for the apps (needs Postgres, Redis and a chain, e.g. from pnpm local)
pnpm lint         # ESLint (apps) and forge fmt --check (contracts)
pnpm typecheck
pnpm test         # Vitest (apps) and forge test (contracts)
pnpm format       # forge fmt

pnpm --filter @quicklend/web dev           # a single package
pnpm --filter @quicklend/contracts abi     # regenerate ts/abi.ts after changing a contract interface
```

Local stack (Docker):

```bash
pnpm local        # Anvil, deploy + seed, Postgres, Redis, API, web, landing
pnpm local:logs
pnpm local:e2e    # Playwright end-to-end tests against the running stack
pnpm local:down   # stop and remove volumes
```

## Running apps outside Docker

Start the infrastructure from the stack, then stop the app containers you want to run yourself:

```bash
pnpm local
docker compose stop web api
cp apps/api/.env.example apps/api/.env              # CHAIN_ID=31337, RPC_URL=http://127.0.0.1:8545
cp apps/web/.env.local.example apps/web/.env.local  # NEXT_PUBLIC_CHAIN_ID=31337
# local addresses: packages/contracts/deployments/31337.env (written by the deployer)
pnpm --filter @quicklend/api dev
pnpm --filter @quicklend/web dev
```

## Contracts

```bash
cd packages/contracts
forge build
forge test                       # unit, fuzz, invariant and audit regression tests
forge test --match-contract ShareAccounting -vvv
FOUNDRY_PROFILE=ci forge test    # 5,000 fuzz runs (what CI uses)
forge coverage --no-match-coverage "(test|script|mocks)/"
```

Test layout:

| Folder / file | What it covers |
|---|---|
| `test/LendingPool.t.sol`, `test/SecurityFix.t.sol` | Core flows and earlier audit fixes |
| `test/ShareAccounting.t.sol` | qToken share math, rounding, reserves, reentrancy |
| `test/MarketControls.t.sol` | Supply/borrow caps, borrow freeze, pause behaviour |
| `test/InterestRateModel.t.sol` | Kinked rate curve |
| `test/ChainlinkPriceOracle.t.sol` | Staleness, sign, sequencer checks, faucet |
| `test/invariant/` | Solvency, supplier claims and debt-share invariants under random actions |
| `test/audit/` | Regression tests for findings in `SECURITY_AUDIT.md` |

Deploy to a local chain without Docker:

```bash
anvil &
pnpm --filter @quicklend/contracts deploy:local
```

## Database

Migrations live in `apps/api/drizzle/` and are committed. After changing `apps/api/src/db/schema.ts`:

```bash
pnpm --filter @quicklend/api exec drizzle-kit generate --name <change>
pnpm --filter @quicklend/api exec drizzle-kit migrate
```

Never edit a migration that has been applied anywhere.

## CI

`.github/workflows/ci.yml` runs two jobs on every PR and on `main`: contracts (format, build,
5,000-run fuzz tests, ABI freshness) and apps (lint, typecheck, test, build).
