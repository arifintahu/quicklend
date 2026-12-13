export type Address = `0x${string}`;

/** Shape of deployments/<chainId>.json written by script/Deploy.s.sol. */
export interface Deployment {
  network: string;
  chainId: number;
  startBlock: number;
  deployer: Address;
  lendingPool: Address;
  uiPoolDataProvider: Address;
  priceOracle: Address;
  /** Kinked rate model per market, keyed by token symbol. */
  interestRateModels: Record<string, Address>;
  tokens: Record<string, Address>;
}
