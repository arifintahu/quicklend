import { GITHUB_URL } from "@/lib/links";

const points = [
  {
    title: "Non-custodial",
    body: "Funds sit in the lending contract, not with a company. Withdrawals need a signature from your wallet.",
  },
  {
    title: "Exits stay open",
    body: "Repaying always works, even when the protocol is paused. Accounts with no debt can always withdraw.",
  },
  {
    title: "Checked price feeds",
    body: "Prices come from Chainlink, with checks for stale or invalid data before they are used.",
  },
];

export default function SecuritySection() {
  return (
    <section id="safety" aria-labelledby="safety-title" className="wrap flex flex-col gap-4 pb-10 pt-8 md:gap-8 md:pb-[88px] md:pt-16">
      <div className="flex flex-col gap-2.5">
        <p className="eyebrow">Safety</p>
        <h2 id="safety-title" className="font-display text-[26px] font-semibold leading-tight md:text-4xl">
          Built so you can always get out.
        </h2>
      </div>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:gap-5 lg:grid-cols-4">
        {points.map((p) => (
          <div key={p.title} className="flex flex-col gap-1 border-t-2 border-ink pt-2.5 md:gap-2 md:pt-4">
            <h3 className="font-display text-lg font-semibold md:text-xl">{p.title}</h3>
            <p className="text-[15px] text-ink-muted md:text-base">{p.body}</p>
          </div>
        ))}
        <div className="flex flex-col gap-1 border-t-2 border-ink pt-2.5 md:gap-2 md:pt-4">
          <h3 className="font-display text-lg font-semibold md:text-xl">Open source</h3>
          <p className="text-[15px] text-ink-muted md:text-base">
            Contracts and app are public. Read the code and the tests before you trust it.{" "}
            <a href={GITHUB_URL} className="link" target="_blank" rel="noopener noreferrer">
              View on GitHub
            </a>
          </p>
        </div>
      </div>
      <p className="max-w-[70ch] text-[13px] text-ink-muted md:text-sm">
        QuickLend runs on the Sepolia test network with test tokens and has not had a third-party audit yet.
        Borrowing always carries liquidation risk: if your collateral loses enough value, part of it is sold to
        repay the loan.
      </p>
    </section>
  );
}
