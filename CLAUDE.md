# CLAUDE.md

Architecture and coding standards for QuickLend. Setup, commands and deployment are in
[README.md](README.md).

## Architecture

### System

```
 Wallet ──► apps/web (Next.js) ──reads──► UiPoolDataProvider ─┐
   │                          └─writes─► LendingPool ◄────────┘
   │                                         │ events
   │                          apps/api ◄─────┘ indexer → PostgreSQL → REST (history, analytics)
   └──────── history/analytics ◄─ apps/api
 ChainlinkPriceOracle ◄─ LendingPool (prices)      packages/contracts ─► typed ABIs + deployments ─► apps
```

- Real-time state (balances, health, rates) comes **from the chain**, via `UiPoolDataProvider`.
  The API serves **historical and aggregated** data (events, snapshots, analytics); its user
  positions and health endpoints are cached chain reads, never indexed approximations. Never make
  the UI depend on the API for anything a user acts on.
- `packages/contracts` is the single source of truth for ABIs (`ts/abi.ts`, generated) and
  deployed addresses (`deployments/<chainId>.json`, committed). Apps import `@quicklend/contracts`;
  they never hand-copy ABIs or addresses. Env vars only override addresses.
- The app targets one chain at a time (`NEXT_PUBLIC_CHAIN_ID` / `CHAIN_ID`). Every write passes
  `chainId` so a wallet on the wrong network is prompted to switch instead of sending elsewhere.

### Contracts (`packages/contracts/src`)

| Contract | Role |
|---|---|
| `core/LendingPool.sol` | All user entry points: supply, withdraw, borrow, repay, liquidate, collateral toggle. Holds all funds. Per-market caps and borrow freeze (`marketConfig`). `Ownable2Step`, `Pausable`, `ReentrancyGuard`. |
| `tokens/qToken.sol` | Per-market share token. Only the pool mints, burns or seizes; user transfers call back `checkHealthAfterTransfer`. |
| `oracles/ChainlinkPriceOracle.sol` | USD price in WAD. Write-once feed per asset; staleness, sign and sequencer checks. |
| `core/InterestRateModel.sol` | Kinked rate curve with immutable parameters (base, slope1, kink, slope2, reserve factor); one instance per market. |
| `periphery/UiPoolDataProvider.sol` | Read-only aggregation for the UI; tolerates a failing feed (price 0). |
| `mocks/` | Test tokens (owner mint + rate-limited faucet), mock feeds. Never on a chain with real value. |

Accounting model, which every contract change must preserve:
- Supply claim = shares × (`totalSupplied` + 1) / (qToken supply + 1). `totalSupplied` is internal
  accounting, never `balanceOf`, so donations cannot move the exchange rate.
- Debt = `userBorrowShares` × `borrowIndex`. `totalBorrowed` is always re-derived as
  `totalBorrowShares × borrowIndex` (rounded up) after any change.
- Invariant per asset: `cash + totalBorrowed >= totalSupplied + totalReserves`.
- Rounding always favors the protocol: shares minted down, shares burned up, debt up, debt repaid down.
- Risk checks: actions that add risk (borrow, withdraw collateral, disable collateral, qToken
  transfer) use **LTV**. Liquidation eligibility uses the **liquidation threshold**. Markets
  require `liqThreshold × (1 + liqBonus) < 1`.
- Users without debt never touch the oracle, so feed outages cannot lock them in.
- Bad debt (debt with no collateral left after a liquidation) is written off: reserves first, then
  `totalSupplied`, pro rata.
- Pause blocks supply, borrow and liquidate; repay always works and accounts without debt can
  always withdraw. Caps and borrow freeze only block new supply/borrow, never exits.

### API (`apps/api/src`)

Layered, wired by abstract factories (`api/factories`, `repositories/DatabaseRepositoryFactory`,
`services/AppServiceFactory`, `indexer/IndexerFactory`):

`routes → handlers → services → repositories → Drizzle/PostgreSQL`, with Redis for response caching.

- `indexer/`: one polling loop from the deployment `startBlock`, reading only blocks
  `CONFIRMATIONS` deep (reorg safety). Event inserts are idempotent (unique tx hash, log index,
  event name) and position deltas apply only to new rows. `decodeLogs.ts` (pure) turns pool and
  qToken logs into events. `user_positions` is an event-derived approximation and is not served
  as balances.
- Never swallow errors in handlers: a failed chain or DB read returns 5xx, not empty data.
- Schema lives in `db/schema.ts`; migrations in `drizzle/` are generated (`drizzle-kit generate`)
  and committed. Never edit an applied migration.
- Request validation uses TypeBox schemas in `api/schemas`.

### Web (`apps/web/src`)

- Atomic design: `components/atoms` → `molecules` → `organisms`; pages in `app/` (App Router).
- Chain access only through hooks in `hooks/` (wagmi + TanStack Query). Contract config lives in
  `lib/contracts.ts`, chain config in `lib/wagmi.ts`, financial math in `lib/calculations.ts`
  (pure functions, unit tested).
- Full-balance withdraw and repay send `type(uint256).max` (the contract's `max` path), never a
  float round-trip of the displayed balance.
- `ActionCard` is the single multi-step flow (input → approve → confirm). It blocks borrow and
  withdraw when the projected health factor is below 1.
- Contexts: `SettingsContext` (persisted to `localStorage`), `ToastContext`.

## Coding standards

### General
- TypeScript strict everywhere, ESM, path alias `@/*` → `./src/*` in apps.
- Match the existing patterns in the package you touch. Keep diffs surgical.
- Conventional Commits; branch names `<type>/<slug>`.

### Solidity
- Solidity 0.8.39, `evm_version = cancun` (supported on every target chain), via-IR.
- Use OpenZeppelin and Solady (`FixedPointMathLib`) rather than custom math or auth.
- Checks-effects-interactions plus `nonReentrant` on every state-changing external function.
  Measure received amounts (`balanceOf` before and after) for every inbound transfer.
- Custom errors, no revert strings. NatSpec on every external function. `forge fmt` (config in `foundry.toml`).
- Every change to fund-moving logic needs tests: unit tests, fuzz tests for math, and an update to
  `test/invariant/` if accounting changes. Security fixes get a regression test in `test/audit/`.
- After changing a contract interface, run `pnpm --filter @quicklend/contracts abi` and commit
  `ts/abi.ts`.
- Admin powers must be bounded. New admin functions need a reason, events, and a note in
  README "Before mainnet" if they can move user funds.

### TypeScript apps
- Validate input at the edge: TypeBox on API routes, and viem `getAddress` for addresses.
- Use `bigint` for on-chain amounts in logic. Convert to `number` only for display.
- No `any`. Narrow `unknown` errors explicitly.
- React: no `setState` inside `useEffect` bodies (enforced by lint). Use lazy `useState`
  initializers, derive values with `useMemo`, or use the previous-props pattern.
- Accessible UI: labels, roles and `aria-*` on interactive elements, keyboard support, sufficient contrast.
- Tests with Vitest. Test pure logic (`lib/`, services, the indexer processor) and bug fixes.
  Skip trivial glue.

### Tooling
- pnpm only (version pinned in `package.json`). Install-script permissions are in
  `pnpm-workspace.yaml`; approve new ones deliberately.
- Turborepo tasks: `build`, `dev`, `lint`, `typecheck`, `test`, `format`. Each package exposes the
  ones it supports.
- Done means `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` all pass.
