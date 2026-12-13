import { GithubIcon } from "@/components/icons/BrandIcons";
import { APP_URL, GITHUB_URL } from "@/lib/links";

export default function Footer() {
  return (
    <footer className="wrap flex flex-wrap justify-between gap-x-6 gap-y-3 py-7 text-sm text-ink-muted">
      <span>QuickLend · Sepolia testnet · DeFi carries risk</span>
      <nav aria-label="Footer" className="flex flex-wrap items-center gap-5">
        <a href={`${APP_URL}/markets`} className="link">
          Markets
        </a>
        <a href={GITHUB_URL} className="link inline-flex items-center gap-1.5" target="_blank" rel="noopener noreferrer">
          <GithubIcon size={14} />
          GitHub
        </a>
      </nav>
    </footer>
  );
}
