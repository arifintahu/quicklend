import { publicClient } from '../lib/viem.js';
import { config } from '../config/index.js';
import { LENDING_POOL_ABI } from './abi.js';
import { decodeLogs } from './decodeLogs.js';
import { EventProcessor } from './processor.js';
import { startSnapshotJob, stopSnapshotJob } from './snapshots.js';
import { EventRepository } from '../repositories/EventRepository.js';
import { UserRepository } from '../repositories/UserRepository.js';
import type { IEventProcessor } from './interfaces/IEventProcessor.js';

const BATCH_SIZE = 1000n;

/**
 * Indexes LendingPool and qToken events into PostgreSQL.
 *
 * One polling loop handles both catch-up and live updates, and only reads blocks at least
 * `config.indexer.confirmations` deep, so short chain reorganizations never reach the database.
 * Event inserts are idempotent (unique on tx hash, log index and event name), so re-processing a
 * range after a crash cannot double-count.
 */
export class EventIndexer {
    private isRunning = false;
    private timer: NodeJS.Timeout | null = null;
    private readonly processor: IEventProcessor;
    private readonly eventRepository: EventRepository;
    /** lower-cased qToken address -> lower-cased underlying asset */
    private readonly qTokenToAsset = new Map<string, string>();

    constructor(processor?: IEventProcessor) {
        this.eventRepository = new EventRepository();
        this.processor = processor ?? new EventProcessor(this.eventRepository, new UserRepository());
    }

    async start(): Promise<void> {
        if (!config.lendingPoolAddress) {
            console.warn('[Indexer] LendingPool address not configured, skipping indexer');
            return;
        }

        this.isRunning = true;
        console.log(
            `[Indexer] Starting for LendingPool ${config.lendingPoolAddress} ` +
                `(chain ${config.chainId}, ${config.indexer.confirmations} confirmations)`
        );

        await this.loadMarkets();
        await this.syncToSafeHead();
        this.scheduleNext();
        await startSnapshotJob();
    }

    async stop(): Promise<void> {
        this.isRunning = false;
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        stopSnapshotJob();
        console.log('[Indexer] Stopped');
    }

    private scheduleNext(): void {
        if (!this.isRunning) return;
        this.timer = setTimeout(async () => {
            try {
                await this.syncToSafeHead();
            } catch (err) {
                console.error('[Indexer] Sync failed, retrying next tick:', err);
            } finally {
                this.scheduleNext();
            }
        }, config.indexer.pollIntervalMs);
    }

    /** Reads every listed market's qToken so their transfers can be indexed. */
    private async loadMarkets(): Promise<void> {
        const pool = config.lendingPoolAddress!;
        const assets = (await publicClient.readContract({
            address: pool,
            abi: LENDING_POOL_ABI,
            functionName: 'getMarketList',
        })) as readonly `0x${string}`[];
        for (const asset of assets) {
            const market = (await publicClient.readContract({
                address: pool,
                abi: LENDING_POOL_ABI,
                functionName: 'markets',
                args: [asset],
            })) as readonly unknown[];
            this.qTokenToAsset.set(String(market[5]).toLowerCase(), asset.toLowerCase());
        }
    }

    private async lastProcessedBlock(): Promise<bigint> {
        const state = await this.eventRepository.findIndexerState(config.chainId);
        if (state) return state.lastProcessedBlock;
        return config.startBlock > 0n ? config.startBlock - 1n : 0n;
    }

    private async syncToSafeHead(): Promise<void> {
        const head = await publicClient.getBlockNumber();
        const safeHead = head - BigInt(config.indexer.confirmations);
        let last = await this.lastProcessedBlock();

        while (this.isRunning && last < safeHead) {
            const fromBlock = last + 1n;
            const toBlock = fromBlock + BATCH_SIZE - 1n < safeHead ? fromBlock + BATCH_SIZE - 1n : safeHead;

            let events = await this.fetchEvents(fromBlock, toBlock);
            // A market listed in this range adds a qToken we were not watching yet: learn it and
            // re-read the range (inserts are idempotent, so overlap is harmless).
            const newMarkets = events.filter(
                (e) => e.eventName === 'MarketInitialized' && !this.qTokenToAsset.has(String(e.args.qToken).toLowerCase())
            );
            if (newMarkets.length > 0) {
                for (const e of newMarkets) {
                    this.qTokenToAsset.set(String(e.args.qToken).toLowerCase(), String(e.args.asset).toLowerCase());
                }
                events = await this.fetchEvents(fromBlock, toBlock);
            }

            for (const event of events) await this.processor.process(event);

            await this.eventRepository.saveIndexerState(config.chainId, toBlock);
            if (events.length > 0) {
                console.log(`[Indexer] Blocks ${fromBlock}-${toBlock}: ${events.length} events`);
            }
            last = toBlock;
        }
    }

    private async fetchEvents(fromBlock: bigint, toBlock: bigint) {
        const pool = config.lendingPoolAddress!;
        const addresses = [pool, ...this.qTokenToAsset.keys()] as `0x${string}`[];
        const logs = await publicClient.getLogs({ address: addresses, fromBlock, toBlock });
        return decodeLogs(logs, pool, this.qTokenToAsset);
    }
}
