export interface FormattedMarket {
    asset: string;
    symbol: string;
    decimals: number;
    ltv: string;
    liqThreshold: string;
    supplyAPY: string;
    borrowAPY: string;
    supplyAPR: string;
    borrowAPR: string;
    totalSupplied: string;
    totalBorrowed: string;
    availableLiquidity: string;
    priceUsd: string;
    priceAvailable: boolean;
    supplyCap: string | null;
    borrowCap: string | null;
    borrowFrozen: boolean;
}

export interface IMarketsService {
    getAllMarkets(): Promise<FormattedMarket[]>;
    getMarketByAsset(asset: string): Promise<FormattedMarket | null>;
}
