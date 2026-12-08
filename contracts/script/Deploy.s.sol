// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {Vault} from "../src/Vault.sol";

/// forge script script/Deploy.s.sol --rpc-url <rpc> --broadcast --ledger
contract Deploy is Script {
    function run() external returns (Vault v) {
        vm.startBroadcast();
        v = new Vault();
        vm.stopBroadcast();
        console.log("Vault deployed at", address(v));
        console.log("deploy block", block.number);
    }
}
