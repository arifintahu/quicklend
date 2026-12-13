"use client";

import { useEffect, useState } from "react";
import { API_URL } from "@/lib/links";

/** The fields this section reads from the API's `GET /api/v1/markets` (decimal strings, token units). */
interface ApiMarket {
  symbol: string;
  supplyAPY: string;
  totalSupplied: string;
  totalBorrowed: string;
  priceUsd: string;
  priceAvailable: boolean;
}

interface Stats {
  marketSize: string;
  borrows: string;
  markets: string;
  symbols: string;
  bestApy: string;
}

const EMPTY: Stats = { marketSize: "—", borrows: "—", markets: "—", symbols: "", bestApy: "—" };

function formatUsd(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

function toStats(markets: ApiMarket[]): Stats {
  const priced = markets.filter((m) => m.priceAvailable);
  const usd = (amount: string, price: string) => Number(amount) * Number(price);
  const supplied = priced.reduce((sum, m) => sum + usd(m.totalSupplied, m.priceUsd), 0);
  const borrowed = priced.reduce((sum, m) => sum + usd(m.totalBorrowed, m.priceUsd), 0);
  const bestApy = Math.max(...markets.map((m) => Number(m.supplyAPY) || 0));
  return {
    // Markets without a price are left out of the USD totals rather than counted as zero.
    marketSize: priced.length > 0 ? formatUsd(supplied) : "—",
    borrows: priced.length > 0 ? formatUsd(borrowed) : "—",
    markets: String(markets.length),
    symbols: markets.map((m) => m.symbol).join(", "),
    bestApy: `${(bestApy * 100).toFixed(2)}%`,
  };
}

/** Live protocol figures from the indexer API; dashes until they load or if it is unreachable. */
export default function StatsSection() {
  const [stats, setStats] = useState<Stats>(EMPTY);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch(`${API_URL}/api/v1/markets`, { cache: "no-store", signal: controller.signal });
        if (!res.ok) return;
        const body: { data?: unknown } = await res.json();
        const markets = Array.isArray(body.data) ? (body.data as ApiMarket[]) : [];
        if (markets.length > 0) setStats(toStats(markets));
      } catch {
        // Figures stay as dashes; the page works without them.
      }
    }
    load();
    return () => controller.abort();
  }, []);

  const items = [
    { value: stats.marketSize, label: "Total market size" },
    { value: stats.borrows, label: "Total borrows" },
    { value: stats.markets, label: stats.symbols ? `Markets: ${stats.symbols}` : "Markets" },
    { value: stats.bestApy, label: "Highest supply APY right now" },
  ];

  return (
    <section aria-label="Protocol figures" className="border-y border-line bg-card">
      <dl className="wrap grid grid-cols-2 gap-x-4 gap-y-[18px] py-5 md:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] md:gap-6 md:py-7">
        {items.map((item) => (
          <div key={item.label} className="flex flex-col-reverse">
            <dt className="text-[13px] text-ink-muted md:text-sm">{item.label}</dt>
            <dd className="font-data text-[22px] font-medium leading-tight md:text-[30px]">{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
