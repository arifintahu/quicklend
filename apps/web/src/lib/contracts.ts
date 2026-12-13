import { getAddress } from 'viem';
import {
    getDeployment,
    lendingPoolAbi,
    mockErc20Abi,
    uiPoolDataProviderAbi,
} from '@quicklend/contracts';

// ABIs are generated from the Foundry artifacts in @quicklend/contracts (pnpm --filter @quicklend/contracts abi).
export const LENDING_POOL_ABI = lendingPoolAbi;
export const UI_POOL_DATA_PROVIDER_ABI = uiPoolDataProviderAbi;
/** ERC-20 plus the testnet `faucet()` of the QuickLend test tokens. */
export const ERC20_ABI = mockErc20Abi;

export const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID || '31337');

/** Committed deployment record for CHAIN_ID (testnets). NEXT_PUBLIC_* addresses override it. */
const deployment = getDeployment(CHAIN_ID);

const toAddress = (value: string | undefined): `0x${string}` | undefined =>
    value ? getAddress(value) : undefined;

// NEXT_PUBLIC_* must be read with literal property access so Next.js can inline them.
const LENDING_POOL_ADDRESS =
    toAddress(process.env.NEXT_PUBLIC_LENDING_POOL_ADDRESS) ?? deployment?.lendingPool;
const UI_DATA_PROVIDER_ADDRESS =
    toAddress(process.env.NEXT_PUBLIC_UI_DATA_PROVIDER_ADDRESS) ?? deployment?.uiPoolDataProvider;

// Contract addresses - Update these after deployment
// For local Anvil development, these get logged after running Deploy.s.sol
export const getContractAddresses = () => {
    if (!LENDING_POOL_ADDRESS || !UI_DATA_PROVIDER_ADDRESS) {
        console.warn('Contract addresses not set. Deploy the contracts or set NEXT_PUBLIC_* addresses.');
        return null;
    }
    return { lendingPool: LENDING_POOL_ADDRESS, uiDataProvider: UI_DATA_PROVIDER_ADDRESS };
};

export const contracts = {
    lendingPool: {
        address: LENDING_POOL_ADDRESS,
        abi: LENDING_POOL_ABI,
    },
    uiDataProvider: {
        address: UI_DATA_PROVIDER_ADDRESS,
        abi: UI_POOL_DATA_PROVIDER_ABI,
    },
} as const;
