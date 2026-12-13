'use client';

import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { type Chain, anvil, baseSepolia, bscTestnet, sepolia } from 'wagmi/chains';
import { CHAIN_ID } from '@/lib/contracts';

/** Chains QuickLend ships configs for. The app runs on exactly one, picked by NEXT_PUBLIC_CHAIN_ID. */
const SUPPORTED_CHAINS: Record<number, Chain> = {
  [anvil.id]: anvil,
  [baseSepolia.id]: baseSepolia,
  [sepolia.id]: sepolia,
  [bscTestnet.id]: bscTestnet,
};

const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL;
const chainName = process.env.NEXT_PUBLIC_CHAIN_NAME;
const blockExplorerUrl = process.env.NEXT_PUBLIC_BLOCK_EXPLORER_URL;

const baseChain: Chain = SUPPORTED_CHAINS[CHAIN_ID] ?? {
  ...anvil,
  id: CHAIN_ID,
  name: chainName || `Chain ${CHAIN_ID}`,
};

/** The single chain the app reads from and writes to; RainbowKit prompts wallets on other networks to switch. */
export const appChain: Chain = {
  ...baseChain,
  ...(chainName ? { name: chainName } : {}),
  ...(rpcUrl ? { rpcUrls: { default: { http: [rpcUrl] } } } : {}),
  ...(blockExplorerUrl
    ? { blockExplorers: { default: { name: chainName || baseChain.name, url: blockExplorerUrl } } }
    : {}),
};

/** Testnets and local chains get the test-token faucet. */
export const IS_TEST_NETWORK = appChain.testnet === true || CHAIN_ID === anvil.id;

export const wagmiConfig = getDefaultConfig({
  appName: 'QuickLend',
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || 'd419fa909b9a2764bfa119296674f667',
  chains: [appChain],
  ssr: true,
});
