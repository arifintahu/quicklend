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
    <section id="how" aria-labelledby="how-title" className="wrap flex flex-col gap-8 pt-[88px]">
      <div className="flex flex-col gap-2.5">
        <p className="eyebrow">How it works</p>
        <h2 id="how-title" className="font-display text-4xl font-semibold leading-tight">
          Three steps, each one explained before you sign.
        </h2>
      </div>
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5">
        {steps.map((s) => (
          <li key={s.tag} className="card flex flex-col gap-2.5">
            <span className={`font-data text-sm font-medium ${s.tone}`}>{s.tag}</span>
            <h3 className="font-display text-xl font-semibold">{s.title}</h3>
            <p className="text-ink-muted">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
