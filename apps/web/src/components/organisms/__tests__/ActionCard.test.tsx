import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ActionCard, type ActionType } from '../ActionCard';
import * as useTokenApprovalModule from '@/hooks/useTokenApproval';
import type { MarketData } from '@/hooks/useMarkets';

vi.mock('@/hooks/useTokenApproval');

const USDC: MarketData = {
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
};

const needsApproval = vi.fn(() => false);
const approveMax = vi.fn();

function renderCard(
    action: ActionType,
    opts: { hf?: number; max?: number; maxFor?: (a: ActionType) => number; projected?: (amount: number) => number; blocked?: string } = {}
) {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
        <ActionCard
            asset={USDC}
            action={action}
            currentHealthFactor={opts.hf ?? 2}
            getMaxAmount={opts.maxFor ?? (() => opts.max ?? 1000)}
            onClose={onClose}
            onConfirm={onConfirm}
            // Each 1 USDC borrowed lowers HF by 0.001 in this fixture.
            calculateProjectedHealthFactor={(amount) => (opts.projected ? opts.projected(amount) : 2 - amount / 1000)}
            getBlockedReason={() => opts.blocked ?? null}
        />
    );
    return { onConfirm, onClose };
}

const amountInput = () => screen.getByLabelText('Amount');

describe('ActionCard', () => {
    beforeEach(() => {
        needsApproval.mockReset().mockReturnValue(false);
        approveMax.mockReset();
        vi.spyOn(useTokenApprovalModule, 'useTokenApproval').mockReturnValue({
            needsApproval,
            approveMax,
            isApproving: false,
            isConfirmingApproval: false,
            isApproved: false,
            refetchAllowance: vi.fn(),
            resetApprove: vi.fn(),
        } as unknown as ReturnType<typeof useTokenApprovalModule.useTokenApproval>);
    });

    it('previews the runway as the amount changes', () => {
        renderCard('borrow');
        fireEvent.change(amountInput(), { target: { value: '500' } });
        // HF 1.5 → can lose 33%
        expect(screen.getByText('33%')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'After this borrow' })).toBeInTheDocument();
        expect(screen.getByText('≈ $25.00')).toBeInTheDocument(); // 500 × 5%
    });

    it('fills a share of the maximum from the preset buttons', () => {
        renderCard('borrow', { max: 800 });
        fireEvent.click(screen.getByRole('button', { name: '25%' }));
        expect(amountInput()).toHaveValue(200);
        fireEvent.click(screen.getByRole('button', { name: 'MAX' }));
        expect(amountInput()).toHaveValue(800);
    });

    it('blocks a borrow that would allow liquidation before the confirm step', () => {
        renderCard('borrow', { max: 5000 });
        fireEvent.change(amountInput(), { target: { value: '1500' } }); // HF 0.5
        expect(screen.getByRole('alert')).toHaveTextContent('below 1.0');
        expect(screen.getByRole('button', { name: 'Borrow USDC' })).toBeDisabled();
    });

    it('does not block a repay that leaves the health factor low', () => {
        renderCard('repay', { hf: 0.9, projected: () => 0.95 });
        fireEvent.change(amountInput(), { target: { value: '10' } });
        expect(screen.getByRole('button', { name: 'Repay USDC' })).toBeEnabled();
    });

    it('says when the amount is above the maximum', () => {
        renderCard('borrow', { max: 100 });
        fireEvent.change(amountInput(), { target: { value: '200' } });
        expect(screen.getByRole('button', { name: 'Exceeds maximum' })).toBeDisabled();
    });

    it('shows why an action is unavailable and disables it', () => {
        renderCard('borrow', { blocked: 'Borrowing USDC is paused by the protocol for now.' });
        fireEvent.change(amountInput(), { target: { value: '10' } });
        expect(screen.getByRole('alert')).toHaveTextContent('paused');
        expect(screen.getByRole('button', { name: 'Borrow USDC' })).toBeDisabled();
    });

    it('goes through approval for a supply that needs it, then confirms', () => {
        needsApproval.mockReturnValue(true);
        const { onConfirm } = renderCard('supply', { projected: () => 2.5 });
        fireEvent.change(amountInput(), { target: { value: '100' } });
        fireEvent.click(screen.getByRole('button', { name: 'Supply USDC' }));

        fireEvent.click(screen.getByRole('button', { name: 'Approve USDC' }));
        expect(approveMax).toHaveBeenCalled();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('confirms directly when no approval is needed', () => {
        const { onConfirm } = renderCard('borrow');
        fireEvent.change(amountInput(), { target: { value: '100' } });
        fireEvent.click(screen.getByRole('button', { name: 'Borrow USDC' }));
        fireEvent.click(screen.getByRole('button', { name: 'Confirm in Wallet' }));
        expect(onConfirm).toHaveBeenCalledWith(100, 'borrow');
    });

    it('uses the maximum of the action picked inside the card', () => {
        renderCard('repay', { maxFor: (a) => (a === 'repay' ? 5000 : 29000), projected: () => 1.6 });
        expect(screen.getByText('Max: $5,000.00')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Borrow' }));
        expect(screen.getByText('Max: $29,000.00')).toBeInTheDocument();
        fireEvent.change(amountInput(), { target: { value: '20000' } });
        expect(screen.getByRole('button', { name: 'Borrow USDC' })).toBeEnabled();
    });

    it('switches between borrow and repay', () => {
        renderCard('borrow');
        fireEvent.click(screen.getByRole('button', { name: 'Repay' }));
        expect(screen.getByRole('heading', { name: 'Repay USDC' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Repay' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('closes on Escape and from the close button', () => {
        const { onClose } = renderCard('borrow');
        fireEvent.keyDown(document, { key: 'Escape' });
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(onClose).toHaveBeenCalledTimes(2);
    });
});
