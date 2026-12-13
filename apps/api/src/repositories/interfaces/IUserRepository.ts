import type { Event } from '../../db/schema.js';

export interface PositionUpdate {
    suppliedDelta?: bigint;
    borrowedDelta?: bigint;
    isCollateral?: boolean;
}

export interface IUserRepository {
    findEventsByAddress(address: string, limit: number, offset: number): Promise<Event[]>;
    upsertPosition(userAddress: string, asset: string, update: PositionUpdate): Promise<void>;
}
