import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import MarketsPage from '../markets/page';
import { SettingsProvider } from '@/contexts/SettingsContext';
import * as useRateModelModule from '@/hooks/useRateModel';
import { mockPageHooks, openConnectModal, usePro } from './pageMocks';

vi.mock('@/hooks/useMarkets');
vi.mock('@/hooks/useUserPositions');
vi.mock('@/hooks/useLendingActions');
vi.mock('@/hooks/useWalletBalance');
vi.mock('@/hooks/useProtocolHealth');
vi.mock('@/hooks/useWallet');
vi.mock('@/hooks/useRateModel');
vi.mock('@/components/organisms/ActionCard', () => ({
    ActionCard: ({ asset, action }: { asset: { symbol: string }; action: string }) => (
        <div data-testid="action-card">
            {action} {asset.symbol}
        </div>
    ),
}));

const renderPage = () =>
    render(
        <SettingsProvider>
            <MarketsPage />
        </SettingsProvider>
    );

const rowOf = (symbol: string) => {
    const row = screen.queryAllByRole('row').find((r) => within(r).queryByRole('rowheader', { name: symbol }));
    if (!row) throw new Error(`No row for ${symbol}`);
    return row;
};

describe('Markets Page', () => {
    beforeEach(() => {
        localStorage.clear();
        mockPageHooks();
        vi.spyOn(useRateModelModule, 'useRateModel').mockReturnValue({
            curve: { baseRate: 0.008, slope1: 0.06, slope2: 0.6, optimalUtilization: 0.9, reserveFactor: 0.1 },
            isLoading: false,
            error: null,
        });
    });

    it('totals the markets in USD', () => {
        renderPage();
        // USDC 1,000,000 × $1 + WETH 10,000 × $2,500
        expect(screen.getByText('$26,000,000.00')).toBeInTheDocument();
        expect(screen.getByText('50% of supplied funds in use')).toBeInTheDocument();
    });

    it('shows what you earn and pay in Simple mode', () => {
        renderPage();
        expect(screen.getByRole('columnheader', { name: 'You earn (APY)' })).toBeInTheDocument();
        expect(within(rowOf('USDC')).getByText('3.00%')).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: /interest rate curve/ })).not.toBeInTheDocument();
    });

    it('filters by search and says when nothing matches', () => {
        renderPage();
        const search = screen.getByLabelText('Search assets');

        fireEvent.change(search, { target: { value: 'eth' } });
        expect(rowOf('WETH')).toBeInTheDocument();
        expect(screen.queryByRole('rowheader', { name: 'USDC' })).not.toBeInTheDocument();

        fireEvent.change(search, { target: { value: 'doge' } });
        expect(screen.getByText('No markets match “doge”.')).toBeInTheDocument();
    });

    it('opens the action card when connected, the wallet modal when not', () => {
        renderPage();
        fireEvent.click(within(rowOf('WETH')).getByRole('button', { name: 'Borrow' }));
        expect(screen.getByTestId('action-card')).toHaveTextContent('borrow WETH');
    });

    it('asks a disconnected visitor to connect first', () => {
        mockPageHooks([], false);
        renderPage();
        fireEvent.click(within(rowOf('USDC')).getByRole('button', { name: 'Supply' }));
        expect(openConnectModal).toHaveBeenCalled();
        expect(screen.queryByTestId('action-card')).not.toBeInTheDocument();
    });

    it('shows the rate curve of the chosen market in Pro mode', () => {
        usePro();
        renderPage();

        expect(screen.getByRole('heading', { name: 'USDC interest rate curve' })).toBeInTheDocument();
        expect(screen.getByRole('img', { name: /kink/ })).toBeInTheDocument();
        expect(screen.getByText('Kink', { selector: 'dt' }).nextSibling).toHaveTextContent('90.00%');

        fireEvent.click(screen.getByRole('button', { name: 'Show WETH rate curve' }));
        expect(screen.getByRole('heading', { name: 'WETH interest rate curve' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Show WETH rate curve' })).toHaveAttribute('aria-pressed', 'true');
    });
});
