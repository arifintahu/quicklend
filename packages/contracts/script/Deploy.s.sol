// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Script, console } from "forge-std/Script.sol";
import { VmSafe } from "forge-std/Vm.sol";

import { LendingPool } from "../src/core/LendingPool.sol";
import { InterestRateModel } from "../src/core/InterestRateModel.sol";
import { UiPoolDataProvider } from "../src/periphery/UiPoolDataProvider.sol";
import { ChainlinkPriceOracle } from "../src/oracles/ChainlinkPriceOracle.sol";
import { MockAggregatorV3 } from "../src/mocks/MockAggregatorV3.sol";
import { MockERC20 } from "../src/mocks/MockERC20.sol";

/**
 * @notice Deploys the protocol from `deployments/config/<NETWORK>.json` and records the
 *         addresses in `deployments/<chainId>.json`.
 *
 *   NETWORK=local        forge script script/Deploy.s.sol --rpc-url localhost --broadcast ...
 *   NETWORK=base-sepolia forge script script/Deploy.s.sol --rpc-url base_sepolia --broadcast --verify ...
 *
 * Per asset: `feed` = zero address deploys an owner-controlled MockAggregatorV3 at `mockPrice`
 * (8 decimals); otherwise the Chainlink feed is used. Test tokens (MockERC20 with a rate-limited
 * faucet) are always deployed. `seedSupply` > 0 mints and supplies that much as initial liquidity.
 * Each market gets its own kinked InterestRateModel from `rates`, and optional `supplyCap` /
 * `borrowCap` (underlying units, 0 = none).
 * Optional env OWNER starts a two-step ownership transfer of the pool and oracle (new owner must
 * call acceptOwnership).
 */
