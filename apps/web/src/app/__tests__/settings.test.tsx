import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SettingsPage from '../settings/page';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { mockPageHooks } from './pageMocks';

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
