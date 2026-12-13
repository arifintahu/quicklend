# Smart Contract Integration Guide

This document describes how the QuickLend frontend and backend integrate with the on-chain smart contracts. All code snippets reflect the actual implementation.

## Table of Contents

1. [Overview](#overview)
2. [Contract Addresses](#contract-addresses)
3. [Frontend Integration](#frontend-integration)
4. [Backend Integration](#backend-integration)
5. [Data Flow](#data-flow)
6. [Error Handling](#error-handling)
7. [Testing](#testing)

---

## Overview

QuickLend's smart contract architecture consists of:

| Contract | Purpose |
|----------|---------|
| **LendingPool** | Main entry point for all user interactions (supply, borrow, withdraw, repay, liquidate) |
| **qToken** | Share token per market; each share's underlying value grows as interest accrues |
| **InterestRateModel** | Kinked borrow/supply rate curve; one instance per market |
| **UiPoolDataProvider** | Read-only helper for batched data fetching (tolerates a failing price feed) |
| **ChainlinkPriceOracle** | USD prices from Chainlink feeds with staleness, sign and sequencer checks |

```mermaid
graph TD
    subgraph Frontend
        UI[React Components]
        Hooks[Custom Hooks]
        Wagmi[Wagmi v2]
    end

    subgraph Smart Contracts
        LP[LendingPool]
        UDP[UiPoolDataProvider]
        qT[qToken]
        IRM[InterestRateModel]
    end

    subgraph Backend
        API[Fastify REST API]
        IDX[Event Indexer]
        PG[(PostgreSQL)]
        RD[(Redis)]
    end

    UI --> Hooks
    Hooks --> Wagmi
    Wagmi -->|reads| UDP
    Wagmi -->|writes| LP
    LP --> qT
    LP --> IRM
    LP -->|emits events| IDX
    IDX --> PG
    API --> PG
    API --> RD
    UI -->|history, analytics| API
```

---

## Contract Addresses

Addresses come from `@quicklend/contracts`, never from hand-copied files:

- **Testnets:** `pnpm contracts:deploy <network>` writes `packages/contracts/deployments/<chainId>.json`
  (committed) and regenerates the typed export. The apps look up the record for their chain id,
  so `NEXT_PUBLIC_CHAIN_ID` / `CHAIN_ID` is all they need.
- **Local stack (`pnpm local`):** the deployer container runs `script/Deploy.s.sol` and
  `script/SeedLocal.s.sol`, and writes `deployments/31337.env`; the API and web containers load it
  at startup.
- **Overrides:** `NEXT_PUBLIC_LENDING_POOL_ADDRESS` / `NEXT_PUBLIC_UI_DATA_PROVIDER_ADDRESS`
  (web) and `LENDING_POOL_ADDRESS` / `UI_DATA_PROVIDER_ADDRESS` (API) take precedence when set,
  which is how you run the apps outside Docker against a local chain.

---

## Frontend Integration

### Web3 Stack

| Library | Version | Purpose |
|---------|---------|---------|
| Wagmi | v2 | React hooks for contract reads/writes |
| Viem | v2 | TypeScript Ethereum client |
| RainbowKit | v2 | Wallet connection modal |
| TanStack Query | v5 | Data fetching and caching |

### Wagmi Configuration

`lib/wagmi.ts` configures exactly one chain, picked by `NEXT_PUBLIC_CHAIN_ID` (Anvil, Base
Sepolia, Sepolia or BSC testnet), with optional RPC, name and explorer overrides. RainbowKit
prompts wallets on another network to switch, and every write passes `chainId: CHAIN_ID`, so a
transaction can never be sent to the wrong chain.

### Contract ABIs & Addresses

`lib/contracts.ts` re-exports the generated ABIs from `@quicklend/contracts` (regenerate with
`pnpm --filter @quicklend/contracts abi` after a contract interface changes):

- `LENDING_POOL_ABI`, `UI_POOL_DATA_PROVIDER_ABI`
- `ERC20_ABI`: ERC-20 plus the test tokens' `faucet()`
- `CHAIN_ID`, `contracts` (address + ABI pairs for the pool and data provider) and
  `getContractAddresses()`

Full-balance withdraw and repay send `type(uint256).max`, which the pool treats as "everything,
including interest accrued since the balance was read".

### Hook Architecture

All hooks are in `apps/web/src/hooks/` and use the `'use client'` directive.

#### `useMarkets` — Fetch All Market Data

Reads from `UiPoolDataProvider.getMarketData()` on-chain. Transforms raw `bigint` values to UI-friendly `number` format.

```typescript
// Returns: { markets: MarketData[], isLoading, error, refetch, isConfigured }
export function useMarkets() {
  const { data, isLoading, error, refetch } = useReadContract({
    address: contracts.uiDataProvider.address,
    abi: contracts.uiDataProvider.abi,
    functionName: 'getMarketData',
    args: contracts.lendingPool.address ? [contracts.lendingPool.address] : undefined,
    query: {
      enabled: !!contracts.uiDataProvider.address && !!contracts.lendingPool.address,
      refetchInterval: 15000,
      staleTime: 10000,
    },
  });
  // Transforms bigint fields to numbers using formatUnits
}
```

**MarketData shape:**
```typescript
interface MarketData {
  asset: `0x${string}`;
  symbol: string;
  decimals: number;
  ltv: number;                  // e.g. 0.8
  liquidationThreshold: number; // e.g. 0.85
  supplyAPY: number;
  borrowAPY: number;
  totalSupplied: number;        // human-readable (e.g. 500000 for USDC)
  totalBorrowed: number;
  availableLiquidity: number;
  price: number;                // USD price
}
```

#### `useUserPositions` — Fetch User Positions

Reads from `UiPoolDataProvider.getUserData()`. Depends on `useMarkets` for decimal lookup.

```typescript
// Returns: { positions, userPositions, isLoading, error, refetch, isConnected, address }
export function useUserPositions() {
  const { address, isConnected } = useAccount();
  const { markets } = useMarkets();
  // Reads getUserData, filters out zero-balance positions
}
```

**UserPosition shape:**
```typescript
interface UserPosition {
  asset: `0x${string}`;
  symbol: string;
  suppliedAmount: number;  // human-readable
  borrowedAmount: number;
  isCollateral: boolean;
}
```

#### `useProtocolHealth` — User Health Factor

Reads `LendingPool.getUserHealthFactor()` directly on-chain. Refetches every 5 seconds for critical data.

```typescript
// Returns: { healthFactor: number, status: 'safe'|'warning'|'danger'|'none', isLoading, error }
export function useProtocolHealth() {
  // healthFactor >= 1.5 → 'safe'
  // healthFactor >= 1.2 → 'warning'
  // healthFactor > 0    → 'danger'
}
```

#### `useLendingActions` — Write Operations

Uses `useWriteContract` + `useWaitForTransactionReceipt` for all LendingPool interactions.

```typescript
// Returns: { supply, withdraw, borrow, repay, setCollateral, liquidate,
//            txHash, isPending, isConfirming, isSuccess, error, reset, isConnected }
export function useLendingActions() {
  const supply = async (asset: `0x${string}`, amount: string, decimals: number = 18) => {
    writeContract({
      address: contracts.lendingPool.address,
      abi: contracts.lendingPool.abi,
      functionName: 'supply',
      args: [asset, parseUnits(amount, decimals)],
    });
  };
  // Similar pattern for withdraw, borrow, repay, setCollateral, liquidate
}
```

#### `useTokenApproval` — ERC20 Approval Flow

Manages the approve-before-supply/repay flow. Reads current allowance, balance, and decimals. Provides `approveMax()` and `approveAmount()`.

```typescript
// Returns: { allowance, balance, decimals, needsApproval, approveMax, approveAmount,
//            isApproving, isConfirmingApproval, isApproved, ... }
export function useTokenApproval(tokenAddress: `0x${string}` | undefined) {
  // Reads allowance(user, lendingPool) and balanceOf(user)
  // approveMax() approves maxUint256
  // needsApproval(amount) checks if allowance < parsedAmount
}
```

#### `useWallet` — Wallet Connection

Wraps Wagmi's `useAccount`/`useDisconnect` and RainbowKit's `useConnectModal`/`useAccountModal`.

```typescript
// Returns: { address, isConnected, isConnecting, openConnectModal, openAccountModal,
//            disconnect, displayAddress }
export function useWallet() {
  // displayAddress: "0xf39F...2266" (truncated)
}
```

#### `useWalletBalance` — Token Balance

Simple hook to read an ERC20 `balanceOf` for the connected wallet.

```typescript
// Returns: { balance: number, isLoading, refetch }
export function useWalletBalance(tokenAddress: `0x${string}` | undefined, decimals: number = 18)
```

#### `useTransactionHistory` — Paginated History from Backend

Uses TanStack Query to fetch from the backend API (not on-chain).

```typescript
// Returns: { history: TransactionEvent[], pagination, isLoading, error, refetch }
export function useTransactionHistory(page: number = 1, limit: number = 20) {
  const { address } = useAccount();
  const { data } = useQuery({
    queryKey: ['transaction-history', address, page, limit],
    queryFn: () => fetchHistory(address!, page, limit),
    enabled: !!address,
    refetchInterval: 30_000,
  });
}
```

### Client-Side Calculations

`lib/calculations.ts` (pure, unit tested):

- `toMarketData()`: converts `getMarketData` output; rates are shown as APY (`e^APR - 1`), and a
  price of 0 means the feed is unavailable (`priceAvailable: false`, shown as "—")
- `calculateHealthFactor()`: health factor `(Σ collateral × price × liqThreshold) / Σ debt`, net
  APY, borrow power used and the main collateral's liquidation price
- `calculateMaxWithdraw()`: the largest withdrawal that keeps the account within LTV (as the pool checks)
- `getActionBlockedReason()`: why supply, borrow or withdraw would fail right now (borrow frozen,
  cap reached, price unavailable), shown in the action dialog

### API Client

`lib/api.ts` provides functions to call the backend:

```typescript
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export async function fetchHistory(address: string, page?: number, limit?: number): Promise<PaginatedResponse<TransactionEvent>>
export async function fetchAnalytics(): Promise<{ success: boolean; data: AnalyticsTVL }>
```

---

## Backend Integration

### Architecture

The backend is a Fastify 5 server with an embedded event indexer. It provides REST API endpoints for historical data and analytics, while the frontend reads real-time data directly from contracts.

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Runtime** | Node.js 24 | Server runtime |
| **Framework** | Fastify 5 | HTTP server with Swagger docs at `/docs` |
| **Database** | PostgreSQL 17 | Event storage, market snapshots, liquidation logs |
| **Cache** | Redis 8 | Markets (30s) and per-user chain reads (10s) |
| **ORM** | Drizzle ORM | Type-safe SQL queries |
| **Web3** | Viem | Ethereum client for reading on-chain data |
| **Validation** | @sinclair/typebox | JSON schema validation on routes |

### Event Indexer

The indexer (`src/indexer/`) runs in the API process:

1. **Startup**: reads the listed markets and their qToken addresses, and the last processed block
   from `indexer_state` (or the deployment's `startBlock`)
2. **Sync loop**: polls every `INDEXER_POLL_INTERVAL_MS`, reading logs of the pool and every qToken
   up to `head - CONFIRMATIONS`, in 1,000-block batches. One loop handles catch-up and live
   updates; waiting for confirmations keeps short reorganizations out of the database.
3. **Idempotent writes**: events are unique on (tx hash, log index, event name); position updates
   only run for newly inserted events, so re-processing a range cannot double-count.
4. **Materialize**: `user_positions` (event-derived, principal only; not served as balances) and
   `liquidation_logs`
5. **Snapshot**: market data every 60 seconds via `UiPoolDataProvider`

**Indexed events**: Supply, Withdraw, Borrow, Repay, Liquidate (collateral and debt asset, debt
covered, collateral seized, liquidator), BadDebtWrittenOff, ReserveUsedAsCollateralEnabled/Disabled,
MarketInitialized, and qToken transfers between users (`qTokenTransferOut` / `qTokenTransferIn`,
amounts in shares).

### Database Schema

| Table | Purpose |
|-------|---------|
| `events` | Indexed events (txHash, logIndex, blockNumber, eventName, asset, userAddress, amount), unique per log and name |
| `userPositions` | Event-derived positions (principal only); balances are served from the chain |
| `marketSnapshots` | Periodic snapshots of on-chain market data (totalSupplied, totalBorrowed, rates, prices) |
| `liquidationLogs` | Detailed liquidation event records |
| `notificationPreferences` | User notification settings (reserved for future use) |
| `indexerState` | Tracks last indexed block for resumability |

### API Routes

All routes are prefixed with `/api/v1/`. Swagger docs available at `/docs`.

#### Markets

| Method | Endpoint | Description | Cache |
|--------|----------|-------------|-------|
| GET | `/api/v1/markets` | All markets with current rates and utilization | Redis 30s |
| GET | `/api/v1/markets/:asset` | Single market by asset address | Redis 30s |

Markets are read directly from `UiPoolDataProvider.getMarketData()` on-chain, cached in Redis.

#### Users

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/users/:address/positions` | Live balances incl. interest, read from the chain (cached 10s); 502 if the chain read fails |
| GET | `/api/v1/users/:address/health` | Live health factor (`null` when the account has no debt); 502 if it can't be read |
| GET | `/api/v1/users/:address/history` | Paginated transaction history (`?page=1&limit=20`) |

#### Analytics

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/analytics/tvl` | Current TVL by asset |
| GET | `/api/v1/analytics/tvl/history` | Historical TVL (`?days=30`) |
| GET | `/api/v1/analytics/liquidations` | Recent liquidations (`?days=7`) |

#### Health

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Service health check |

### Example API Response

**GET `/api/v1/markets`**:
```json
{
  "success": true,
  "data": [
    {
      "asset": "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      "symbol": "USDC",
      "decimals": 6,
      "ltv": "0.8",
      "liqThreshold": "0.85",
      "supplyAPY": "0.000177",
      "borrowAPY": "0.000444",
      "supplyAPR": "0.000177",
      "borrowAPR": "0.000444",
      "totalSupplied": "500000",
      "totalBorrowed": "5000",
      "availableLiquidity": "495000",
      "priceUsd": "1",
      "priceAvailable": true,
      "supplyCap": "50000000",
      "borrowCap": "40000000",
      "borrowFrozen": false
    }
  ],
  "timestamp": "2026-02-15T06:45:00.000Z"
}
```

**GET `/api/v1/users/:address/history?page=1&limit=20`**:
```json
{
  "success": true,
  "data": [
    {
      "txHash": "0xabc...",
      "blockNumber": "42",
      "eventName": "Supply",
      "asset": "0x...",
      "amount": "10000000000000000000",
      "timestamp": "2026-02-15T06:40:00.000Z"
    }
  ],
  "pagination": { "page": 1, "limit": 20 }
}
```

---

## Data Flow

### Real-Time Data (Frontend ↔ Contracts)

Frontend hooks read directly from smart contracts via Wagmi:

```
useMarkets        → UiPoolDataProvider.getMarketData(pool)     [15s refetch]
useUserPositions  → UiPoolDataProvider.getUserData(pool, user)  [15s refetch]
useProtocolHealth → LendingPool.getUserHealthFactor(user)       [5s refetch]
useWalletBalance  → ERC20.balanceOf(user)                       [15s refetch]
useTokenApproval  → ERC20.allowance(user, lendingPool)          [on demand]
```

### Write Operations (Frontend → Contracts)

All write operations go through `useLendingActions`:

```
1. User enters amount in UI
2. useTokenApproval.needsApproval() checks if approval needed
3. If needed: useTokenApproval.approveMax() → ERC20.approve(lendingPool, maxUint256)
4. useLendingActions.supply() → LendingPool.supply(asset, amount)
5. useWaitForTransactionReceipt tracks confirmation
6. On success: hooks auto-refetch via refetchInterval
```

### Historical Data (Frontend → Backend → Database)

```
1. LendingPool emits events (Supply, Borrow, Repay, Withdraw, Liquidate)
2. Backend EventIndexer watches for events in real-time
3. Indexer stores raw events in PostgreSQL `events` table
4. Indexer materializes `userPositions` and `liquidationLogs`
5. Indexer snapshots market data every 60s into `marketSnapshots`
6. Frontend calls fetchHistory() → GET /api/v1/users/:address/history
7. Frontend calls fetchAnalytics() → GET /api/v1/analytics/tvl
```

---

## Error Handling

### Frontend

- **Contract not configured**: Hooks check for address existence before calling (`enabled: !!address`)
- **Transaction errors**: `useLendingActions` and `useTokenApproval` expose `error` state
- **Network issues**: Wagmi handles reconnection; TanStack Query retries failed requests
- **Stale data**: All hooks use `refetchInterval` and `staleTime` for freshness

### Backend

- **Indexer recovery**: Resumes from last processed block stored in `indexerState`
- **API errors**: Global error handler returns structured `{ success, error, code }` responses
- **Cache miss**: Falls through to on-chain reads; result cached for next request
- **Rate limiting**: 100 requests/minute per IP via `@fastify/rate-limit`

---

## Testing

### Frontend Unit Tests (Vitest)

Located in `apps/web/src/__tests__/`, `apps/web/src/hooks/__tests__/`, and `apps/web/src/lib/__tests__/`.

```bash
cd apps/web
npx vitest run              # Run all tests
npx vitest --coverage       # With coverage report
```

### Frontend E2E Tests (Playwright)

Located in `apps/web/e2e/`. Tests navigation, dashboard rendering, market tables, and history pages.

```bash
# Local
cd frontend && npx playwright test

# Docker (against full stack)
make e2e
```

### Smart Contract Tests (Foundry)

```bash
cd packages/contracts
forge test                          # All tests
forge test --match-test testSupply  # Single test
forge test -vvv                     # Verbose traces
forge coverage                      # Coverage report
```
