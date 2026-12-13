import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import HistoryPage from '../history/page';
import { SettingsProvider } from '@/contexts/SettingsContext';
import * as useTransactionHistoryModule from '@/hooks/useTransactionHistory';
import type { TransactionEvent } from '@/lib/api';
import { mockPageHooks, usePro } from './pageMocks';

vi.mock('@/hooks/useTransactionHistory');
vi.mock('@/hooks/useMarkets');
vi.mock('@/hooks/useUserPositions');
vi.mock('@/hooks/useLendingActions');
vi.mock('@/hooks/useWalletBalance');
vi.mock('@/hooks/useProtocolHealth');
vi.mock('@/hooks/useWallet');

const TXS: TransactionEvent[] = [
    {
        txHash: '0xabc123def456abc123def456abc123def456abc123def456abc123def456abc1',
        blockNumber: '1234',
        eventName: 'Supply',
        asset: '0x1111111111111111111111111111111111111111',
        amount: '1500000', // 1.5 USDC
        timestamp: '2026-01-02T10:00:00Z',
    },
    {
        txHash: '0xdef456abc123def456abc123def456abc123def456abc123def456abc123def4',
        blockNumber: '1200',
        eventName: 'Borrow',
        asset: '0x2222222222222222222222222222222222222222',
        amount: '500000000000000000', // 0.5 WETH
        timestamp: '2026-01-01T10:00:00Z',
    },
];

const refetch = vi.fn();

function mockHistory(history: TransactionEvent[], extra: Partial<ReturnType<typeof useTransactionHistoryModule.useTransactionHistory>> = {}) {
    vi.spyOn(useTransactionHistoryModule, 'useTransactionHistory').mockReturnValue({
        history,
        pagination: { page: 1, limit: 20 },
        isLoading: false,
        error: null,
        refetch,
        ...extra,
    } as ReturnType<typeof useTransactionHistoryModule.useTransactionHistory>);
}

const renderPage = () =>
    render(
        <SettingsProvider>
            <HistoryPage />
        </SettingsProvider>
    );

describe('History Page', () => {
    beforeEach(() => {
        localStorage.clear();
        refetch.mockReset();
        mockPageHooks();
    });

    it('asks a disconnected visitor to connect', () => {
        mockPageHooks([], false);
        mockHistory([]);
        renderPage();
        expect(screen.getByRole('heading', { name: 'Connect your wallet to see your history.' })).toBeInTheDocument();
    });

    it('shows a loading state', () => {
        mockHistory([], { isLoading: true });
        renderPage();
        expect(screen.getByRole('status')).toHaveTextContent('Loading history');
    });

    it('reports a failed load with a retry, never an empty list', () => {
        mockHistory([], { error: new Error('down') });
        renderPage();
        expect(screen.getByRole('alert')).toHaveTextContent('History could not be loaded.');
        expect(screen.queryByText('No transactions yet')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(refetch).toHaveBeenCalled();
    });

    it('shows the empty state', () => {
        mockHistory([]);
        renderPage();
        expect(screen.getByText('No transactions yet')).toBeInTheDocument();
    });

    it('writes activity as sentences grouped by day in Simple mode', () => {
        mockHistory(TXS);
        renderPage();
        expect(screen.getByText('You supplied 1.5 USDC')).toBeInTheDocument();
        expect(screen.getByText('You borrowed 0.5 WETH')).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')).toHaveLength(2);
        expect(screen.getByText('0xabc1…abc1')).toBeInTheDocument();
    });

    it('labels tokens that are no longer listed instead of printing raw units in a sentence', () => {
        mockHistory([{ ...TXS[0], asset: '0x9999999999999999999999999999999999999999', amount: '10000000000000000000' }]);
        renderPage();
        expect(screen.getByText('Supply · unlisted token 0x9999…9999')).toBeInTheDocument();
        expect(screen.queryByText(/10000000000000000000/)).not.toBeInTheDocument();
    });

    it('lists block numbers and offers CSV export in Pro mode', () => {
        usePro();
        mockHistory(TXS);
        renderPage();
        expect(screen.getByRole('columnheader', { name: 'Block' })).toBeInTheDocument();
        expect(screen.getByText('1,234')).toBeInTheDocument();
        expect(screen.getByRole('rowheader', { name: 'Supply' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Export this page (CSV)' })).toBeInTheDocument();
    });

    it('disables Next on a short page', () => {
        mockHistory(TXS);
        renderPage();
        expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    });
});
