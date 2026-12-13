// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Test } from "forge-std/Test.sol";

import { LendingPool } from "../../src/core/LendingPool.sol";
import { InterestRateModel } from "../../src/core/InterestRateModel.sol";
import { ChainlinkPriceOracle } from "../../src/oracles/ChainlinkPriceOracle.sol";
import { MockAggregatorV3 } from "../../src/mocks/MockAggregatorV3.sol";
import { MockERC20 } from "../../src/mocks/MockERC20.sol";
import { qToken } from "../../src/tokens/qToken.sol";

/// @notice M-01 PoC: a supplier with ZERO debt cannot withdraw, disable collateral or move qTokens while a
///         feed is stale / the L2 sequencer is down, because _calculateHealth prices every enabled
///         collateral even when there is no debt to compare against. Fixed by the no-debt early return in
///         _calculateHealth; tests assert the safe behavior.
contract AuditOracleOutageDoSTest is Test {
    LendingPool pool;
    ChainlinkPriceOracle oracle;
    MockAggregatorV3 sequencer;
    MockAggregatorV3 usdcFeed;
    MockAggregatorV3 wethFeed;
    MockERC20 usdc;
    MockERC20 weth;

    address alice = makeAddr("alice"); // pure supplier, never borrows
    address bob = makeAddr("bob");

    function setUp() public {
        sequencer = new MockAggregatorV3(address(this), 0, "sequencer", 0, false); // 0 = up, startedAt = now
        vm.warp(block.timestamp + 2 hours); // past the sequencer grace period

        oracle = new ChainlinkPriceOracle(address(this), address(sequencer));
        pool = new LendingPool(address(oracle));
        InterestRateModel irm = new InterestRateModel(0.02e18, 0.1e18, 0, 1e18, 0.1e18);
        usdc = new MockERC20("USD Coin", "USDC", 6, 0);
        weth = new MockERC20("Wrapped Ether", "WETH", 18, 0);
        usdcFeed = new MockAggregatorV3(address(this), 8, "USDC/USD", 1e8, true);
        wethFeed = new MockAggregatorV3(address(this), 8, "WETH/USD", 2000e8, false); // real-feed-like timing
        oracle.setFeed(address(usdc), address(usdcFeed), 86_400);
        oracle.setFeed(address(weth), address(wethFeed), 3600);
        pool.initMarket(address(usdc), address(irm), 0.8e18, 0.85e18, 0.05e18, "qUSDC", "qUSDC");
        pool.initMarket(address(weth), address(irm), 0.75e18, 0.8e18, 0.05e18, "qWETH", "qWETH");

        usdc.mint(alice, 10_000e6);
        weth.mint(alice, 10e18);
        vm.startPrank(alice);
        usdc.approve(address(pool), type(uint256).max);
        weth.approve(address(pool), type(uint256).max);
        pool.supply(address(usdc), 10_000e6); // collateral auto-enabled
        pool.supply(address(weth), 5e18); // collateral auto-enabled
        vm.stopPrank();
        assertEq(pool.borrowBalance(address(usdc), alice) + pool.borrowBalance(address(weth), alice), 0);
    }

    /// One stale feed (WETH, past its 1h heartbeat): a debt-free user cannot do a partial withdraw of WETH.
    function test_M01_StaleFeedBlocksDebtFreePartialWithdraw() public {
        vm.warp(block.timestamp + 3601);
        vm.prank(alice);
        pool.withdraw(address(weth), 1e18); // reverts StalePrice although alice owes nothing
    }

    /// L2 sequencer down: a debt-free user with two supplied assets has no exit route at all.
    function test_M01_SequencerDownLocksDebtFreeSupplier() public {
        sequencer.setAnswer(1); // down
        (,,,,, qToken qUsdc,,,,) = pool.markets(address(usdc));

        uint256 escapes;
        vm.startPrank(alice);
        try pool.withdraw(address(usdc), 1e6) {
            escapes++;
        } catch { }
        try pool.withdraw(address(usdc), type(uint256).max) {
            escapes++;
        } catch { }
        try pool.withdraw(address(weth), type(uint256).max) {
            escapes++;
        } catch { }
        try pool.setUserUseReserveAsCollateral(address(usdc), false) {
            escapes++;
        } catch { }
        try pool.setUserUseReserveAsCollateral(address(weth), false) {
            escapes++;
        } catch { }
        try qUsdc.transfer(bob, 1e6) {
            escapes++;
        } catch { }
        vm.stopPrank();

        assertGt(escapes, 0, "debt-free supplier must be able to exit without a price");
    }
}
