// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Vault} from "../src/Vault.sol";
import {ChainHelper} from "./Vault.t.sol";

/// Random deposits, top-ups and withdrawals for a few depositors, plus an attacker who holds every
/// depositor's key and replays every salt ever revealed with arguments of its choice.
contract Handler is ChainHelper {
    Vault public v;
    address[] public actors;
    address public thief = makeAddr("thief");
    mapping(address => address) public recipientOf;
    mapping(address => bytes32) public seedOf;
    mapping(address => uint64) public startOf;
    bytes32[] public leakedSalts;
    uint256 public sumDeposits;
    uint256 public sumPaid;
    uint256 public attackerSuccesses;
    uint256 counter;
    uint256 constant LEN = 6;

    constructor(Vault _v) {
        v = _v;
        for (uint256 i; i < 3; i++) {
            address a = makeAddr(string(abi.encodePacked("actor", vm.toString(i))));
            actors.push(a);
            recipientOf[a] = makeAddr(string(abi.encodePacked("rcp", vm.toString(i))));
            vm.deal(a, 1_000_000 ether);
        }
    }

    function _actor(uint256 seed) internal view returns (address) {
        return actors[seed % actors.length];
    }

    function _chain(address a) internal view returns (Links memory) {
        return makeChain(v, seedOf[a], a, recipientOf[a], startOf[a], LEN);
    }

    function open(uint256 seed, uint96 amt) external {
        address a = _actor(seed);
        Vault.Account memory acc = v.getAccount(a);
        if (acc.commitment != 0) return;
        amt = uint96(bound(amt, 1, 1000 ether));
        seedOf[a] = keccak256(abi.encode("seed", ++counter));
        startOf[a] = acc.nonce;
        Links memory c = _chain(a);
        vm.prank(a);
        v.depositAndCommit{value: amt}(c.commits[0]);
        sumDeposits += amt;
    }

    function topUp(uint256 seed, uint96 amt) external {
        address a = _actor(seed);
        Vault.Account memory acc = v.getAccount(a);
        if (acc.commitment == 0) return;
        amt = uint96(bound(amt, 1, 1000 ether));
        Links memory c = _chain(a);
        vm.prank(a);
        v.deposit{value: amt}(c.commits[acc.nonce - startOf[a]]);
        sumDeposits += amt;
    }

    function withdraw(uint256 seed, uint96 amt) external {
        address a = _actor(seed);
        Vault.Account memory acc = v.getAccount(a);
        if (acc.commitment == 0) return;
        Links memory c = _chain(a);
        uint256 i = acc.nonce - startOf[a];
        uint256 take = bound(amt, 0, acc.balance);
        address r = recipientOf[a];
        uint256 before = r.balance;
        vm.prank(a);
        v.withdraw(c.salts[i], r, take, c.commits[i + 1], false);
        sumPaid += r.balance - before;
        leakedSalts.push(c.salts[i]);
    }

    function close(uint256 seed) external {
        address a = _actor(seed);
        Vault.Account memory acc = v.getAccount(a);
        if (acc.commitment == 0) return;
        Links memory c = _chain(a);
        uint256 i = acc.nonce - startOf[a];
        address r = recipientOf[a];
        uint256 before = r.balance;
        vm.prank(a);
        v.withdraw(c.salts[i], r, 0, c.commits[i + 1], true);
        sumPaid += r.balance - before;
        leakedSalts.push(c.salts[i]);
    }

    /// The attacker replays a leaked salt with its own recipient / next commitment. Must never succeed.
    function attack(uint256 seed, uint256 which, bytes32 evilNext, uint96 amt) external {
        if (leakedSalts.length == 0) return;
        address a = _actor(seed);
        bytes32 s = leakedSalts[which % leakedSalts.length];
        vm.prank(a);
        try v.withdraw(s, thief, amt, evilNext, which % 2 == 0) {
            attackerSuccesses++;
        } catch {}
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }
}

contract VaultInvariantTest is ChainHelper {
    Vault v;
    Handler h;

    function setUp() public {
        v = new Vault();
        h = new Handler(v);
        targetContract(address(h));
    }

    /// The vault holds exactly what it owes.
    function invariant_Solvent() public view {
        assertEq(address(v).balance, v.totalLocked());
        uint256 sum;
        for (uint256 i; i < h.actorCount(); i++) {
            sum += v.getAccount(h.actors(i)).balance + v.claimable(h.recipientOf(h.actors(i)));
        }
        assertEq(sum, v.totalLocked());
    }

    /// Nothing is created or lost: deposits = locked + paid out.
    function invariant_Conservation() public view {
        assertEq(h.sumDeposits(), v.totalLocked() + h.sumPaid());
    }

    /// A key holder with every leaked salt never gets a single wei.
    function invariant_LeakedSaltsAreUseless() public view {
        assertEq(h.attackerSuccesses(), 0);
        assertEq(h.thief().balance, 0);
    }

    /// Closed accounts are empty.
    function invariant_ClosedAccountsEmpty() public view {
        for (uint256 i; i < h.actorCount(); i++) {
            Vault.Account memory a = v.getAccount(h.actors(i));
            if (a.commitment == 0) assertEq(a.balance, 0);
        }
    }
}
