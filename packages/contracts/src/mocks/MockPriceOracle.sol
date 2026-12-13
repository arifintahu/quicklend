// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";

import { IPriceOracle } from "../interfaces/IPriceOracle.sol";

/// @notice Owner-set WAD prices. Unit tests only; deployments use ChainlinkPriceOracle.
contract MockPriceOracle is IPriceOracle, Ownable {
    mapping(address => uint256) public prices;

    constructor() Ownable(msg.sender) { }

    function setPrice(address asset, uint256 price) external onlyOwner {
        prices[asset] = price;
    }

    function getAssetPrice(address asset) external view override returns (uint256) {
        return prices[asset];
    }
}
