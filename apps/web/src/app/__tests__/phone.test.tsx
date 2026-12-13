import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import MarketsPage from '../markets/page';
import PortfolioPage from '../portfolio/page';
import HistoryPage from '../history/page';
import Dashboard from '../page';
import { SettingsProvider } from '@/contexts/SettingsContext';
import * as useIsMobileModule from '@/hooks/useIsMobile';
import * as useRateModelModule from '@/hooks/useRateModel';
import * as useTransactionHistoryModule from '@/hooks/useTransactionHistory';
import { mockPageHooks, setCollateral, usePro, USDC_DEBT, WETH, WETH_SUPPLY } from './pageMocks';

vi.mock('@/hooks/useMarkets');
vi.mock('@/hooks/useUserPositions');
vi.mock('@/hooks/useLendingActions');
vi.mock('@/hooks/useWalletBalance');
vi.mock('@/hooks/useProtocolHealth');
vi.mock('@/hooks/useWallet');
vi.mock('@/hooks/useRateModel');
vi.mock('@/hooks/useTransactionHistory');
vi.mock('@/components/organisms/ActionCard', () => ({
    ActionCard: ({ asset, action }: { asset: { symbol: string }; action: string }) => (
        <div data-testid="action-card">
            {action} {asset.symbol}
        </div>
    ),
}));

const withSettings = (ui: React.ReactElement) => render(<SettingsProvider>{ui}</SettingsProvider>);
const main = () => within(screen.getByRole('main'));

