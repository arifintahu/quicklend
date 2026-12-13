import 'dotenv/config';
import { getDeployment } from '@quicklend/contracts';

const chainId = parseInt(process.env.CHAIN_ID || '31337', 10);
// Committed deployment record for the chain (testnets); env vars override it.
const deployment = getDeployment(chainId);

// Server
export const config = {
    port: parseInt(process.env.PORT || '3001', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    isDev: process.env.NODE_ENV !== 'production',

    // Database
    databaseUrl: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/quicklend',

    // Redis
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',

    // Blockchain
    rpcUrl: process.env.RPC_URL || 'http://127.0.0.1:8545',
    chainId,
    /** First block to index; defaults to the deployment block so testnets don't backfill from genesis. */
    startBlock: BigInt(process.env.START_BLOCK || deployment?.startBlock || 0),

    // Contracts
    lendingPoolAddress: (process.env.LENDING_POOL_ADDRESS || deployment?.lendingPool) as `0x${string}` | undefined,
    uiDataProviderAddress: (process.env.UI_DATA_PROVIDER_ADDRESS || deployment?.uiPoolDataProvider) as
        | `0x${string}`
        | undefined,

    // CORS
    corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000').split(','),

    // Rate Limiting
    rateLimit: {
        max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
        timeWindow: parseInt(process.env.RATE_LIMIT_WINDOW || '60000', 10),
    },

    // Indexer
    indexer: {
        /** Blocks to wait before indexing, so short reorganizations never reach the database. */
        confirmations: parseInt(process.env.CONFIRMATIONS || (chainId === 31337 ? '0' : '3'), 10),
        pollIntervalMs: parseInt(process.env.INDEXER_POLL_INTERVAL_MS || '4000', 10),
    },
} as const;

export type Config = typeof config;
