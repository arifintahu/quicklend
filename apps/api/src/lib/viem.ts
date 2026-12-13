import { createPublicClient, http } from 'viem';
import { anvil, baseSepolia, bscTestnet, sepolia } from 'viem/chains';
import { config } from '../config/index.js';

const chainMap = {
    31337: anvil,
    84532: baseSepolia,
    11155111: sepolia,
    97: bscTestnet,
} as const;

const chain = chainMap[config.chainId as keyof typeof chainMap] || anvil;

export const publicClient = createPublicClient({
    chain,
    transport: http(config.rpcUrl),
});

export { config };
