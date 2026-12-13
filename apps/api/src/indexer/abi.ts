// ABIs come from the generated @quicklend/contracts package so they always match the deployed contracts.
import { lendingPoolAbi, uiPoolDataProviderAbi } from '@quicklend/contracts';

export const LENDING_POOL_EVENTS = lendingPoolAbi.filter((item) => item.type === 'event');
export const UI_POOL_DATA_PROVIDER_ABI = uiPoolDataProviderAbi;
