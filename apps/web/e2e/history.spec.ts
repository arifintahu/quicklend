import { test, expect } from '@playwright/test';

test.describe('History Page', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/history');
    });

    test('asks to connect without a wallet', async ({ page }) => {
        await expect(page.getByRole('heading', { name: 'Connect your wallet to see your history.' })).toBeVisible();
    });

    test('does not show table headers in empty state', async ({ page }) => {
        // No wallet means no data, so no table
        await expect(page.getByRole('columnheader', { name: 'Action' })).not.toBeVisible();
    });

    test('does not show pagination in empty state', async ({ page }) => {
        await expect(page.getByRole('button', { name: 'Previous' })).not.toBeVisible();
        await expect(page.getByRole('button', { name: 'Next' })).not.toBeVisible();
    });

    test('page layout renders correctly', async ({ page }) => {
        // Main content area should be visible
        const main = page.locator('main');
        await expect(main).toBeVisible();
    });
});
