const simple = [
  "“You earn” and “You pay” in place of jargon",
  "Guided Supply and Borrow cards",
  "Positions written as plain rows",
  "Short explanations where a term first appears",
];

const pro = [
  "Utilization, LTV and liquidation thresholds per market",
  "Health factor, current and max LTV",
  "Liquidation price of your main collateral",
  "Full tables for supplies, borrows and markets",
];

export default function ModesSection() {
  return (
    <section id="modes" aria-labelledby="modes-title" className="wrap flex flex-col gap-4 pt-8 md:gap-8 md:pt-16">
      <div className="flex flex-col gap-2.5">
        <p className="eyebrow">Simple and Pro</p>
        <h2 id="modes-title" className="font-display text-[26px] font-semibold leading-tight md:text-4xl">
          One app, two depths. Switch any time.
        </h2>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-2.5 md:gap-5">
        <div className="card flex flex-col gap-2 max-md:p-4 md:gap-3.5">
          <h3 className="font-display text-lg font-semibold md:text-xl">Simple, if you are new to DeFi</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px] text-ink-muted md:gap-1.5 md:text-base">
            {simple.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="card flex flex-col gap-2 border-ink bg-ink text-white max-md:p-4 md:gap-3.5">
          <h3 className="font-display text-lg font-semibold md:text-xl">Pro, if you have done this before</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px] text-line md:gap-1.5 md:text-base">
            {pro.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
