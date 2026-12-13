import React from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

/**
 * Logo file in /public/tokens for each symbol we know. The SVGs come from the CC0-licensed
 * `cryptocurrency-icons` set (0.18.1). Wrapped tokens use their underlying asset's logo when the set
 * has none of their own (WETH → ETH).
 */
const TOKEN_LOGOS: Record<string, string> = {
    USDC: 'usdc',
    USDT: 'usdt',
    WETH: 'eth',
    ETH: 'eth',
    WBTC: 'wbtc',
    BTC: 'btc',
    DAI: 'dai',
    LINK: 'link',
    UNI: 'uni',
    AAVE: 'aave',
    MATIC: 'matic',
    SOL: 'sol',
};

const SIZES = {
    sm: { px: 24, text: 'text-[10px]' },
    md: { px: 32, text: 'text-xs' },
    lg: { px: 40, text: 'text-sm' },
};

interface TokenIconProps {
    symbol: string;
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}

/**
 * A token's logo, or its first letter on a neutral circle for symbols without one, so a newly listed
 * market never shows a broken image. Decorative: the symbol is always written next to it.
 */
export const TokenIcon: React.FC<TokenIconProps> = ({ symbol, size = 'md', className }) => {
    const { px, text } = SIZES[size];
    const logo = TOKEN_LOGOS[symbol.toUpperCase()];

    if (logo) {
        return (
            <Image
                src={`/tokens/${logo}.svg`}
                alt=""
                aria-hidden="true"
                width={px}
                height={px}
                unoptimized
                className={cn('shrink-0 rounded-full', className)}
            />
        );
    }

    return (
        <span
            aria-hidden="true"
            className={cn('flex shrink-0 items-center justify-center rounded-full bg-ink-muted font-bold text-white', text, className)}
            style={{ width: px, height: px }}
        >
            {symbol[0]}
        </span>
    );
};
