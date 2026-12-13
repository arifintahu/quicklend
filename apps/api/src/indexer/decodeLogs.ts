import { decodeEventLog, zeroAddress, type Log } from 'viem';
import { LENDING_POOL_EVENTS, QTOKEN_TRANSFER_EVENT } from './abi.js';
import type { DecodedEvent } from './interfaces/IEventProcessor.js';

/**
 * Turns raw logs from the pool and its qTokens into the events the processor stores.
 *
 * - Pool logs decode against the LendingPool event ABI.
 * - qToken `Transfer` logs between two users become `qTokenTransferOut` (sender) and
 *   `qTokenTransferIn` (recipient), amounts in qToken shares. Mints and burns are covered by
 *   Supply/Withdraw, and liquidation seizures by Liquidate, so those are skipped.
 *
 * @param qTokenToAsset lower-cased qToken address -> lower-cased underlying asset
 */
export function decodeLogs(
    logs: readonly Log[],
    poolAddress: string,
    qTokenToAsset: ReadonlyMap<string, string>
): DecodedEvent[] {
    const pool = poolAddress.toLowerCase();
    const liquidationTxs = new Set<string>();
    const poolEvents: { log: Log; eventName: string; args: Record<string, unknown> }[] = [];

    for (const log of logs) {
        if (log.address.toLowerCase() !== pool) continue;
        try {
            const decoded = decodeEventLog({ abi: LENDING_POOL_EVENTS, data: log.data, topics: log.topics });
            poolEvents.push({ log, eventName: decoded.eventName, args: decoded.args as Record<string, unknown> });
            if (decoded.eventName === 'Liquidate' && log.transactionHash) liquidationTxs.add(log.transactionHash);
        } catch {
            // Not one of our events (e.g. OwnershipTransferred from a newer ABI): ignore.
        }
    }

    const out: DecodedEvent[] = [];
    for (const log of logs) {
        const address = log.address.toLowerCase();
        if (address === pool) {
            const decoded = poolEvents.find((e) => e.log === log);
            if (decoded) out.push(decoded);
            continue;
        }

        const asset = qTokenToAsset.get(address);
        if (!asset) continue;
        let args: { from: string; to: string; value: bigint };
        try {
            const decoded = decodeEventLog({ abi: [QTOKEN_TRANSFER_EVENT], data: log.data, topics: log.topics });
            args = decoded.args as unknown as typeof args;
        } catch {
            continue;
        }
        if (args.from === zeroAddress || args.to === zeroAddress) continue;
        if (log.transactionHash && liquidationTxs.has(log.transactionHash)) continue;

        out.push({ eventName: 'qTokenTransferOut', args: { user: args.from, asset, amount: args.value, to: args.to }, log });
        out.push({ eventName: 'qTokenTransferIn', args: { user: args.to, asset, amount: args.value, from: args.from }, log });
    }
    return out;
}
