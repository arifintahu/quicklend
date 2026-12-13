// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Test } from "forge-std/Test.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";

import { ChainlinkPriceOracle } from "../src/oracles/ChainlinkPriceOracle.sol";
import { MockAggregatorV3 } from "../src/mocks/MockAggregatorV3.sol";
import { MockERC20 } from "../src/mocks/MockERC20.sol";

contract ChainlinkPriceOracleTest is Test {
    ChainlinkPriceOracle oracle;
    MockAggregatorV3 ethFeed;
    address weth = makeAddr("weth");
    address stranger = makeAddr("stranger");

    function setUp() public {
        vm.warp(1_700_000_000);
        oracle = new ChainlinkPriceOracle(address(this), address(0));
        ethFeed = new MockAggregatorV3(address(this), 8, "ETH / USD", 2500e8, false);
        oracle.setFeed(weth, address(ethFeed), 3600);
    }

    function test_ScalesToWad() public view {
        assertEq(oracle.getAssetPrice(weth), 2500e18);
    }

    function test_ScalesNon8DecimalFeeds() public {
        MockAggregatorV3 f18 = new MockAggregatorV3(address(this), 18, "X / USD", 3e18, false);
        address x = makeAddr("x");
        oracle.setFeed(x, address(f18), 3600);
        assertEq(oracle.getAssetPrice(x), 3e18);
    }

    function test_RevertWhenStale() public {
        vm.warp(block.timestamp + 3601);
        vm.expectRevert(ChainlinkPriceOracle.StalePrice.selector);
        oracle.getAssetPrice(weth);
    }

    function test_RevertWhenFutureDated() public {
        ethFeed.setRound(2500e8, block.timestamp + 1);
        vm.expectRevert(ChainlinkPriceOracle.StalePrice.selector);
        oracle.getAssetPrice(weth);
    }

    function test_RevertOnNonPositiveAnswer() public {
        ethFeed.setAnswer(0);
        vm.expectRevert(ChainlinkPriceOracle.InvalidPrice.selector);
        oracle.getAssetPrice(weth);
        ethFeed.setAnswer(-1);
        vm.expectRevert(ChainlinkPriceOracle.InvalidPrice.selector);
        oracle.getAssetPrice(weth);
    }

    function test_RevertWhenFeedNotSet() public {
        vm.expectRevert(ChainlinkPriceOracle.FeedNotSet.selector);
        oracle.getAssetPrice(makeAddr("unknown"));
    }

    function test_FeedIsWriteOnce() public {
        MockAggregatorV3 other = new MockAggregatorV3(address(this), 8, "ETH / USD", 1e8, false);
        vm.expectRevert(ChainlinkPriceOracle.FeedAlreadySet.selector);
        oracle.setFeed(weth, address(other), 3600);
    }

    function test_SetFeed_OnlyOwner() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        oracle.setFeed(makeAddr("y"), address(ethFeed), 3600);
    }

    function test_SetFeed_RejectsBadHeartbeat() public {
        vm.expectRevert(ChainlinkPriceOracle.InvalidHeartbeat.selector);
        oracle.setFeed(makeAddr("y"), address(ethFeed), 59);
        vm.expectRevert(ChainlinkPriceOracle.InvalidHeartbeat.selector);
        oracle.setFeed(makeAddr("y"), address(ethFeed), 7 days + 1);
    }

    function test_SequencerChecks() public {
        MockAggregatorV3 seq = new MockAggregatorV3(address(this), 0, "L2 Sequencer Uptime", 0, false);
        ChainlinkPriceOracle l2Oracle = new ChainlinkPriceOracle(address(this), address(seq));

        // Sequencer just came up: grace period blocks setFeed's price check.
        vm.expectRevert(ChainlinkPriceOracle.SequencerGracePeriod.selector);
        l2Oracle.setFeed(weth, address(ethFeed), 3600);

        vm.warp(block.timestamp + 1 hours + 1);
        ethFeed.setAnswer(2500e8);
        l2Oracle.setFeed(weth, address(ethFeed), 3600);
        assertEq(l2Oracle.getAssetPrice(weth), 2500e18);

        seq.setAnswer(1); // down
        vm.expectRevert(ChainlinkPriceOracle.SequencerDown.selector);
        l2Oracle.getAssetPrice(weth);
    }

    function test_MockAggregatorAutoFreshNeverStale() public {
        MockAggregatorV3 fresh = new MockAggregatorV3(address(this), 8, "BTC / USD", 45_000e8, true);
        address wbtc = makeAddr("wbtc");
        oracle.setFeed(wbtc, address(fresh), 3600);
        vm.warp(block.timestamp + 30 days);
        assertEq(oracle.getAssetPrice(wbtc), 45_000e18);
    }

    function test_MockAggregator_OnlyOwnerCanSetAnswer() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        ethFeed.setAnswer(1);
    }

    // ==================== MockERC20 faucet ====================

    function test_Faucet_CooldownAndOwnerOnlyMint() public {
        MockERC20 token = new MockERC20("USD Coin", "USDC", 6, 10_000e6);

        vm.startPrank(stranger);
        token.faucet();
        assertEq(token.balanceOf(stranger), 10_000e6);

        vm.expectRevert(abi.encodeWithSelector(MockERC20.FaucetCooldown.selector, block.timestamp + 1 days));
        token.faucet();

        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        token.mint(stranger, 1);

        vm.warp(block.timestamp + 1 days);
        token.faucet();
        assertEq(token.balanceOf(stranger), 20_000e6);
        vm.stopPrank();
    }
}
