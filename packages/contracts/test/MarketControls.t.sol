// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Test } from "forge-std/Test.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { Pausable } from "@openzeppelin/contracts/utils/Pausable.sol";

import { LendingPool } from "../src/core/LendingPool.sol";
import { InterestRateModel } from "../src/core/InterestRateModel.sol";
import { MockPriceOracle } from "../src/mocks/MockPriceOracle.sol";
import { MockERC20 } from "../src/mocks/MockERC20.sol";
import { UiPoolDataProvider } from "../src/periphery/UiPoolDataProvider.sol";
import { IUiPoolDataProvider } from "../src/interfaces/IUiPoolDataProvider.sol";
import { ILendingPool } from "../src/interfaces/ILendingPool.sol";

/// @notice Supply/borrow caps, borrow freeze and what still works while the pool is paused.
contract MarketControlsTest is Test {
    LendingPool pool;
    MockPriceOracle oracle;
    MockERC20 usdc;
    MockERC20 weth;

    address alice = makeAddr("alice"); // supplier, no debt
    address bob = makeAddr("bob"); // borrower

    function setUp() public {
        InterestRateModel irm = new InterestRateModel(0, 0.04e18, 0.6e18, 0.9e18, 0.1e18);
        oracle = new MockPriceOracle();
        pool = new LendingPool(address(oracle));
        usdc = new MockERC20("USD Coin", "USDC", 6, 0);
        weth = new MockERC20("Wrapped Ether", "WETH", 18, 0);
        oracle.setPrice(address(usdc), 1e18);
        oracle.setPrice(address(weth), 2000e18);
        pool.initMarket(address(usdc), address(irm), 0.8e18, 0.85e18, 0.05e18, "qUSDC", "qUSDC");
        pool.initMarket(address(weth), address(irm), 0.75e18, 0.8e18, 0.05e18, "qWETH", "qWETH");

        address[2] memory users = [alice, bob];
        for (uint256 i = 0; i < users.length; i++) {
            usdc.mint(users[i], 1_000_000e6);
            weth.mint(users[i], 1000e18);
            vm.startPrank(users[i]);
            usdc.approve(address(pool), type(uint256).max);
            weth.approve(address(pool), type(uint256).max);
            vm.stopPrank();
        }

        vm.prank(alice);
        pool.supply(address(usdc), 100_000e6);
        vm.prank(bob);
        pool.supply(address(weth), 10e18);
    }

    // ==================== Caps ====================

    function test_SupplyCap() public {
        pool.setMarketCaps(address(usdc), 150_000e6, 0);

        vm.prank(alice);
        pool.supply(address(usdc), 50_000e6); // exactly at the cap

        vm.prank(alice);
        vm.expectRevert(ILendingPool.SupplyCapExceeded.selector);
        pool.supply(address(usdc), 1e6);

        // Withdrawing is never blocked by a cap.
        vm.prank(alice);
        pool.withdraw(address(usdc), 10_000e6);
    }

    function test_BorrowCap() public {
        pool.setMarketCaps(address(usdc), 0, 5000e6);

        vm.startPrank(bob);
        pool.borrow(address(usdc), 5000e6);
        vm.expectRevert(ILendingPool.BorrowCapExceeded.selector);
        pool.borrow(address(usdc), 1e6);
        pool.repay(address(usdc), 1000e6);
        pool.borrow(address(usdc), 1000e6); // room again after repaying
        vm.stopPrank();
    }

    function test_CapsAreOwnerOnlyAndEmit() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pool.setMarketCaps(address(usdc), 1, 1);

        vm.expectEmit(true, false, false, true);
        emit ILendingPool.MarketCapsUpdated(address(usdc), 7, 8);
        pool.setMarketCaps(address(usdc), 7, 8);

        vm.expectRevert(ILendingPool.MarketNotListed.selector);
        pool.setMarketCaps(makeAddr("unlisted"), 1, 1);
    }

    // ==================== Borrow freeze ====================

    function test_BorrowFreezeBlocksOnlyNewBorrows() public {
        vm.prank(bob);
        pool.borrow(address(usdc), 1000e6);

        pool.setBorrowFrozen(address(usdc), true);

        vm.startPrank(bob);
        vm.expectRevert(ILendingPool.BorrowIsFrozen.selector);
        pool.borrow(address(usdc), 1e6);
        pool.repay(address(usdc), type(uint256).max); // repay still works
        vm.stopPrank();

        vm.prank(alice);
        pool.supply(address(usdc), 1e6); // supply still works

        pool.setBorrowFrozen(address(usdc), false);
        vm.prank(bob);
        pool.borrow(address(usdc), 1e6);
    }

    function test_DataProviderExposesControls() public {
        pool.setMarketCaps(address(usdc), 123e6, 45e6);
        pool.setBorrowFrozen(address(usdc), true);
        IUiPoolDataProvider.AggregatedMarketData[] memory data = new UiPoolDataProvider().getMarketData(pool);
        assertEq(data[0].supplyCap, 123e6);
        assertEq(data[0].borrowCap, 45e6);
        assertTrue(data[0].borrowFrozen);
        assertFalse(data[1].borrowFrozen);
    }

    // ==================== Pause ====================

    function test_PauseBlocksRiskButLetsDebtFreeSuppliersExit() public {
        vm.prank(bob);
        pool.borrow(address(usdc), 1000e6);
        pool.pause();

        // Blocked: supply, borrow, liquidate
        vm.startPrank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        pool.supply(address(usdc), 1e6);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        pool.borrow(address(weth), 1e18);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        pool.liquidate(address(weth), address(usdc), bob, 1e6);
        vm.stopPrank();

        // A debt-free supplier exits, even if the oracle is broken.
        oracle.setPrice(address(usdc), 0);
        vm.prank(alice);
        pool.withdraw(address(usdc), 90_000e6); // all of the cash not lent out to bob
        oracle.setPrice(address(usdc), 1e18);

        // A borrower cannot pull collateral while paused, but can repay and then leave.
        vm.startPrank(bob);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        pool.withdraw(address(weth), 1e18);
        pool.repay(address(usdc), type(uint256).max);
        pool.withdraw(address(weth), type(uint256).max);
        vm.stopPrank();
    }
}
