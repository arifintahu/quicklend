// ABIs come from the generated @quicklend/contracts package so they always match the deployed contracts.
import { lendingPoolAbi, qTokenAbi, uiPoolDataProviderAbi } from '@quicklend/contracts';

export const LENDING_POOL_ABI = lendingPoolAbi;
export const LENDING_POOL_EVENTS = lendingPoolAbi.filter((item) => item.type === 'event');
export const UI_POOL_DATA_PROVIDER_ABI = uiPoolDataProviderAbi;

const transferEvent = qTokenAbi.find((item) => item.type === 'event' && item.name === 'Transfer');
if (!transferEvent || transferEvent.type !== 'event') throw new Error('qToken ABI has no Transfer event');
export const QTOKEN_TRANSFER_EVENT = transferEvent;
