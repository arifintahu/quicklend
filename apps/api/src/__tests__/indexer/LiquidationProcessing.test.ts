import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Log } from 'viem';

const insertValues = vi.fn().mockResolvedValue(undefined);
vi.mock('../../db/index.js', () => ({
    db: { insert: vi.fn(() => ({ values: insertValues })) },
    schema: { liquidationLogs: 'liquidationLogs' },
}));

const { EventProcessor } = await import('../../indexer/processor.js');

const log = { transactionHash: '0xtx', blockNumber: 7n, logIndex: 1 } as unknown as Log;

function makeRepos() {
    return {
        eventRepo: {
            insertEvent: vi.fn().mockResolvedValue(undefined),
            findIndexerState: vi.fn(),
            saveIndexerState: vi.fn(),
        },
        userRepo: {
            findPositionsByAddress: vi.fn(),
            findFirstPositionByAddress: vi.fn(),
            findEventsByAddress: vi.fn(),
            upsertPosition: vi.fn().mockResolvedValue(undefined),
        },
    };
}

describe('EventProcessor liquidation events', () => {
    let repos: ReturnType<typeof makeRepos>;

    beforeEach(() => {
        insertValues.mockClear();
        repos = makeRepos();
    });

    it('records debt and collateral assets separately and updates borrower, liquidator and debt', async () => {
        const processor = new EventProcessor(repos.eventRepo, repos.userRepo);
        await processor.process({
            eventName: 'Liquidate',
            args: {
                collateralAsset: '0xWETH',
                debtAsset: '0xUSDC',
                user: '0xBorrower',
                debtCovered: 500n,
                collateralSeized: 2n,
                liquidator: '0xLiquidator',
            },
            log,
        });

        expect(insertValues).toHaveBeenCalledWith({
            txHash: '0xtx',
            liquidator: '0xliquidator',
            userLiquidated: '0xborrower',
            collateralAsset: '0xweth',
            debtAsset: '0xusdc',
            debtCovered: '500',
            collateralSeized: '2',
        });
        const upserts = repos.userRepo.upsertPosition.mock.calls;
        expect(upserts).toContainEqual(['0xborrower', '0xweth', { suppliedDelta: -2n }]);
        expect(upserts).toContainEqual(['0xliquidator', '0xweth', { suppliedDelta: 2n }]);
        expect(upserts).toContainEqual(['0xborrower', '0xusdc', { borrowedDelta: -500n }]);

        const raw = repos.eventRepo.insertEvent.mock.calls[0][0];
        expect(raw.asset).toBe('0xweth');
        expect(raw.amount).toBe('500');
    });

    it('clears written-off bad debt from the borrower position', async () => {
        const processor = new EventProcessor(repos.eventRepo, repos.userRepo);
        await processor.process({
            eventName: 'BadDebtWrittenOff',
            args: { asset: '0xUSDC', user: '0xBorrower', debt: 42n, coveredByReserves: 10n },
            log,
        });
        expect(repos.userRepo.upsertPosition).toHaveBeenCalledWith('0xborrower', '0xusdc', { borrowedDelta: -42n });
    });
});
