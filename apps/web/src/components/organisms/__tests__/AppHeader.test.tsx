import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppHeader } from '../AppHeader';
import * as useWalletModule from '@/hooks/useWallet';
import { appChain } from '@/lib/wagmi';

vi.mock('@/hooks/useWallet');

const switchToAppChain = vi.fn();
const disconnect = vi.fn();

function mockWallet(chainId: number | undefined, extra: Partial<ReturnType<typeof useWalletModule.useWallet>> = {}) {
    vi.spyOn(useWalletModule, 'useWallet').mockReturnValue({
        address: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
        chain: chainId === undefined ? undefined : { id: chainId },
        isConnected: true,
        isConnecting: false,
        openConnectModal: vi.fn(),
        openAccountModal: vi.fn(),
        disconnect,
        displayAddress: '0xf39F...2266',
        switchToAppChain,
        isSwitchingChain: false,
        ...extra,
    } as unknown as ReturnType<typeof useWalletModule.useWallet>);
}

describe('AppHeader network status', () => {
    beforeEach(() => {
        switchToAppChain.mockReset();
        disconnect.mockReset();
    });

    it('names the app chain when the wallet is on it', () => {
        mockWallet(appChain.id);
        render(<AppHeader />);
        expect(screen.getByText(appChain.name)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Switch to/ })).not.toBeInTheDocument();
    });

    it('offers a one-click switch when the wallet is on another chain', () => {
        mockWallet(1);
        render(<AppHeader />);
        fireEvent.click(screen.getByRole('button', { name: `Switch to ${appChain.name}` }));
        expect(switchToAppChain).toHaveBeenCalled();
    });

    it('treats a chain the app does not know as the wrong network', () => {
        mockWallet(undefined);
        render(<AppHeader />);
        expect(screen.getByRole('button', { name: `Switch to ${appChain.name}` })).toBeInTheDocument();
    });

    it('shows progress while the wallet switches', () => {
        mockWallet(1, { isSwitchingChain: true } as Partial<ReturnType<typeof useWalletModule.useWallet>>);
        render(<AppHeader />);
        expect(screen.getByRole('button', { name: /Switching/ })).toBeDisabled();
    });
});

describe('AppHeader wallet menu', () => {
    beforeEach(() => disconnect.mockReset());

    it.each([
        ['on the app chain', appChain.id],
        ['on the wrong network', 1],
    ])('disconnects from the wallet menu %s', (_label, chainId) => {
        mockWallet(chainId);
        render(<AppHeader />);

        const trigger = screen.getByRole('button', { name: /0xf39F/ });
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(trigger);
        expect(trigger).toHaveAttribute('aria-expanded', 'true');

        fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
        expect(disconnect).toHaveBeenCalled();
        expect(screen.queryByRole('button', { name: 'Disconnect' })).not.toBeInTheDocument();
    });

    it('copies the full address', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        mockWallet(appChain.id);
        render(<AppHeader />);

        fireEvent.click(screen.getByRole('button', { name: /0xf39F/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Copy address' }));
        expect(writeText).toHaveBeenCalledWith('0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266');
        expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    });

    it('closes on Escape and returns focus to the trigger', () => {
        mockWallet(appChain.id);
        render(<AppHeader />);
        const trigger = screen.getByRole('button', { name: /0xf39F/ });
        fireEvent.click(trigger);
        fireEvent.keyDown(screen.getByRole('button', { name: 'Disconnect' }), { key: 'Escape' });
        expect(screen.queryByRole('button', { name: 'Disconnect' })).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });
});

describe('AppHeader settings link', () => {
    it('is not marked current away from Settings', () => {
        mockWallet(appChain.id);
        render(<AppHeader />);
        expect(screen.getByRole('link', { name: 'Settings' })).not.toHaveAttribute('aria-current');
    });
});
