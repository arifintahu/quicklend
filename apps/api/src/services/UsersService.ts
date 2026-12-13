import { formatUnits, getAddress, maxUint256 } from 'viem';
import type { IUsersService, UserPositionDTO, HealthFactorDTO, UserHistoryDTO } from './interfaces/IUsersService.js';
import type { IUserRepository } from '../repositories/interfaces/IUserRepository.js';
import type { IBlockchainClient, ICacheService } from './MarketsService.js';

/** `UiPoolDataProvider.getUserData` entry: underlying amounts, interest included. */
interface RawUserPosition {
    asset: string;
    symbol: string;
    suppliedBalance: bigint;
    borrowedBalance: bigint;
    isCollateral: boolean;
}

export interface UsersServiceConfig {
    lendingPoolAddress?: `0x${string}`;
    uiDataProviderAddress?: `0x${string}`;
    uiDataProviderAbi: readonly unknown[];
    lendingPoolAbi: readonly unknown[];
    cacheTtl: number;
}

/**
 * Positions and health factor are read from the chain (the source of truth: they include accrued
 * interest and qToken transfers) and cached briefly. History comes from indexed events.
 */
export class UsersService implements IUsersService {
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly chain: IBlockchainClient,
        private readonly cache: ICacheService,
        private readonly cfg: UsersServiceConfig
    ) {}

    async getPositions(address: string): Promise<UserPositionDTO[]> {
        const { lendingPoolAddress, uiDataProviderAddress } = this.cfg;
        if (!lendingPoolAddress || !uiDataProviderAddress) return [];

        const user = getAddress(address);
        const cacheKey = `positions:${user}`;
        const cached = await this.cache.get<UserPositionDTO[]>(cacheKey);
        if (cached) return cached;

        const raw = (await this.chain.readContract({
            address: uiDataProviderAddress,
            abi: this.cfg.uiDataProviderAbi,
            functionName: 'getUserData',
            args: [lendingPoolAddress, user],
        })) as readonly RawUserPosition[];

        const positions = raw
            .filter((p) => p.suppliedBalance > 0n || p.borrowedBalance > 0n)
            .map((p) => ({
                asset: p.asset.toLowerCase(),
                symbol: p.symbol,
                suppliedBalance: p.suppliedBalance.toString(),
                borrowedBalance: p.borrowedBalance.toString(),
                isCollateral: p.isCollateral,
            }));
        await this.cache.set(cacheKey, positions, this.cfg.cacheTtl);
        return positions;
    }

    async getHealthFactor(address: string): Promise<HealthFactorDTO> {
        if (!this.cfg.lendingPoolAddress) return { healthFactor: null, status: 'unknown' };

        const raw = (await this.chain.readContract({
            address: this.cfg.lendingPoolAddress,
            abi: this.cfg.lendingPoolAbi,
            functionName: 'getUserHealthFactor',
            args: [getAddress(address)],
        })) as bigint;

        // The pool returns uint256 max for accounts without debt.
        if (raw === maxUint256) return { healthFactor: null, status: 'safe' };

        const healthFactor = Number(formatUnits(raw, 18));
        const status: HealthFactorDTO['status'] =
            healthFactor >= 1.5 ? 'safe' : healthFactor >= 1.2 ? 'warning' : 'danger';
        return { healthFactor, status };
    }

    async getHistory(address: string, page: number, limit: number): Promise<UserHistoryDTO> {
        const offset = (page - 1) * limit;
        const events = await this.userRepository.findEventsByAddress(address, limit, offset);

        return {
            data: events.map((e) => ({
                txHash: e.txHash,
                blockNumber: e.blockNumber?.toString(),
                eventName: e.eventName,
                asset: e.asset,
                amount: e.amount,
                timestamp: e.createdAt,
            })),
            pagination: { page, limit },
        };
    }
}
