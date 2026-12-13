// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Test, console } from "forge-std/Test.sol";

import { LendingPool } from "../../src/core/LendingPool.sol";
import { InterestRateModel } from "../../src/core/InterestRateModel.sol";
import { MockPriceOracle } from "../../src/mocks/MockPriceOracle.sol";
import { MockERC20 } from "../../src/mocks/MockERC20.sol";
import { qToken } from "../../src/tokens/qToken.sol";

/// @dev Drives random supply / withdraw / borrow / repay / liquidate / time / price actions.
contract PoolHandler is Test {
    LendingPool public pool;
    MockPriceOracle public oracle;
    MockERC20[] public tokens;
    address[] public actors;
    address public admin;
    mapping(bytes32 => uint256) public ok; // successful pool calls per action

    constructor(LendingPool pool_, MockPriceOracle oracle_, MockERC20[] memory tokens_, address admin_) {
        pool = pool_;
        oracle = oracle_;
        tokens = tokens_;
        admin = admin_;
        for (uint256 i = 0; i < 4; i++) {
            address a = makeAddr(string.concat("actor", vm.toString(i)));
            actors.push(a);
            for (uint256 j = 0; j < tokens.length; j++) {
                vm.prank(a);
                tokens[j].approve(address(pool), type(uint256).max);
            }
        }
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    function tokenCount() external view returns (uint256) {
        return tokens.length;
    }

    function _fund(address who, MockERC20 t, uint256 amount) internal {
        vm.prank(admin);
        t.mint(who, amount);
    }

    function supply(uint256 actorSeed, uint256 tokenSeed, uint256 amount) external {
        address a = actors[actorSeed % actors.length];
        MockERC20 t = tokens[tokenSeed % tokens.length];
        amount = bound(amount, 1, 1_000_000 * 10 ** t.decimals());
        _fund(a, t, amount);
        vm.prank(a);
        try pool.supply(address(t), amount) {
            ok["supply"]++;
        } catch { }
    }

    function withdraw(uint256 actorSeed, uint256 tokenSeed, uint256 amount, bool all) external {
        address a = actors[actorSeed % actors.length];
        MockERC20 t = tokens[tokenSeed % tokens.length];
        amount = all ? type(uint256).max : bound(amount, 1, 1_000_000 * 10 ** t.decimals());
        vm.prank(a);
        try pool.withdraw(address(t), amount) {
            ok["withdraw"]++;
        } catch { }
    }

    function borrow(uint256 actorSeed, uint256 tokenSeed, uint256 amount) external {
        address a = actors[actorSeed % actors.length];
        MockERC20 t = tokens[tokenSeed % tokens.length];
        uint256 cash = t.balanceOf(address(pool));
        if (cash == 0) return;
        amount = bound(amount, 1, cash);
        // Halve until it fits, so positions end up near their borrow limit and price moves can sink them.
        for (uint256 i = 0; i < 12 && amount > 0; i++) {
            vm.prank(a);
            try pool.borrow(address(t), amount) {
                ok["borrow"]++;
                return;
            } catch {
                amount /= 2;
            }
        }
    }

    function repay(uint256 actorSeed, uint256 tokenSeed, uint256 amount, bool all) external {
        address a = actors[actorSeed % actors.length];
        MockERC20 t = tokens[tokenSeed % tokens.length];
        uint256 debt = pool.borrowBalance(address(t), a);
        if (debt == 0) return;
        amount = all ? type(uint256).max : bound(amount, 1, debt);
        _fund(a, t, debt + 1);
        vm.prank(a);
        try pool.repay(address(t), amount) {
            ok["repay"]++;
        } catch { }
    }

    function liquidate(uint256 liqSeed, uint256 userSeed, uint256 dSeed, uint256 amount) external {
        address liq = actors[liqSeed % actors.length];
        address user = actors[userSeed % actors.length];
        MockERC20 d = tokens[dSeed % tokens.length];
        uint256 debt = pool.borrowBalance(address(d), user);
        if (debt == 0 || liq == user || pool.getUserHealthFactor(user) >= 1e18) return;
        ok["underwater"]++;
        amount = bound(amount, 1, debt);
        _fund(liq, d, amount);
        for (uint256 i = 0; i < tokens.length; i++) {
            vm.prank(liq);
            try pool.liquidate(address(tokens[i]), address(d), user, amount) {
                ok["liquidate"]++;
                return;
            } catch { }
        }
    }

    function warp(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 1, 60 days));
    }

    function movePrice(uint256 tokenSeed, uint256 pct) external {
        MockERC20 t = tokens[tokenSeed % tokens.length];
        uint256 p = oracle.prices(address(t));
        pct = bound(pct, 40, 150);
        vm.prank(admin);
        oracle.setPrice(address(t), p * pct / 100);
    }
}

