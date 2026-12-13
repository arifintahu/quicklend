'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, TrendingUp, Wallet, History } from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: 'Home', href: '/' },
  { icon: TrendingUp, label: 'Markets', href: '/markets' },
  { icon: Wallet, label: 'Portfolio', href: '/portfolio' },
  { icon: History, label: 'History', href: '/history' },
];

/** Phone navigation; the top bar takes over from the md breakpoint. */
export const BottomNav: React.FC = () => {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="safe-area-pb fixed bottom-0 left-0 right-0 z-50 grid grid-cols-4 border-t border-line bg-card px-2 pb-2.5 pt-1.5 md:hidden"
    >
      {NAV_ITEMS.map(({ icon: Icon, label, href }) => {
        const isActive = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg text-xs focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink',
              isActive ? 'font-semibold text-ink' : 'font-medium text-ink-muted'
            )}
          >
            <Icon size={20} aria-hidden="true" className={isActive ? 'text-earn' : undefined} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
};
