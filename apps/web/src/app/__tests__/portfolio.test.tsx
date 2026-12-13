import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import PortfolioPage from '../portfolio/page';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { mockPageHooks, openConnectModal, setCollateral, usePro, USDC, USDC_DEBT, WETH, WETH_SUPPLY } from './pageMocks';

vi.mock('@/hooks/useMarkets');
vi.mock('@/hooks/useUserPositions');
vi.mock('@/hooks/useLendingActions');
vi.mock('@/hooks/useWalletBalance');
vi.mock('@/hooks/useProtocolHealth');
vi.mock('@/hooks/useWallet');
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
            <PortfolioPage />
        </SettingsProvider>
    );

describe('Portfolio Page', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('asks a disconnected visitor to connect', () => {
        mockPageHooks([], false);
        renderPage();
        fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Connect wallet' }));
        expect(openConnectModal).toHaveBeenCalled();
    });

    it('points an empty account to the markets', () => {
        mockPageHooks([]);
        renderPage();
        expect(screen.getByText('No positions yet.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Browse markets' })).toHaveAttribute('href', '/markets');
    });

    it('summarises net worth, runway and borrow limit', () => {
        mockPageHooks([WETH_SUPPLY, USDC_DEBT]);
        renderPage();

        expect(screen.getByText('$3,000.00')).toBeInTheDocument(); // $5,000 supplied − $2,000 borrowed
        expect(screen.getByText('50%')).toBeInTheDocument(); // health factor 2.00
        expect(screen.getByRole('meter', { name: /Borrow limit used: 53\.33%/ })).toHaveAttribute('aria-valuenow', '53');
        expect(screen.getByRole('heading', { name: /^Supplied/ })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: /^Borrowed/ })).toBeInTheDocument();
    });

    it('opens the action card from a position', () => {
        mockPageHooks([WETH_SUPPLY, USDC_DEBT]);
        renderPage();
        fireEvent.click(screen.getByRole('button', { name: 'Repay' }));
        expect(screen.getByTestId('action-card')).toHaveTextContent('repay USDC');
    });

    it('turns collateral on without asking', () => {
        mockPageHooks([{ ...WETH_SUPPLY, isCollateral: false }]);
        renderPage();
        fireEvent.click(screen.getByRole('switch', { name: 'Use WETH as collateral' }));
        expect(setCollateral).toHaveBeenCalledWith(WETH.asset, true);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('confirms before turning collateral off', () => {
        mockPageHooks([WETH_SUPPLY]);
        renderPage();

        fireEvent.click(screen.getByRole('switch', { name: 'Use WETH as collateral' }));
        expect(screen.getByRole('dialog', { name: 'Turn off WETH as collateral?' })).toBeInTheDocument();
        expect(setCollateral).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
        expect(setCollateral).toHaveBeenCalledWith(WETH.asset, false);
    });

    it('blocks turning off collateral the debt depends on', () => {
        mockPageHooks([WETH_SUPPLY, USDC_DEBT]);
        renderPage();

        fireEvent.click(screen.getByRole('switch', { name: 'Use WETH as collateral' }));
        expect(screen.getByRole('alert')).toHaveTextContent('Repay some debt first');
        expect(screen.getByRole('button', { name: 'Turn off' })).toBeDisabled();

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(setCollateral).not.toHaveBeenCalled();
    });

    it('adds risk details in Pro mode', () => {
        usePro();
        mockPageHooks([WETH_SUPPLY, USDC_DEBT]);
        renderPage();

        expect(screen.getByRole('heading', { name: 'Risk details' })).toBeInTheDocument();
        expect(screen.getByText('2.00')).toBeInTheDocument();
        // 2,000 / (2 × 0.8)
        expect(screen.getByText('$1,250.00')).toBeInTheDocument();
        expect(USDC.symbol).toBe('USDC');
    });
});
