import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatUnits } from "viem";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/** Token amount for display: grouped, up to 4 decimals. */
export function formatAmount(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(value);
}

/** USD value of `amount` tokens, or an em dash when the market's price feed is unavailable. */
export function formatUsdValue(amount: number, market: { price: number; priceAvailable: boolean }) {
  return market.priceAvailable ? formatCurrency(amount * market.price) : '—';
}

/** Human amount from base units; falls back to the raw value when the token's decimals are unknown. */
export function formatTokenAmount(raw: string | null | undefined, decimals: number | undefined) {
  if (raw === null || raw === undefined || raw === '') return '-';
  if (decimals === undefined) return raw;
  try {
    const value = Number(formatUnits(BigInt(raw), decimals));
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(value);
  } catch {
    return raw;
  }
}

const EVENT_LABELS: Record<string, string> = {
  ReserveUsedAsCollateralEnabled: 'Collateral on',
  ReserveUsedAsCollateralDisabled: 'Collateral off',
  qTokenTransferOut: 'Sent qTokens',
  qTokenTransferIn: 'Received qTokens',
  BadDebtWrittenOff: 'Debt written off',
  MarketInitialized: 'Market listed',
};

/** Readable label for an indexed event name. */
export function describeEvent(eventName: string) {
  return EVENT_LABELS[eventName] ?? eventName;
}

export function formatPercentage(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}
