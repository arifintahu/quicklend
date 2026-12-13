import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Dashboard from '../page';
import { SettingsProvider } from '@/contexts/SettingsContext';
import * as useMarketsModule from '@/hooks/useMarkets';
import * as useUserPositionsModule from '@/hooks/useUserPositions';
import * as useProtocolHealthModule from '@/hooks/useProtocolHealth';
import * as useLendingActionsModule from '@/hooks/useLendingActions';
import * as useWalletBalanceModule from '@/hooks/useWalletBalance';
import * as useWalletModule from '@/hooks/useWallet';

vi.mock('@/hooks/useMarkets');
vi.mock('@/hooks/useUserPositions');
vi.mock('@/hooks/useProtocolHealth');
vi.mock('@/hooks/useLendingActions');
vi.mock('@/hooks/useWalletBalance');
vi.mock('@/hooks/useWallet');

vi.mock('@/components/organisms/ActionCard', () => ({
    ActionCard: ({ asset, action }: { asset: { symbol: string }; action: string }) => (
        <div data-testid="action-card">
            {action} {asset.symbol}
        </div>
    ),
}));
vi.mock('@/components/organisms/WelcomeModal', () => ({
    WelcomeModal: () => <div data-testid="welcome-modal">WelcomeModal</div>,
}));

const mockMarkets: useMarketsModule.MarketData[] = [
    {
        asset: '0x1111111111111111111111111111111111111111',
        symbol: 'USDC',
        decimals: 6,
        ltv: 0.8,
        liquidationThreshold: 0.85,
        supplyAPY: 0.03,
        borrowAPY: 0.05,
        totalSupplied: 1_000_000,
        totalBorrowed: 500_000,
        availableLiquidity: 500_000,
        price: 1,
        priceAvailable: true,
        supplyCap: null,
        borrowCap: null,
        borrowFrozen: false,
    },
    {
        asset: '0x2222222222222222222222222222222222222222',
        symbol: 'WETH',
        decimals: 18,
        ltv: 0.75,
        liquidationThreshold: 0.8,
        supplyAPY: 0.02,
        borrowAPY: 0.04,
        totalSupplied: 10_000,
        totalBorrowed: 5_000,
        availableLiquidity: 5_000,
        price: 2500,
        priceAvailable: true,
        supplyCap: null,
        borrowCap: null,
        borrowFrozen: false,
    },
];

const WETH_COLLATERAL: useUserPositionsModule.UserPosition = {
    asset: '0x2222222222222222222222222222222222222222',
    symbol: 'WETH',
    suppliedAmount: 2, // $5,000, weighted $4,000
    borrowedAmount: 0,
    isCollateral: true,
};
const USDC_DEBT: useUserPositionsModule.UserPosition = {
    asset: '0x1111111111111111111111111111111111111111',
    symbol: 'USDC',
    suppliedAmount: 0,
    borrowedAmount: 2000, // HF = 4000 / 2000 = 2.00
    isCollateral: false,
};

const openConnectModal = vi.fn();

function mockWallet(isConnected: boolean) {
    vi.spyOn(useWalletModule, 'useWallet').mockReturnValue({
        address: isConnected ? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' : undefined,
        chain: undefined,
        isConnected,
        isConnecting: false,
        openConnectModal,
        openAccountModal: vi.fn(),
        disconnect: vi.fn(),
        displayAddress: isConnected ? '0xf39F...2266' : null,
    } as unknown as ReturnType<typeof useWalletModule.useWallet>);
}

function mockPositions(positions: useUserPositionsModule.UserPosition[], isConnected = true) {
    vi.spyOn(useUserPositionsModule, 'useUserPositions').mockReturnValue({
        positions,
        userPositions: positions,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
        isConnected,
        address: isConnected ? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' : undefined,
    } as ReturnType<typeof useUserPositionsModule.useUserPositions>);
    mockWallet(isConnected);
}

const runwayCard = () => screen.getByRole('region', { name: 'Safety runway' });