contract LendingPoolInvariantTest is Test {
    LendingPool pool;
    MockPriceOracle oracle;
    PoolHandler handler;
    MockERC20[] tokens;

    function setUp() public {
        InterestRateModel irm = new InterestRateModel(0.02e18, 0.1e18, 0, 1e18, 0.1e18);
        oracle = new MockPriceOracle();
        pool = new LendingPool(address(oracle));

        tokens.push(new MockERC20("USD Coin", "USDC", 6, 0));
        tokens.push(new MockERC20("Wrapped Ether", "WETH", 18, 0));
        tokens.push(new MockERC20("Wrapped Bitcoin", "WBTC", 8, 0));
        oracle.setPrice(address(tokens[0]), 1e18);
        oracle.setPrice(address(tokens[1]), 2500e18);
        oracle.setPrice(address(tokens[2]), 45_000e18);
        pool.initMarket(address(tokens[0]), address(irm), 0.8e18, 0.85e18, 0.05e18, "qUSDC", "qUSDC");
        pool.initMarket(address(tokens[1]), address(irm), 0.75e18, 0.8e18, 0.05e18, "qWETH", "qWETH");
        pool.initMarket(address(tokens[2]), address(irm), 0.7e18, 0.75e18, 0.05e18, "qWBTC", "qWBTC");

        handler = new PoolHandler(pool, oracle, tokens, address(this));
        // This contract owns the tokens and the oracle; the handler acts as it via vm.prank(admin).
        targetContract(address(handler));
    }

    /// @dev Coverage metrics (-vv): how many pool calls in the last run actually succeeded.
    function afterInvariant() public view {
        console.log("ok supply/withdraw/borrow", handler.ok("supply"), handler.ok("withdraw"), handler.ok("borrow"));
        console.log(
            "ok repay/liquidate/underwater", handler.ok("repay"), handler.ok("liquidate"), handler.ok("underwater")
        );
    }

    /// @dev Pool holds enough value (cash + claims on borrowers) to cover suppliers and reserves.
    function invariant_Solvency() public view {
        for (uint256 i = 0; i < tokens.length; i++) {
            address asset = address(tokens[i]);
            (,,,,,, uint256 totalSupplied, uint256 totalBorrowed,,) = pool.markets(asset);
            uint256 cash = tokens[i].balanceOf(address(pool));
            assertGe(cash + totalBorrowed, totalSupplied + pool.totalReserves(asset), "insolvent accounting");
        }
    }

    /// @dev Sum of every supplier's claim never exceeds what the market owes suppliers.
    function invariant_SupplierClaimsCovered() public view {
        for (uint256 i = 0; i < tokens.length; i++) {
            address asset = address(tokens[i]);
            // Balances project interest to now, so compare with the projected total.
            (uint256 totalSupplied,,,) = pool.accruedMarketState(asset);
            uint256 sum;
            for (uint256 a = 0; a < handler.actorCount(); a++) {
                sum += pool.balanceOfUnderlying(asset, handler.actors(a));
            }
            assertLe(sum, totalSupplied, "claims exceed supply");
        }
    }

    /// @dev Aggregate debt shares equal the sum of per-user shares.
    function invariant_BorrowSharesConsistent() public view {
        for (uint256 i = 0; i < tokens.length; i++) {
            address asset = address(tokens[i]);
            uint256 sum;
            for (uint256 a = 0; a < handler.actorCount(); a++) {
                sum += pool.userBorrowShares(asset, handler.actors(a));
            }
            assertEq(sum, pool.totalBorrowShares(asset));
        }
    }
}
