// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Script, console } from "forge-std/Script.sol";

import { LendingPool } from "../src/core/LendingPool.sol";
import { MockERC20 } from "../src/mocks/MockERC20.sol";

/**
 * @notice Seeds a LOCAL chain with demo positions from `deployments/config/local-wallets.json`.
 *         Funds each wallet with ETH, mints test tokens, supplies, then borrows (after all
 *         liquidity is in). Run after Deploy.s.sol with NETWORK=local.
 *
 *   forge script script/SeedLocal.s.sol --rpc-url localhost --broadcast --private-key <anvil #0>
 *
 * The wallet keys in that file are throwaway local-only keys. Never reuse them on a public chain.
 */
contract SeedLocalScript is Script {
    uint256 internal constant ETH_PER_WALLET = 10 ether;

    string internal wallets;
    string internal deployment;
    LendingPool internal pool;

    function run() external {
        require(block.chainid == 31_337, "SeedLocal only runs on the local chain");
        string memory root = vm.projectRoot();
        wallets = vm.readFile(string.concat(root, "/deployments/config/local-wallets.json"));
        deployment = vm.readFile(string.concat(root, "/deployments/31337.json"));
        pool = LendingPool(vm.parseJsonAddress(deployment, ".lendingPool"));

        uint256 count;
        while (vm.keyExistsJson(wallets, string.concat(".wallets[", vm.toString(count), "]"))) count++;

        // Pass 1: fund, mint, supply
        for (uint256 i = 0; i < count; i++) {
            string memory w = string.concat(".wallets[", vm.toString(i), "]");
            address addr = vm.parseJsonAddress(wallets, string.concat(w, ".address"));
            uint256 pk = uint256(vm.parseJsonBytes32(wallets, string.concat(w, ".privateKey")));
            console.log("Seeding", vm.parseJsonString(wallets, string.concat(w, ".name")), addr);

            // Deployer (token owner, funded Anvil account) funds and mints.
            vm.startBroadcast();
            if (addr.balance < ETH_PER_WALLET) payable(addr).transfer(ETH_PER_WALLET);
            _forEach(w, ".minting", addr, 0);
            vm.stopBroadcast();

            vm.startBroadcast(pk);
            _forEach(w, ".supplies", addr, 1);
            vm.stopBroadcast();
        }

        // Pass 2: borrow once all liquidity is supplied
        for (uint256 i = 0; i < count; i++) {
            string memory w = string.concat(".wallets[", vm.toString(i), "]");
            uint256 pk = uint256(vm.parseJsonBytes32(wallets, string.concat(w, ".privateKey")));
            vm.startBroadcast(pk);
            _forEach(w, ".borrows", address(0), 2);
            vm.stopBroadcast();
        }
    }

    /// @param op 0 = mint to `addr`, 1 = approve + supply, 2 = borrow
    function _forEach(string memory w, string memory list, address addr, uint8 op) internal {
        for (uint256 j = 0; vm.keyExistsJson(wallets, string.concat(w, list, "[", vm.toString(j), "]")); j++) {
            string memory e = string.concat(w, list, "[", vm.toString(j), "]");
            string memory symbol = vm.parseJsonString(wallets, string.concat(e, ".token"));
            uint256 amount = vm.parseJsonUint(wallets, string.concat(e, ".amount"));
            address token = vm.parseJsonAddress(deployment, string.concat(".tokens.", symbol));

            if (op == 0) {
                MockERC20(token).mint(addr, amount);
            } else if (op == 1) {
                MockERC20(token).approve(address(pool), type(uint256).max);
                pool.supply(token, amount);
            } else {
                pool.borrow(token, amount);
            }
        }
    }
}
