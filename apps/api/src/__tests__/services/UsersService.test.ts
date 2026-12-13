import { describe, it, expect, beforeEach, vi } from 'vitest';
import { maxUint256 } from 'viem';
import { UsersService } from '../../services/UsersService.js';
import type { IUserRepository } from '../../repositories/interfaces/IUserRepository.js';
import type { IBlockchainClient, ICacheService } from '../../services/MarketsService.js';
import type { Event } from '../../db/schema.js';

const POOL = '0x00000000000000000000000000000000000000a1' as const;
const UI = '0x00000000000000000000000000000000000000b2' as const;
const USER = '0x1111111111111111111111111111111111111111';

function makeEvent(overrides: Partial<Event> = {}): Event {
    return {
        id: 1,
        txHash: '0xtx123',
        blockNumber: 100n,
        logIndex: 0,
        eventName: 'Supply',
        userAddress: '0xabc',
        asset: '0xtoken',
        amount: '1000',
        data: null,
        createdAt: new Date('2024-01-01'),
        ...overrides,
    };
}

function makeRepository(): IUserRepository {
    return {
        findEventsByAddress: vi.fn().mockResolvedValue([makeEvent()]),
        upsertPosition: vi.fn().mockResolvedValue(undefined),
    };
}

function makeCache(): ICacheService {
    const store = new Map<string, unknown>();
    return {
        get: async <T>(key: string) => (store.has(key) ? (store.get(key) as T) : null),
        set: async (key: string, value: unknown) => void store.set(key, value),
    };
}

describe('UsersService', () => {
    let repo: IUserRepository;
    let readContract: ReturnType<typeof vi.fn>;
    let chain: IBlockchainClient;
    let cache: ICacheService;
    let service: UsersService;

    beforeEach(() => {
        repo = makeRepository();
        readContract = vi.fn();
        chain = { readContract } as unknown as IBlockchainClient;
        cache = makeCache();
        service = new UsersService(repo, chain, cache, {
            lendingPoolAddress: POOL,
            uiDataProviderAddress: UI,
            uiDataProviderAbi: [],
            lendingPoolAbi: [],
            cacheTtl: 10,
        });
    });

    describe('getPositions (chain read)', () => {
        it('returns live balances, drops empty markets and caches the result', async () => {
            readContract.mockResolvedValue([
                { asset: '0xAAA', symbol: 'USDC', suppliedBalance: 1_000_500n, borrowedBalance: 0n, isCollateral: true },
                { asset: '0xBBB', symbol: 'WETH', suppliedBalance: 0n, borrowedBalance: 0n, isCollateral: false },
                { asset: '0xCCC', symbol: 'WBTC', suppliedBalance: 0n, borrowedBalance: 42n, isCollateral: false },
            ]);

            const result = await service.getPositions(USER);
            expect(result).toEqual([
                { asset: '0xaaa', symbol: 'USDC', suppliedBalance: '1000500', borrowedBalance: '0', isCollateral: true },
                { asset: '0xccc', symbol: 'WBTC', suppliedBalance: '0', borrowedBalance: '42', isCollateral: false },
            ]);
            expect(readContract).toHaveBeenCalledWith(
                expect.objectContaining({ address: UI, functionName: 'getUserData', args: [POOL, USER] })
            );

            await service.getPositions(USER);
            expect(readContract).toHaveBeenCalledOnce();
        });

        it('returns nothing when contracts are not configured', async () => {
            const unconfigured = new UsersService(repo, chain, cache, {
                uiDataProviderAbi: [],
                lendingPoolAbi: [],
                cacheTtl: 10,
            });
            expect(await unconfigured.getPositions(USER)).toEqual([]);
            expect(readContract).not.toHaveBeenCalled();
        });

        it('propagates chain errors instead of pretending there are no positions', async () => {
            readContract.mockRejectedValue(new Error('rpc down'));
            await expect(service.getPositions(USER)).rejects.toThrow('rpc down');
        });
    });

    describe('getHealthFactor (chain read)', () => {
        it.each([
            [2_500000000000000000n, 2.5, 'safe'],
            [1_300000000000000000n, 1.3, 'warning'],
            [900000000000000000n, 0.9, 'danger'],
        ])('maps %s to %s / %s', async (raw, hf, status) => {
            readContract.mockResolvedValue(raw);
            expect(await service.getHealthFactor(USER)).toEqual({ healthFactor: hf, status });
        });

        it('reports no debt as safe with a null health factor', async () => {
            readContract.mockResolvedValue(maxUint256);
            expect(await service.getHealthFactor(USER)).toEqual({ healthFactor: null, status: 'safe' });
        });
    });

    describe('getHistory', () => {
        it('returns paginated history', async () => {
            const result = await service.getHistory('0xabc', 1, 20);
            expect(result.data).toHaveLength(1);
            expect(result.pagination).toEqual({ page: 1, limit: 20 });
        });

        it('calculates correct offset: page 2, limit 10 → offset 10', async () => {
            await service.getHistory('0xabc', 2, 10);
            expect(repo.findEventsByAddress).toHaveBeenCalledWith('0xabc', 10, 10);
        });

        it('maps event fields to TransactionDTO', async () => {
            const result = await service.getHistory('0xabc', 1, 20);
            const dto = result.data[0];
            expect(dto.txHash).toBe('0xtx123');
            expect(dto.eventName).toBe('Supply');
            expect(dto.blockNumber).toBe('100');
        });
    });
});
