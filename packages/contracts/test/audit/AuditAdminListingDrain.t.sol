// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Test } from "forge-std/Test.sol";

import { LendingPool } from "../../src/core/LendingPool.sol";
import { InterestRateModel } from "../../src/core/InterestRateModel.sol";
import { ChainlinkPriceOracle } from "../../src/oracles/ChainlinkPriceOracle.sol";
import { MockAggregatorV3 } from "../../src/mocks/MockAggregatorV3.sol";
import { MockERC20 } from "../../src/mocks/MockERC20.sol";
import { TimelockController } from "@openzeppelin/contracts/governance/TimelockController.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";

/// @notice Centralization PoC: the 48h oracle timelock is bypassed by listing a NEW market. Owner registers a
///         self-controlled feed for a self-minted token (setFeed is only write-once per asset, not
///         timelocked), lists it (initMarket has no timelock), and borrows all supplier liquidity in one
///         block. Accepted for testnet (EOA owner); mainnet must put both contracts behind a
///         TimelockController, which the second test shows gives suppliers notice.
contract AuditAdminListingDrainTest is Test {
    LendingPool pool;
    ChainlinkPriceOracle oracle;
    InterestRateModel irm;
    MockERC20 usdc;
    address alice = makeAddr("alice");
    address admin = address(this);

    function setUp() public {
        oracle = new ChainlinkPriceOracle(admin, address(0));
        pool = new LendingPool(address(oracle));
        irm = new InterestRateModel(0.02e18, 0.1e18, 0, 1e18, 0.1e18);
        usdc = new MockERC20("USD Coin", "USDC", 6, 0);
        oracle.setFeed(address(usdc), address(new MockAggregatorV3(admin, 8, "USDC", 1e8, true)), 86_400);
        pool.initMarket(address(usdc), address(irm), 0.8e18, 0.85e18, 0.05e18, "qUSDC", "qUSDC");

        usdc.mint(alice, 1_000_000e6);
        vm.startPrank(alice);
        usdc.approve(address(pool), type(uint256).max);
        pool.supply(address(usdc), 1_000_000e6);
        vm.stopPrank();
    }

    /// KNOWN RISK (testnet only): an EOA owner can list a self-priced market and borrow all liquidity at once.
    function test_KnownRisk_EoaOwnerCanListAndDrainInstantly() public {
        MockERC20 junk = new MockERC20("Junk", "JUNK", 18, 0);
        oracle.setFeed(address(junk), address(new MockAggregatorV3(admin, 8, "JUNK", 1e30, true)), 86_400);
        pool.initMarket(address(junk), address(irm), 0.8e18, 0.85e18, 0.05e18, "qJUNK", "qJUNK");
        junk.mint(admin, 1e18);
        junk.approve(address(pool), 1e18);
        pool.supply(address(junk), 1e18);
        pool.borrow(address(usdc), 1_000_000e6);
        assertEq(usdc.balanceOf(admin), 1_000_000e6, "documented: EOA owner is trusted on testnet");
    }

    /// Mainnet mitigation: a 48h TimelockController owner cannot list a market without public notice.
    function test_Mitigation_TimelockOwnerCannotListWithoutDelay() public {
        address[] memory roles = new address[](1);
        roles[0] = admin;
        TimelockController timelock = new TimelockController(48 hours, roles, roles, address(0));

        pool.transferOwnership(address(timelock));
        oracle.transferOwnership(address(timelock));
        timelock.schedule(address(pool), 0, abi.encodeCall(pool.acceptOwnership, ()), 0, 0, 48 hours);
        timelock.schedule(address(oracle), 0, abi.encodeCall(oracle.acceptOwnership, ()), 0, 0, 48 hours);
        vm.warp(block.timestamp + 48 hours);
        timelock.execute(address(pool), 0, abi.encodeCall(pool.acceptOwnership, ()), 0, 0);
        timelock.execute(address(oracle), 0, abi.encodeCall(oracle.acceptOwnership, ()), 0, 0);
        assertEq(pool.owner(), address(timelock));

        MockERC20 junk = new MockERC20("Junk", "JUNK", 18, 0);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, admin));
        pool.initMarket(address(junk), address(irm), 0.8e18, 0.85e18, 0.05e18, "qJUNK", "qJUNK");

        // Going through the timelock: scheduled now, executable only after 48h of public notice.
        bytes memory listCall =
            abi.encodeCall(pool.initMarket, (address(junk), address(irm), 0.8e18, 0.85e18, 0.05e18, "qJUNK", "qJUNK"));
        timelock.schedule(address(pool), 0, listCall, 0, bytes32("list"), 48 hours);
        vm.expectRevert();
        timelock.execute(address(pool), 0, listCall, 0, bytes32("list"));
    }
}