describe('Dashboard Page', () => {
    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('quicklend_welcomed', '1');
        openConnectModal.mockReset();
        vi.spyOn(useMarketsModule, 'useMarkets').mockReturnValue({
            markets: mockMarkets,
            isLoading: false,
            error: null,
            refetch: vi.fn(),
            isConfigured: true,
        });
        mockPositions([]);
        vi.spyOn(useProtocolHealthModule, 'useProtocolHealth').mockReturnValue({
            healthFactor: 0,
            status: 'none',
            isLoading: false,
            error: null,
            refetch: vi.fn(),
            isConnected: true,
        });
        vi.spyOn(useLendingActionsModule, 'useLendingActions').mockReturnValue({
            faucet: vi.fn(),
            supply: vi.fn(),
            withdraw: vi.fn(),
            borrow: vi.fn(),
            repay: vi.fn(),
            setCollateral: vi.fn(),
            liquidate: vi.fn(),
            txHash: undefined,
            isPending: false,
            isConfirming: false,
            isSuccess: false,
            error: null,
            reset: vi.fn(),
            isConnected: true,
            address: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
        });
        vi.spyOn(useWalletBalanceModule, 'useWalletBalance').mockReturnValue({
            balance: 0,
            isLoading: false,
            refetch: vi.fn(),
        });
    });

    it('asks a disconnected visitor to connect, and connecting is what market buttons do', () => {
        mockPositions([], false);
        render(<Dashboard />);

        expect(within(runwayCard()).getByText(/Connect your wallet to see how far/)).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'What would you like to do?' })).toBeInTheDocument();

        const earn = screen.getAllByRole('row').find((r) => within(r).queryByText('USDC') && within(r).queryByRole('button', { name: 'Supply' }));
        fireEvent.click(within(earn!).getByRole('button', { name: 'Supply' }));
        expect(openConnectModal).toHaveBeenCalled();
        expect(screen.queryByTestId('action-card')).not.toBeInTheDocument();
    });

    it('shows the empty runway to a connected account with no positions', () => {
        render(<Dashboard />);

        expect(within(runwayCard()).getByText('No positions yet. Your runway starts with a first supply.')).toBeInTheDocument();
        fireEvent.click(within(runwayCard()).getByRole('button', { name: 'Supply an asset' }));
        // Best supply APY among the mock markets is USDC (3%).
        expect(screen.getByTestId('action-card')).toHaveTextContent('supply USDC');
    });

    it('says nothing can be liquidated without debt, and totals every supply', () => {
        mockPositions([WETH_COLLATERAL]);
        render(<Dashboard />);

        expect(within(runwayCard()).getByText('You have no loan, so nothing can be liquidated.')).toBeInTheDocument();
        expect(within(runwayCard()).getByText(/You can borrow up to \$3,750\.00/)).toBeInTheDocument();
        expect(screen.getAllByText('$5,000.00').length).toBeGreaterThan(0);
    });

    it('states the runway as a share of collateral value when there is debt', () => {
        mockPositions([WETH_COLLATERAL, USDC_DEBT]);
        render(<Dashboard />);

        const card = runwayCard();
        expect(within(card).getByText('50%')).toBeInTheDocument();
        expect(within(card).getByText('You · 2.00')).toBeInTheDocument();
        expect(within(card).getAllByText('Safe').length).toBeGreaterThan(0);
        expect(screen.getByRole('img', { name: /Health factor 2\.00, safe/ })).toBeInTheDocument();
    });

    it('projects the health factor as the what-if slider moves', () => {
        mockPositions([WETH_COLLATERAL, USDC_DEBT]);
        render(<Dashboard />);

        const slider = screen.getByLabelText('What if your collateral loses value?');
        fireEvent.change(slider, { target: { value: '30' } });
        expect(slider).toHaveAttribute('aria-valuetext', 'Collateral down 30%, health factor 1.40');
        expect(within(runwayCard()).getByText('Caution', { selector: 'strong' })).toBeInTheDocument();
        expect(within(runwayCard()).getByText(/WETH at \$1,750\.00/)).toBeInTheDocument();

        fireEvent.change(slider, { target: { value: '60' } });
        expect(slider).toHaveAttribute('aria-valuetext', 'Collateral down 60%, health factor 0.80');
        expect(within(runwayCard()).getByText('Liquidation risk')).toBeInTheDocument();
    });

    it('lists positions with their actions in Simple mode', () => {
        mockPositions([WETH_COLLATERAL, USDC_DEBT]);
        render(<Dashboard />);

        expect(screen.getByRole('heading', { name: 'Your positions' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Repay' }));
        expect(screen.getByTestId('action-card')).toHaveTextContent('repay USDC');
    });

    it('switches to Pro from the header and shows the risk figures and markets table', () => {
        mockPositions([WETH_COLLATERAL, USDC_DEBT]);
        render(
            <SettingsProvider>
                <Dashboard />
            </SettingsProvider>
        );

        expect(screen.queryByRole('heading', { name: 'Markets' })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Pro' }));

        expect(screen.getByRole('button', { name: 'Pro' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('heading', { name: 'Markets' })).toBeInTheDocument();
        expect(screen.getByText('Current LTV / max')).toBeInTheDocument();
        expect(screen.getByText('40.00% / 75.00%')).toBeInTheDocument();
        expect(screen.getByText('$1,250.00')).toBeInTheDocument(); // WETH liquidation price: 2000 / (2 * 0.8)
        expect(JSON.parse(localStorage.getItem('quicklend_settings')!).viewMode).toBe('pro');
    });
});
