import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import SettingsPage from '../settings/page';
import { SettingsProvider } from '@/contexts/SettingsContext';
import * as useIsMobileModule from '@/hooks/useIsMobile';
import * as useWalletModule from '@/hooks/useWallet';
import { disconnect, mockPageHooks, openConnectModal, switchToAppChain } from './pageMocks';

vi.mock('@/hooks/useMarkets');
vi.mock('@/hooks/useUserPositions');
vi.mock('@/hooks/useLendingActions');
vi.mock('@/hooks/useWalletBalance');
vi.mock('@/hooks/useProtocolHealth');
vi.mock('@/hooks/useWallet');

const renderPage = () =>
    render(
        <SettingsProvider>
            <SettingsPage />
        </SettingsProvider>
    );

describe('Settings Page', () => {
    beforeEach(() => {
        localStorage.clear();
        mockPageHooks();
    });

    it('saves the view mode', () => {
        renderPage();
        const mode = screen.getByRole('group', { name: 'Mode' });
        fireEvent.click(mode.querySelector('button[aria-pressed="false"]')!);

        expect(screen.getByText('Every risk parameter, full tables and rate curves.')).toBeInTheDocument();
        expect(JSON.parse(localStorage.getItem('quicklend_settings')!)).toEqual({ viewMode: 'pro' });
    });

    it('offers only controls that change something', () => {
        renderPage();
        expect(screen.queryByText('Display currency')).not.toBeInTheDocument();
        expect(screen.queryByText('Language')).not.toBeInTheDocument();
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    });

    it('drops the old currency and language values on the next save', () => {
        localStorage.setItem('quicklend_settings', JSON.stringify({ currency: 'EUR', language: 'French', viewMode: 'simple' }));
        renderPage();
        fireEvent.click(screen.getByRole('group', { name: 'Mode' }).querySelector('button[aria-pressed="false"]')!);
        expect(JSON.parse(localStorage.getItem('quicklend_settings')!)).toEqual({ viewMode: 'pro' });
    });
});

describe('Settings Page on phones', () => {
    beforeEach(() => {
        localStorage.clear();
        mockPageHooks();
        vi.spyOn(useIsMobileModule, 'useIsMobile').mockReturnValue(true);
    });

    it('offers the modes as radio cards and saves the choice', () => {
        renderPage();
        const main = within(screen.getByRole('main'));
        expect(main.queryByRole('group', { name: 'View mode' })).not.toBeInTheDocument();

        const pro = main.getByRole('radio', { name: /^Pro/ });
        expect(main.getByRole('radio', { name: /^Simple/ })).toBeChecked();
        fireEvent.click(pro);
        expect(pro).toBeChecked();
        expect(JSON.parse(localStorage.getItem('quicklend_settings')!)).toEqual({ viewMode: 'pro' });
    });

    it('shows the network and disconnects the wallet', () => {
        renderPage();
        const card = within(screen.getByRole('region', { name: 'Connection' }));
        expect(card.getByText('0xf39F...2266')).toBeInTheDocument();
        fireEvent.click(card.getByRole('button', { name: 'Disconnect' }));
        expect(disconnect).toHaveBeenCalled();
    });

    it('offers to switch when the wallet is on another network', () => {
        mockPageHooks();
        const wallet = useWalletModule.useWallet();
        vi.spyOn(useWalletModule, 'useWallet').mockReturnValue({ ...wallet, chain: { id: 1 } } as ReturnType<typeof useWalletModule.useWallet>);
        renderPage();
        fireEvent.click(within(screen.getByRole('region', { name: 'Connection' })).getByRole('button', { name: /^Switch to / }));
        expect(switchToAppChain).toHaveBeenCalled();
    });

    it('offers to connect when no wallet is connected', () => {
        mockPageHooks([], false);
        renderPage();
        fireEvent.click(within(screen.getByRole('region', { name: 'Connection' })).getByRole('button', { name: 'Connect wallet' }));
        expect(openConnectModal).toHaveBeenCalled();
    });
});
