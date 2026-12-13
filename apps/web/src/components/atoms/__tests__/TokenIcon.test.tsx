import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { TokenIcon } from '../TokenIcon';

const logoOf = (symbol: string) => {
    const { container } = render(<TokenIcon symbol={symbol} />);
    return container.querySelector('img')?.getAttribute('src') ?? null;
};

describe('TokenIcon', () => {
    it('shows the real logo for known tokens, whatever the case', () => {
        expect(logoOf('USDC')).toBe('/tokens/usdc.svg');
        expect(logoOf('wbtc')).toBe('/tokens/wbtc.svg');
    });

    it('uses the underlying asset logo for wrapped ETH', () => {
        expect(logoOf('WETH')).toBe('/tokens/eth.svg');
    });

    it('falls back to the first letter for unknown tokens', () => {
        const { container } = render(<TokenIcon symbol="FOO" />);
        expect(container.querySelector('img')).toBeNull();
        expect(container.textContent).toBe('F');
    });

    it('stays out of the accessible name, since the symbol is written beside it', () => {
        const { container } = render(
            <>
                <TokenIcon symbol="USDC" />
                <TokenIcon symbol="FOO" />
            </>
        );
        container.querySelectorAll('img, span').forEach((el) => {
            expect(el).toHaveAttribute('aria-hidden', 'true');
        });
        expect(container.querySelector('img')).toHaveAttribute('alt', '');
    });

    it('has a file in public/tokens for every mapped logo', () => {
        const dir = path.resolve(__dirname, '../../../../public/tokens');
        for (const symbol of ['USDC', 'USDT', 'WETH', 'ETH', 'WBTC', 'BTC', 'DAI', 'LINK', 'UNI', 'AAVE', 'MATIC', 'SOL']) {
            const src = logoOf(symbol)!;
            expect(fs.existsSync(path.join(dir, path.basename(src))), `${symbol} → ${src}`).toBe(true);
        }
    });
});
