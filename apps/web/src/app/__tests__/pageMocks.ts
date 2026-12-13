// Shared fixtures for the page tests. Each test file still declares its own vi.mock() calls.
import { vi } from 'vitest';
import * as useMarketsModule from '@/hooks/useMarkets';
import * as useUserPositionsModule from '@/hooks/useUserPositions';
import * as useProtocolHealthModule from '@/hooks/useProtocolHealth';
import * as useLendingActionsModule from '@/hooks/useLendingActions';
import * as useWalletBalanceModule from '@/hooks/useWalletBalance';
import * as useWalletModule from '@/hooks/useWallet';
import { appChain } from '@/lib/wagmi';

const market = (m: Partial<useMarketsModule.MarketData> & Pick<useMarketsModule.MarketData, 'asset' | 'symbol'>): useMarketsModule.MarketData => ({
    decimals: 18,
    ltv: 0.75,
    liquidationThreshold: 0.8,
    supplyAPY: 0.02,
    borrowAPY: 0.04,
    totalSupplied: 0,
    totalBorrowed: 0,
    availableLiquidity: 0,
    price: 1,
    priceAvailable: true,
    supplyCap: null,
    borrowCap: null,
    borrowFrozen: false,
    ...m,
});

export const USDC = market({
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
});

export const WETH = market({
    asset: '0x2222222222222222222222222222222222222222',
    symbol: 'WETH',
    totalSupplied: 10_000,
    totalBorrowed: 5_000,
    availableLiquidity: 5_000,
    price: 2500,
});

export const MARKETS = [USDC, WETH];

/** 2 WETH as collateral: $5,000, borrow limit $3,750, weighted $4,000. */
export const WETH_SUPPLY: useUserPositionsModule.UserPosition = {
    asset: WETH.asset,
    symbol: 'WETH',
    suppliedAmount: 2,
    borrowedAmount: 0,
    isCollateral: true,
};

/** $2,000 USDC debt: with WETH_SUPPLY, health factor 2.00. */
export const USDC_DEBT: useUserPositionsModule.UserPosition = {
    asset: USDC.asset,
    symbol: 'USDC',
    suppliedAmount: 0,
    borrowedAmount: 2000,
    isCollateral: false,
};

export const openConnectModal = vi.fn();
export const setCollateral = vi.fn();
export const disconnect = vi.fn();
export const switchToAppChain = vi.fn();

export function mockPageHooks(positions: useUserPositionsModule.UserPosition[] = [], isConnected = true) {
    openConnectModal.mockReset();
    setCollateral.mockReset();
    disconnect.mockReset();
    switchToAppChain.mockReset();
    vi.spyOn(useMarketsModule, 'useMarkets').mockReturnValue({
        markets: MARKETS,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
        isConfigured: true,
    });
    vi.spyOn(useUserPositionsModule, 'useUserPositions').mockReturnValue({
        positions,
        userPositions: positions,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
        isConnected,
        address: isConnected ? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' : undefined,
    } as ReturnType<typeof useUserPositionsModule.useUserPositions>);
    vi.spyOn(useWalletModule, 'useWallet').mockReturnValue({
        address: isConnected ? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' : undefined,
        chain: isConnected ? { id: appChain.id } : undefined,
        isConnected,
        isConnecting: false,
        openConnectModal,
        openAccountModal: vi.fn(),
        disconnect,
        switchToAppChain,
        isSwitchingChain: false,
        displayAddress: isConnected ? '0xf39F...2266' : null,
    } as unknown as ReturnType<typeof useWalletModule.useWallet>);
    vi.spyOn(useProtocolHealthModule, 'useProtocolHealth').mockReturnValue({
        healthFactor: 0,
        status: 'none',
        isLoading: false,
        error: null,
        refetch: vi.fn(),
        isConnected,
    });
    vi.spyOn(useLendingActionsModule, 'useLendingActions').mockReturnValue({
        faucet: vi.fn(),
        supply: vi.fn(),
        withdraw: vi.fn(),
        borrow: vi.fn(),
        repay: vi.fn(),
        setCollateral,
        liquidate: vi.fn(),
        txHash: undefined,
        isPending: false,
        isConfirming: false,
        isSuccess: false,
        error: null,
        reset: vi.fn(),
        isConnected,
        address: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
    });
    vi.spyOn(useWalletBalanceModule, 'useWalletBalance').mockReturnValue({
        balance: 0,
        isLoading: false,
        refetch: vi.fn(),
    });
}

/** Saves Pro as the view mode; render inside <SettingsProvider> to pick it up. */
export function usePro() {
    localStorage.setItem('quicklend_settings', JSON.stringify({ viewMode: 'pro' }));
}
