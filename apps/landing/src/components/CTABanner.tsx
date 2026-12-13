import { APP_URL } from "@/lib/links";

export default function CTABanner() {
  return (
    <section aria-labelledby="cta-title" className="bg-ink text-white">
      <div className="wrap flex flex-wrap items-center justify-between gap-6 py-[72px]">
        <div className="flex flex-[1_1_420px] flex-col gap-2">
          <h2 id="cta-title" className="font-display text-4xl font-semibold leading-tight">
            See your runway in under a minute.
          </h2>
          <p className="text-line">Connect a wallet, grab test tokens from the faucet, and make a first supply.</p>
        </div>
        <a href={APP_URL} className="btn btn-primary text-ink">
          Launch app
        </a>
      </div>
    </section>
  );
}
