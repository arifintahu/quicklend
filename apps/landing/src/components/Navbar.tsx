import Link from "next/link";
import RunwayMark from "@/components/RunwayMark";
import { APP_URL } from "@/lib/links";

const navLinks = [
  { label: "How it works", href: "#how" },
  { label: "Simple and Pro", href: "#modes" },
  { label: "Safety", href: "#safety" },
  { label: "Markets", href: `${APP_URL}/markets` },
];

export default function Navbar() {
  return (
    <header className="border-b border-line">
      <div className="wrap flex flex-wrap items-center gap-x-8 gap-y-3 py-3 md:py-3.5">
        <Link
          href="/"
          className="flex items-center gap-2 font-display text-lg font-bold text-ink md:gap-2.5 md:text-xl focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <RunwayMark />
          QuickLend
        </Link>
        <nav aria-label="Main" className="hidden flex-1 flex-wrap gap-1 md:flex">
          {navLinks.map((l) => (
            <a
              key={l.label}
              href={l.href}
              className="rounded-lg px-3.5 py-2.5 text-[15px] font-medium text-ink-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {l.label}
            </a>
          ))}
        </nav>
        <a href={APP_URL} className="btn btn-primary ml-auto min-h-11 text-[15px]">
          Launch app
        </a>
      </div>
    </header>
  );
}
