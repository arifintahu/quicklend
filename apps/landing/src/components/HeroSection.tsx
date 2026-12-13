import RunwayDemo from "@/components/RunwayDemo";
import { APP_URL } from "@/lib/links";

export default function HeroSection() {
  return (
    <section className="wrap flex flex-wrap items-center gap-12 py-16 md:py-[72px]">
      <div className="flex min-w-0 flex-[1_1_480px] flex-col items-start gap-6">
        <p className="eyebrow">Lending on Ethereum · Sepolia testnet</p>
        <h1 className="font-display text-[clamp(40px,5vw,64px)] font-bold leading-[1.05]">
          Know how far you are from liquidation. In plain words.
        </h1>
        <p className="max-w-[34em] text-[19px] text-ink-muted">
          QuickLend is a lending market that shows your risk as a runway, not a riddle. Supply to earn
          interest, borrow against what you hold, and see what every action does before you sign.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href={APP_URL} className="btn btn-primary">
            Launch app
          </a>
          <a href={`${APP_URL}/markets`} className="btn">
            See markets
          </a>
        </div>
        <p className="text-sm text-ink-muted">Non-custodial. Open source. No account needed, only a wallet.</p>
      </div>
      <div className="min-w-0 flex-[1_1_440px]">
        <RunwayDemo />
      </div>
    </section>
  );
}
