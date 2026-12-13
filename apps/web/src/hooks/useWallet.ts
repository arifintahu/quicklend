'use client';

import { useAccount, useDisconnect, useSwitchChain } from 'wagmi';
import { useConnectModal, useAccountModal } from '@rainbow-me/rainbowkit';
import { appChain } from '@/lib/wagmi';

export function useWallet() {
  const { address, isConnected, isConnecting, isReconnecting, chain } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { openAccountModal } = useAccountModal();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitchingChain } = useSwitchChain();

  return {
    address,
    chain,
    isConnected,
    isConnecting: isConnecting || isReconnecting,
    openConnectModal,
    openAccountModal,
    disconnect,
    /** Asks the wallet to move to the app's chain (and to add it, if the wallet does not know it). */
    switchToAppChain: () => switchChain({ chainId: appChain.id }),
    isSwitchingChain,
    displayAddress: address
      ? `${address.slice(0, 6)}...${address.slice(-4)}`
      : null,
  };
}
