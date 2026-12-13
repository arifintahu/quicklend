import RunwayDemo from "@/components/RunwayDemo";
import { APP_URL } from "@/lib/links";

export default function HeroSection() {
  return (
    <section className="wrap flex flex-wrap items-center gap-6 pb-6 pt-7 md:gap-12 md:py-[72px]">
      <div className="flex min-w-0 flex-[1_1_480px] flex-col items-start gap-4 md:gap-6">
        <p className="eyebrow">Lending on Ethereum · Sepolia testnet</p>
        <h1 className="font-display text-[clamp(36px,5vw,64px)] font-bold leading-[1.05]">
          Know how far you are from liquidation. In plain words.
        </h1>
        <p className="max-w-[34em] text-[17px] text-ink-muted md:text-[19px]">
          QuickLend is a lending market that shows your risk as a runway, not a riddle. Supply to earn
          interest, borrow against what you hold, and see what every action does before you sign.
        </p>
        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:gap-3">
          <a href={APP_URL} className="btn btn-primary">
            Launch app
          </a>
          <a href={`${APP_URL}/markets`} className="btn">
            See markets
          </a>
        </div>
        <p className="w-full text-center text-[13px] text-ink-muted sm:w-auto sm:text-left md:text-sm">Non-custodial. Open source. No account needed, only a wallet.</p>
      </div>
      <div className="min-w-0 flex-[1_1_440px]">
        <RunwayDemo />
      </div>
    </section>
  );
}
