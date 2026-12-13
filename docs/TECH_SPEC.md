# Technical Specification: QuickLend Protocol

## 1. Smart Contract Architecture

| Contract | Role | Key Responsibility |
| --- | --- | --- |
| **LendingPool.sol** | Core engine | All user entry points (supply, withdraw, borrow, repay, liquidate, collateral toggle) and all funds. `Ownable2Step`, `Pausable`, `ReentrancyGuard`. |
| **qToken.sol** | Share token | One per market. Shares are minted on supply and burned on withdraw; their underlying value grows as interest accrues. Transfers call back the pool's health check. |
| **ChainlinkPriceOracle.sol** | Prices | USD price in WAD from Chainlink feeds; staleness (heartbeat), sign and optional L2 sequencer checks. Feeds are write-once. |
| **InterestRateModel.sol** | Rates | Kinked borrow curve with immutable parameters; one instance per market. |
| **UiPoolDataProvider.sol** | Read helper | Batches market and user data for the UI; reports price 0 instead of reverting when a feed fails. |
| **mocks/** | Testing | `MockERC20` (owner mint, rate-limited public faucet), `MockAggregatorV3`, `MockPriceOracle`. Local chains and testnets only. |

---

## 2. Data Structures & State

### 2.1 Market

```solidity
struct Market {
    bool isListed;
    uint256 ltv;                       // max borrow power per unit of collateral (WAD)
    uint256 liqThreshold;              // collateral weight for liquidation (WAD)
    uint256 liqBonus;                  // liquidator bonus (WAD)
    InterestRateModel interestRateModel;
    qToken qTokenAddress;
    uint256 totalSupplied;             // underlying owed to suppliers (principal + supplier interest)
    uint256 totalBorrowed;             // = totalBorrowShares * borrowIndex, rounded up
    uint256 borrowIndex;               // starts at 1e18
    uint256 lastUpdateTimestamp;
}

struct MarketConfig {                  // owner-set limits
    uint256 supplyCap;                 // underlying units, 0 = no cap
    uint256 borrowCap;                 // underlying units, 0 = no cap
    bool borrowFrozen;
}
```

Other state: `totalBorrowShares[asset]`, `totalReserves[asset]`, `userBorrowShares[asset][user]`,
`userCollateralEnabled[asset][user]`.

### 2.2 Accounting

- **Supply shares:** `shares = amount × (qTokenSupply + 1) / (totalSupplied + 1)`. The +1 virtual
  share and asset stop a first depositor from setting an arbitrary exchange rate. `totalSupplied` is
  internal accounting, so tokens sent straight to the pool don't change it.
- **Debt:** `debt = userBorrowShares × borrowIndex`. On each accrual the index grows by
  `rate × Δt / 1 year`. Interest is split: the reserve factor goes to `totalReserves`, the rest to
  `totalSupplied`.
- **Rounding** always favors the protocol: shares minted down, shares burned up, debt up, debt repaid down.
- **Invariant** per asset: `cash + totalBorrowed >= totalSupplied + totalReserves`, checked by
  the invariant tests.

### 2.3 User Configuration

Collateral is enabled automatically on a user's first supply and can be toggled with
`setUserUseReserveAsCollateral(asset, enabled)`. Disabling it is only allowed if the account stays
within its LTV.

---

## 3. Protocol Parameters

| Parameter | Value | Description |
|-----------|-------|-------------|
| Close factor | 50% (100% below HF 0.95) | Maximum share of a debt repayable in one liquidation |
| Max liquidation bonus | 20% | Upper bound per market; also requires `liqThreshold × (1 + bonus) < 1` |
| Max markets | 20 | Bounds the per-account health loop |
| Oracle timelock | 48 hours | Delay between proposing and confirming a new oracle |
| Reserve factor | 10% | Share of interest kept by the protocol (per rate model) |

### Interest rate curves

`rate(u) = base + u / U_opt × slope1` up to the kink `U_opt`, then
`base + slope1 + (u − U_opt) / (1 − U_opt) × slope2`. Utilization is capped at 100%.

| Market | Base | Slope 1 | Kink | Slope 2 | Rate at kink | Rate at 100% |
|---|---|---|---|---|---|---|
| USDC | 0% | 4% | 90% | 60% | 4% | 64% |
| WETH, WBTC | 1% | 4% | 80% | 100% | 5% | 105% |

### Market configuration (default configs)

| Asset | LTV | Liq. threshold | Liq. bonus | Supply cap | Borrow cap | Local mock price |
|-------|-----|----------------|------------|------------|------------|------------------|
| USDC | 80% | 85% | 5% | 50,000,000 | 40,000,000 | $1 |
| WETH | 75% | 80% | 5% | 20,000 | 15,000 | $2,500 |
| WBTC | 70% | 75% | 5% | 1,000 | 700 | $45,000 |

Testnets use live Chainlink feeds; see `packages/contracts/deployments/config/*.json`.

---

## 4. The Liquidation Flow

1. A liquidator calls `liquidate(collateralAsset, debtAsset, borrower, debtToCover)`. The collateral
   asset must be enabled as collateral by the borrower.
2. The pool accrues interest and checks the health factor (liquidation thresholds) is below 1.
3. Covered debt is capped at 50% of the debt (100% if HF < 0.95). The collateral seized is worth
   the covered debt plus the market's bonus, in qToken shares. If the borrower holds less, all of
   it is seized and the covered debt is scaled down to match.
4. The payment is pulled first, and the seizure is sized by what actually arrived, which handles
   fee-on-transfer tokens.
5. If the borrower has no collateral left anywhere, the remaining debt is **written off**:
   covered by reserves first, then by reducing `totalSupplied`, so every supplier shares the loss
   pro rata (`BadDebtWrittenOff`).

---

## 5. Pause, Caps and Freeze

| Control | Blocks | Still works |
|---|---|---|
| `pause()` | supply, borrow, liquidate; withdraw for accounts with debt | repay; withdraw for accounts without debt (no price needed) |
| `setBorrowFrozen(asset, true)` | new borrows of that asset | everything else |
| `setMarketCaps(asset, supplyCap, borrowCap)` | supply or borrow past the cap | withdraw, repay, liquidate |

---

## 6. Backend Architecture

### 6.1 Event Indexer

- One polling loop handles both catch-up and live updates. It reads the pool's and every qToken's
  logs up to `head − CONFIRMATIONS` (0 locally, 3 on testnets by default), starting at the
  deployment block.
- Events are unique on (tx hash, log index, event name). Position updates run only for newly
  inserted events, so re-processing is safe.
- It materializes `liquidation_logs` and event-derived `user_positions` (principal only), and
  snapshots markets every 60 seconds.

### 6.2 Database Schema (PostgreSQL)

| Table | Purpose |
|-------|---------|
| `events` | Indexed events, including qToken transfers between users |
| `user_positions` | Event-derived positions (approximate; not served as balances) |
| `market_snapshots` | Periodic market data for analytics |
| `liquidation_logs` | Liquidations with collateral and debt asset |
| `notification_preferences` | Reserved for future use |
| `indexer_state` | Last indexed block per chain |

### 6.3 API Routes

| Route | Description |
|-------|-------------|
| `GET /health` | Service health |
| `GET /api/v1/markets`, `/api/v1/markets/:asset` | On-chain market data with APY, APR, caps and price availability (cached 30s) |
| `GET /api/v1/users/:address/positions` | Live balances incl. interest, from the chain (cached 10s) |
| `GET /api/v1/users/:address/health` | Live health factor (`null` without debt) |
| `GET /api/v1/users/:address/history` | Indexed transaction history |
| `GET /api/v1/analytics/tvl`, `/tvl/history`, `/liquidations` | Protocol analytics |

Swagger documentation is at `/docs`. Chain-read failures return 502, never empty data.

---

## 7. Frontend Architecture

### 7.1 Key Hooks

| Hook | Source | Purpose |
|------|--------|---------|
| `useMarkets` | `UiPoolDataProvider` | Market data (APY, caps, price availability) |
| `useUserPositions` | `UiPoolDataProvider` | User balances incl. interest |
| `useProtocolHealth` | `LendingPool` | Health factor |
| `useLendingActions` | `LendingPool`, test tokens | Supply, borrow, repay, withdraw, collateral, liquidate, faucet |
| `useTokenApproval` | ERC-20 | Allowance checks and approvals |
| `useWallet`, `useWalletBalance` | RainbowKit, ERC-20 | Wallet connection and balances |
| `useTransactionHistory` | API | Paginated history |

### 7.2 Data Flow

1. Real-time data comes straight from the contracts through wagmi hooks.
2. History and analytics come from the API.
3. Writes go to `LendingPool` with the app's `chainId` pinned.
4. The API indexes the emitted events into PostgreSQL.

---

## 8. Security Standards

- `nonReentrant` on every state-changing pool function. qToken transfer callbacks revert while the
  pool's reentrancy lock is held.
- Checks-effects-interactions; inbound transfers are measured by balance difference.
- `SafeERC20` for all token operations.
- Risk-adding actions are checked against LTV; liquidation uses the liquidation threshold.
- Chainlink prices are checked for staleness, sign and sequencer status. Users without debt never
  need a price.
- `Ownable2Step` ownership; `renounceOwnership` disabled; oracle swaps take a 48h timelock and must
  price every listed market.
- Review history and open items: `packages/contracts/SECURITY_AUDIT.md`.
