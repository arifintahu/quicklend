import type { NewEvent, IndexerState } from '../../db/schema.js';

export interface IEventRepository {
    /** Inserts the event; returns false if it was already stored (same tx hash, log index and name). */
    insertEvent(event: NewEvent): Promise<boolean>;
    findIndexerState(chainId: number): Promise<IndexerState | undefined>;
    saveIndexerState(chainId: number, blockNumber: bigint): Promise<void>;
}
