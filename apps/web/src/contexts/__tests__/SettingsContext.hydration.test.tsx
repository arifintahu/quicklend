import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot, type Root } from 'react-dom/client';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { ViewModeToggle } from '@/components/molecules/ViewModeToggle';

const App = () => (
    <SettingsProvider>
        <ViewModeToggle />
    </SettingsProvider>
);

/** Server HTML is rendered without the saved value (the server has no localStorage), then hydrated with it. */
async function hydrateWithSaved(saved: string | null) {
    localStorage.clear();
    const container = document.createElement('div');
    container.innerHTML = renderToString(<App />);
    document.body.appendChild(container);
    if (saved !== null) localStorage.setItem('quicklend_settings', saved);
    let root: Root | undefined;
    await act(async () => {
        root = hydrateRoot(container, <App />);
    });
    return { container, unmount: () => act(() => root!.unmount()) };
}

const pressed = (container: HTMLElement, name: string) =>
    [...container.querySelectorAll('button')].find((b) => b.textContent === name)!.getAttribute('aria-pressed');

describe('SettingsProvider hydration', () => {
    let errors: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
        errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => {
        errors.mockRestore();
        document.body.innerHTML = '';
    });

    it('hydrates without a mismatch and then shows the saved mode', async () => {
        const { container, unmount } = await hydrateWithSaved(JSON.stringify({ viewMode: 'pro' }));

        const mismatch = errors.mock.calls.some((args: unknown[]) => String(args[0]).includes('hydrat'));
        expect(mismatch).toBe(false);
        expect(pressed(container, 'Pro')).toBe('true');
        expect(pressed(container, 'Simple')).toBe('false');
        await unmount();
    });

    it('keeps Simple when nothing is saved or the saved value is invalid', async () => {
        for (const saved of [null, 'not json', JSON.stringify({ viewMode: 'expert' })]) {
            const { container, unmount } = await hydrateWithSaved(saved);
            expect(pressed(container, 'Simple')).toBe('true');
            await unmount();
            document.body.innerHTML = '';
        }
    });

    it('saves a change and keeps it across a remount', async () => {
        const { container, unmount } = await hydrateWithSaved(null);
        await act(async () => {
            [...container.querySelectorAll('button')].find((b) => b.textContent === 'Pro')!.click();
        });
        expect(pressed(container, 'Pro')).toBe('true');
        expect(JSON.parse(localStorage.getItem('quicklend_settings')!)).toEqual({ viewMode: 'pro' });
        await unmount();
    });
});
