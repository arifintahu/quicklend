import { describe, it, expect } from 'vitest';
import { encodeAbiParameters, encodeEventTopics, zeroAddress, type Log } from 'viem';
import { decodeLogs } from '../../indexer/decodeLogs.js';
import { LENDING_POOL_EVENTS, QTOKEN_TRANSFER_EVENT } from '../../indexer/abi.js';

const POOL = '0x00000000000000000000000000000000000000a1' as const;
const QTOKEN = '0x00000000000000000000000000000000000000c3' as const;
const ASSET = '0x00000000000000000000000000000000000000d4' as const;
const ALICE = '0x1111111111111111111111111111111111111111' as const;
const BOB = '0x2222222222222222222222222222222222222222' as const;
const qTokens = new Map([[QTOKEN, ASSET]]);

let logIndex = 0;
function makeLog(address: string, topics: readonly (`0x${string}` | `0x${string}`[] | null)[], data: `0x${string}`, tx = '0xaa'): Log {
    return {
        address,
        topics: topics as Log['topics'],
        data,
        blockNumber: 1n,
        transactionHash: tx as `0x${string}`,
        logIndex: logIndex++,
        blockHash: '0xbb',
        transactionIndex: 0,
        removed: false,
    } as unknown as Log;
}

function transferLog(from: `0x${string}`, to: `0x${string}`, value: bigint, tx?: string) {
    const topics = encodeEventTopics({ abi: [QTOKEN_TRANSFER_EVENT], eventName: 'Transfer', args: { from, to } });
    return makeLog(QTOKEN, topics, encodeAbiParameters([{ type: 'uint256' }], [value]), tx);
}

function supplyLog(user: `0x${string}`, amount: bigint, tx?: string) {
    const topics = encodeEventTopics({ abi: LENDING_POOL_EVENTS, eventName: 'Supply', args: { asset: ASSET, user } });
    return makeLog(POOL, topics, encodeAbiParameters([{ type: 'uint256' }], [amount]), tx);
}

function liquidateLog(tx: string) {
    const topics = encodeEventTopics({
        abi: LENDING_POOL_EVENTS,
        eventName: 'Liquidate',
        args: { collateralAsset: ASSET, debtAsset: ASSET, user: ALICE },
    });
    const data = encodeAbiParameters(
        [{ type: 'uint256' }, { type: 'uint256' }, { type: 'address' }],
        [1n, 2n, BOB]
    );
    return makeLog(POOL, topics, data, tx);
}

describe('decodeLogs', () => {
    it('decodes pool events', () => {
        const events = decodeLogs([supplyLog(ALICE, 500n)], POOL, qTokens);
        expect(events).toHaveLength(1);
        expect(events[0].eventName).toBe('Supply');
        expect(events[0].args.amount).toBe(500n);
    });

    it('turns a user-to-user qToken transfer into an out and an in event', () => {
        const events = decodeLogs([transferLog(ALICE, BOB, 7n)], POOL, qTokens);
        expect(events.map((e) => [e.eventName, e.args.user, e.args.asset, e.args.amount])).toEqual([
            ['qTokenTransferOut', ALICE, ASSET, 7n],
            ['qTokenTransferIn', BOB, ASSET, 7n],
        ]);
    });

    it('skips mints, burns and liquidation seizures', () => {
        const events = decodeLogs(
            [
                transferLog(zeroAddress, ALICE, 1n),
                transferLog(ALICE, zeroAddress, 1n),
                transferLog(ALICE, BOB, 3n, '0xliq'),
                liquidateLog('0xliq'),
            ],
            POOL,
            qTokens
        );
        expect(events.map((e) => e.eventName)).toEqual(['Liquidate']);
    });

    it('ignores logs from unknown addresses', () => {
        const unknown = { ...transferLog(ALICE, BOB, 1n), address: '0x00000000000000000000000000000000000000ff' };
        expect(decodeLogs([unknown as Log], POOL, qTokens)).toEqual([]);
    });
});