describe('phone layouts', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.spyOn(useIsMobileModule, 'useIsMobile').mockReturnValue(true);
        vi.spyOn(useRateModelModule, 'useRateModel').mockReturnValue({
            curve: { baseRate: 0.008, slope1: 0.06, slope2: 0.6, optimalUtilization: 0.9, reserveFactor: 0.1 },
            isLoading: false,
            error: null,
        });
    });

    it('puts Simple/Pro beside the page title and uses a short description', () => {
        mockPageHooks();
        withSettings(<MarketsPage />);
        expect(main().getByRole('group', { name: 'View mode' })).toBeInTheDocument();
        expect(main().getByText('Supply to earn, borrow against collateral.')).toBeInTheDocument();
    });

    it('shows markets as cards with full actions, not a table', () => {
        mockPageHooks();
        withSettings(<MarketsPage />);
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
        const weth = screen.getByRole('listitem', { name: 'WETH' });
        expect(within(weth).getByText('You earn')).toBeInTheDocument();
        fireEvent.click(within(weth).getByRole('button', { name: 'Borrow' }));
        expect(screen.getByTestId('action-card')).toHaveTextContent('borrow WETH');
    });

    it('lets Pro pick the rate curve market from chips', () => {
        usePro();
        mockPageHooks();
        withSettings(<MarketsPage />);
        expect(within(screen.getByRole('listitem', { name: 'USDC' })).getByText('Utilization')).toBeInTheDocument();
        const picker = screen.getByRole('group', { name: 'Rate curve market' });
        fireEvent.click(within(picker).getByRole('button', { name: 'WETH' }));
        expect(screen.getByRole('heading', { name: 'WETH interest rate curve' })).toBeInTheDocument();
    });

    it('shows portfolio positions as cards with the collateral switch', () => {
        mockPageHooks([WETH_SUPPLY, USDC_DEBT]);
        withSettings(<PortfolioPage />);
        expect(screen.queryByRole('table')).not.toBeInTheDocument();

        const weth = screen.getByRole('listitem', { name: 'WETH' });
        fireEvent.click(within(weth).getByRole('button', { name: 'Withdraw' }));
        expect(screen.getByTestId('action-card')).toHaveTextContent('withdraw WETH');

        mockPageHooks([{ ...WETH_SUPPLY, isCollateral: false }]);
        withSettings(<PortfolioPage />);
        const off = screen.getAllByRole('switch', { name: 'Use WETH as collateral' }).find((s) => s.getAttribute('aria-checked') === 'false')!;
        fireEvent.click(off);
        expect(setCollateral).toHaveBeenCalledWith(WETH.asset, true);
    });

    it('gives the phone dashboard a title, paired totals and one positions list', () => {
        localStorage.setItem('quicklend_welcomed', '1');
        mockPageHooks([WETH_SUPPLY, USDC_DEBT]);
        withSettings(<Dashboard />);
        expect(main().getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
        expect(main().getByRole('group', { name: 'View mode' })).toBeInTheDocument();

        const totals = main().getByRole('region', { name: 'Totals' });
        expect(within(totals).getByText('Can still borrow')).toBeInTheDocument();
        expect(within(totals).getByText(/a day$/)).toBeInTheDocument();

        expect(screen.queryByRole('table')).not.toBeInTheDocument();
        const debt = screen.getByRole('listitem', { name: 'USDC borrowed' });
        fireEvent.click(within(debt).getByRole('button', { name: 'Repay' }));
        expect(screen.getByTestId('action-card')).toHaveTextContent('repay USDC');
    });

    it('offers each asset in the phone Earn card', () => {
        localStorage.setItem('quicklend_welcomed', '1');
        mockPageHooks([WETH_SUPPLY]);
        withSettings(<Dashboard />);
        fireEvent.click(main().getByRole('button', { name: 'Supply WETH' }));
        expect(screen.getByTestId('action-card')).toHaveTextContent('supply WETH');
    });

    it('shows Pro markets on the phone dashboard as cards with a link to all markets', () => {
        localStorage.setItem('quicklend_welcomed', '1');
        usePro();
        mockPageHooks([WETH_SUPPLY]);
        withSettings(<Dashboard />);
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
        expect(within(screen.getByRole('listitem', { name: 'USDC' })).getByText('Utilization')).toBeInTheDocument();
        expect(main().getByRole('link', { name: 'All markets' })).toHaveAttribute('href', '/markets');
    });

    it('lists Pro history as compact rows with block numbers', () => {
        usePro();
        mockPageHooks();
        vi.spyOn(useTransactionHistoryModule, 'useTransactionHistory').mockReturnValue({
            history: [
                {
                    txHash: '0xabc123def456abc123def456abc123def456abc123def456abc123def456abc1',
                    blockNumber: '1234',
                    eventName: 'Supply',
                    asset: WETH.asset,
                    amount: '3000000000000000000',
                    timestamp: '2026-01-02T10:00:00Z',
                },
            ],
            pagination: { page: 1, limit: 20 },
            isLoading: false,
            error: null,
            refetch: vi.fn(),
        } as unknown as ReturnType<typeof useTransactionHistoryModule.useTransactionHistory>);
        withSettings(<HistoryPage />);
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
        expect(screen.getByText('1,234')).toBeInTheDocument();
        expect(screen.getByText('0xabc1…')).toBeInTheDocument();
    });
});

describe('useIsMobile', () => {
    beforeEach(() => vi.restoreAllMocks());

    it('follows the md breakpoint media query', () => {
        const listeners: (() => void)[] = [];
        let matches = true;
        vi.spyOn(window, 'matchMedia').mockImplementation(
            (query: string) =>
                ({
                    media: query,
                    get matches() {
                        return matches;
                    },
                    addEventListener: (_: string, cb: () => void) => listeners.push(cb),
                    removeEventListener: vi.fn(),
                }) as unknown as MediaQueryList
        );
        const { result, rerender } = renderHook(() => useIsMobileModule.useIsMobile());
        expect(result.current).toBe(true);
        expect(window.matchMedia).toHaveBeenCalledWith('(max-width: 47.99rem)');

        matches = false;
        listeners.forEach((cb) => cb());
        rerender();
        expect(result.current).toBe(false);
    });
});