contract DeployScript is Script {
    struct AssetConfig {
        string symbol;
        string name;
        uint8 decimals;
        address feed;
        uint32 heartbeat;
        int256 mockPrice;
        uint256 ltv;
        uint256 liqThreshold;
        uint256 liqBonus;
        uint256 faucetAmount;
        uint256 seedSupply;
        uint256 supplyCap;
        uint256 borrowCap;
        // kinked rate curve (WAD annual rates)
        uint256 baseRate;
        uint256 slope1;
        uint256 slope2;
        uint256 optimalUtilization;
        uint256 reserveFactor;
    }

    string internal json;
    string internal outKey = "deployment";

    function run() external {
        string memory network = vm.envOr("NETWORK", string("local"));
        json = vm.readFile(string.concat(vm.projectRoot(), "/deployments/config/", network, ".json"));
        require(vm.parseJsonUint(json, ".chainId") == block.chainid, "config chainId != RPC chainId");

        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();

        ChainlinkPriceOracle oracle =
            new ChainlinkPriceOracle(deployer, vm.parseJsonAddress(json, ".sequencerUptimeFeed"));
        LendingPool pool = new LendingPool(address(oracle));
        UiPoolDataProvider uiDataProvider = new UiPoolDataProvider();

        vm.serializeString(outKey, "network", network);
        vm.serializeUint(outKey, "chainId", block.chainid);
        vm.serializeUint(outKey, "startBlock", block.number);
        vm.serializeAddress(outKey, "deployer", deployer);
        vm.serializeAddress(outKey, "lendingPool", address(pool));
        vm.serializeAddress(outKey, "uiPoolDataProvider", address(uiDataProvider));
        vm.serializeAddress(outKey, "priceOracle", address(oracle));

        string memory tokensJson;
        string memory ratesJson;
        for (uint256 i = 0; vm.keyExistsJson(json, string.concat(".assets[", vm.toString(i), "]")); i++) {
            AssetConfig memory a = _readAsset(i);
            (address token, address irModel) = _deployAsset(pool, oracle, a, deployer);
            tokensJson = vm.serializeAddress("tokens", a.symbol, token);
            ratesJson = vm.serializeAddress("interestRateModels", a.symbol, irModel);
        }
        vm.serializeString(outKey, "interestRateModels", ratesJson);
        string memory out = vm.serializeString(outKey, "tokens", tokensJson);

        address newOwner = vm.envOr("OWNER", address(0));
        if (newOwner != address(0) && newOwner != deployer) {
            pool.transferOwnership(newOwner);
            oracle.transferOwnership(newOwner);
        }

        vm.stopBroadcast();

        // Dry runs (no --broadcast) must not overwrite a real deployment record.
        if (!vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) {
            console.log("Simulation only: deployment record not written");
            return;
        }
        string memory path = string.concat(vm.projectRoot(), "/deployments/", vm.toString(block.chainid), ".json");
        vm.writeJson(out, path);
        console.log("Deployment written to", path);

        // Local chain: also emit a dotenv file the Docker services source at startup.
        if (block.chainid == 31_337) _writeLocalEnv(pool, uiDataProvider, oracle);
    }

    function _writeLocalEnv(LendingPool pool, UiPoolDataProvider ui, ChainlinkPriceOracle oracle) internal {
        string memory envPath = string.concat(vm.projectRoot(), "/deployments/31337.env");
        string memory env = string.concat(
            "LENDING_POOL_ADDRESS=",
            vm.toString(address(pool)),
            "\nUI_DATA_PROVIDER_ADDRESS=",
            vm.toString(address(ui)),
            "\nPRICE_ORACLE_ADDRESS=",
            vm.toString(address(oracle)),
            "\nNEXT_PUBLIC_LENDING_POOL_ADDRESS=",
            vm.toString(address(pool)),
            "\nNEXT_PUBLIC_UI_DATA_PROVIDER_ADDRESS=",
            vm.toString(address(ui)),
            "\nNEXT_PUBLIC_PRICE_ORACLE_ADDRESS=",
            vm.toString(address(oracle)),
            "\n"
        );
        vm.writeFile(envPath, env);
    }

    function _deployAsset(LendingPool pool, ChainlinkPriceOracle oracle, AssetConfig memory a, address deployer)
        internal
        returns (address, address)
    {
        InterestRateModel irModel =
            new InterestRateModel(a.baseRate, a.slope1, a.slope2, a.optimalUtilization, a.reserveFactor);
        MockERC20 token = new MockERC20(a.name, a.symbol, a.decimals, a.faucetAmount);

        address feed = a.feed;
        if (feed == address(0)) {
            feed = address(
                new MockAggregatorV3(deployer, 8, string.concat(a.symbol, " / USD (mock)"), a.mockPrice, true)
            );
        }
        oracle.setFeed(address(token), feed, a.heartbeat);

        pool.initMarket(
            address(token),
            address(irModel),
            a.ltv,
            a.liqThreshold,
            a.liqBonus,
            string.concat("QuickLend ", a.symbol),
            string.concat("q", a.symbol)
        );

        if (a.supplyCap > 0 || a.borrowCap > 0) pool.setMarketCaps(address(token), a.supplyCap, a.borrowCap);

        if (a.seedSupply > 0) {
            token.mint(deployer, a.seedSupply);
            token.approve(address(pool), a.seedSupply);
            pool.supply(address(token), a.seedSupply);
        }

        console.log(a.symbol, address(token), feed);
        return (address(token), address(irModel));
    }

    function _readAsset(uint256 i) internal view returns (AssetConfig memory a) {
        string memory p = string.concat(".assets[", vm.toString(i), "]");
        a.symbol = vm.parseJsonString(json, string.concat(p, ".symbol"));
        a.name = vm.parseJsonString(json, string.concat(p, ".name"));
        a.decimals = uint8(vm.parseJsonUint(json, string.concat(p, ".decimals")));
        a.feed = vm.parseJsonAddress(json, string.concat(p, ".feed"));
        a.heartbeat = uint32(vm.parseJsonUint(json, string.concat(p, ".heartbeat")));
        a.mockPrice = int256(vm.parseJsonUint(json, string.concat(p, ".mockPrice")));
        a.ltv = vm.parseJsonUint(json, string.concat(p, ".ltv"));
        a.liqThreshold = vm.parseJsonUint(json, string.concat(p, ".liqThreshold"));
        a.liqBonus = vm.parseJsonUint(json, string.concat(p, ".liqBonus"));
        a.faucetAmount = vm.parseJsonUint(json, string.concat(p, ".faucetAmount"));
        a.seedSupply = vm.parseJsonUint(json, string.concat(p, ".seedSupply"));
        a.supplyCap = vm.parseJsonUint(json, string.concat(p, ".supplyCap"));
        a.borrowCap = vm.parseJsonUint(json, string.concat(p, ".borrowCap"));
        a.baseRate = vm.parseJsonUint(json, string.concat(p, ".rates.baseRate"));
        a.slope1 = vm.parseJsonUint(json, string.concat(p, ".rates.slope1"));
        a.slope2 = vm.parseJsonUint(json, string.concat(p, ".rates.slope2"));
        a.optimalUtilization = vm.parseJsonUint(json, string.concat(p, ".rates.optimalUtilization"));
        a.reserveFactor = vm.parseJsonUint(json, string.concat(p, ".rates.reserveFactor"));
    }
}
