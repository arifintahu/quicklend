import { test, expect } from '@playwright/test';

test.describe('Page Navigation', () => {
    test('dashboard page loads', async ({ page }) => {
        await page.goto('/');
        await expect(page).toHaveTitle(/QuickLend/i);
    });

    test('dashboard shows the safety runway', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'Safety runway' })).toBeVisible();
    });

    test('dashboard shows connect wallet prompt when disconnected', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByText('Connect your wallet to see how far you are from liquidation.')).toBeVisible();
    });

    test('dashboard shows Net APY card', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByText('Net APY')).toBeVisible();
    });

    test('dashboard shows net worth and borrow room', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByText('Net worth', { exact: true })).toBeVisible();
        await expect(page.getByText('You can still borrow', { exact: true })).toBeVisible();
    });

    test('navigates to portfolio page', async ({ page }) => {
        await page.goto('/portfolio');
        await expect(page.getByRole('heading', { name: 'Portfolio', level: 1 })).toBeVisible();
    });

    test('portfolio asks to connect without a wallet', async ({ page }) => {
        await page.goto('/portfolio');
        await expect(page.getByRole('heading', { name: 'Connect your wallet to see your portfolio.' })).toBeVisible();
    });

    test('navigates to markets page', async ({ page }) => {
        await page.goto('/markets');
        await expect(page.getByText('Total market size', { exact: true })).toBeVisible();
        await expect(page.getByText('Total available', { exact: true })).toBeVisible();
        await expect(page.getByText('Total borrows', { exact: true })).toBeVisible();
    });

    test('markets page has search functionality', async ({ page }) => {
        await page.goto('/markets');
        await expect(page.getByLabel('Search assets')).toBeVisible();
    });

    test('history asks to connect without a wallet', async ({ page }) => {
        await page.goto('/history');
        await expect(page.getByRole('heading', { name: 'Connect your wallet to see your history.' })).toBeVisible();
    });
});

test.describe('Sidebar Navigation', () => {
    test('main navigation is visible on desktop', async ({ page }) => {
        await page.goto('/');
        // The dashboard uses a top navigation bar; other pages still use the sidebar
        const sidebar = page.locator('aside, nav').first();
        await expect(sidebar).toBeVisible();
    });

    test('can navigate between pages using sidebar links', async ({ page }) => {
        // Dismiss WelcomeModal so the sidebar links are not blocked by the overlay
        await page.addInitScript(() => {
            localStorage.setItem('quicklend_welcomed', '1');
        });
        await page.goto('/');

        // Click Portfolio link if available
        const portfolioLink = page.getByRole('link', { name: /portfolio/i });
        if (await portfolioLink.isVisible()) {
            await portfolioLink.click();
            await expect(page).toHaveURL(/portfolio/);
            await expect(page.getByRole('heading', { name: 'Portfolio', level: 1 })).toBeVisible();
        }
    });
});

test.describe('Responsive Layout', () => {
    test('renders correctly on mobile viewport', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'Safety runway' })).toBeVisible();
    });

    test('renders correctly on tablet viewport', async ({ page }) => {
        await page.setViewportSize({ width: 768, height: 1024 });
        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'Safety runway' })).toBeVisible();
    });
});
