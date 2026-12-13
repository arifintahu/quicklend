const steps = [
  {
    tag: "01 · Supply",
    tone: "text-earn",
    title: "Deposit an asset and start earning",
    body: "Your tokens go into a shared pool. Interest adds up every block. If you have no loan, you can withdraw any time.",
  },
  {
    tag: "02 · Borrow",
    tone: "text-owe",
    title: "Take a loan against what you supplied",
    body: "Pick an amount and watch the runway move as you type. The app blocks any amount that would put you straight into liquidation.",
  },
  {
    tag: "03 · Stay safe",
    tone: "text-ink",
    title: "Keep an eye on one sentence",
    body: "The dashboard tells you how much value your collateral can lose before liquidation. Repay or add collateral to make the runway longer.",
  },
];

export default function HowItWorksSection() {
  return (
    <section id="how" aria-labelledby="how-title" className="wrap flex flex-col gap-4 pt-10 md:gap-8 md:pt-[88px]">
      <div className="flex flex-col gap-2.5">
        <p className="eyebrow">How it works</p>
        <h2 id="how-title" className="font-display text-[26px] font-semibold leading-tight md:text-4xl">
          Three steps, each one explained before you sign.
        </h2>
      </div>
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-2.5 md:gap-5">
        {steps.map((s) => (
          <li key={s.tag} className="card flex flex-col gap-1.5 max-md:p-4 md:gap-2.5">
            <span className={`font-data text-sm font-medium ${s.tone}`}>{s.tag}</span>
            <h3 className="font-display text-lg font-semibold md:text-xl">{s.title}</h3>
            <p className="text-[15px] text-ink-muted md:text-base">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
