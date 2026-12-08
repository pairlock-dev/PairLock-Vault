// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {Vault} from "../src/Vault.sol";

contract Rejecter {
    receive() external payable {
        revert("no");
    }
}

contract GasBurner {
    receive() external payable {
        while (true) {}
    }
}

/// Answers with as much return data as its gas allows.
contract ReturnBomb {
    fallback() external payable {
        assembly {
            return(0, 200000)
        }
    }
}

/// Tries to re-enter the vault on receive.
contract Reenterer {
    Vault public v;
    bool public tried;
    bool public reentered;

    constructor(Vault _v) {
        v = _v;
    }

    receive() external payable {
        if (!tried) {
            tried = true;
            try v.claim() {
                reentered = true;
            } catch {}
        }
    }
}

/// Builds commitment chains the same way the CLI and the web app do.
abstract contract ChainHelper is Test {
    bytes32 constant SALT_TAG = keccak256("pairlock-vault.salt.v2");

    struct Links {
        bytes32[] salts;
        bytes32[] commits; // commits[i] is the commitment for nonce start+i; commits[len] = 0
        address dep;
        address rcp;
        uint64 start;
    }

    function saltOf(bytes32 seed, uint256 i) internal pure returns (bytes32) {
        return keccak256(abi.encode(SALT_TAG, seed, i));
    }

    function makeChain(Vault v, bytes32 seed, address dep, address rcp, uint64 start, uint256 len)
        internal
        view
        returns (Links memory c)
    {
        c.salts = new bytes32[](len);
        c.commits = new bytes32[](len + 1);
        c.dep = dep;
        c.rcp = rcp;
        c.start = start;
        for (uint256 k = len; k > 0; k--) {
            uint256 i = k - 1;
            c.salts[i] = saltOf(seed, i);
            c.commits[i] = v.commitmentOf(c.salts[i], dep, rcp, start + uint64(i), c.commits[i + 1]);
        }
    }

    /// arguments for the withdrawal at chain index i
    function args(Links memory c, uint256 i) internal pure returns (bytes32 salt, address rcp, bytes32 next) {
        return (c.salts[i], c.rcp, c.commits[i + 1]);
    }
}

contract VaultTest is ChainHelper {
    Vault v;
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address thief = makeAddr("thief");

    function setUp() public {
        v = new Vault();
        vm.deal(alice, 100 ether);
        vm.deal(bob, 100 ether);
    }

    function _open(Links memory c, uint256 amt) internal {
        vm.prank(c.dep);
        v.depositAndCommit{value: amt}(c.commits[0]);
    }

    function _withdraw(Links memory c, uint256 i, uint256 amt) internal {
        (bytes32 s, address r, bytes32 n) = args(c, i);
        vm.prank(c.dep);
        v.withdraw(s, r, amt, n, false);
    }

    // ------------------------------------------------------------ deposit

    function test_DepositAndCommit() public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 4);
        _open(c, 1 ether);
        Vault.Account memory a = v.getAccount(alice);
        assertEq(a.balance, 1 ether);
        assertEq(a.commitment, c.commits[0]);
        assertEq(a.nonce, 0);
        assertEq(v.totalLocked(), 1 ether);
    }

    function test_RevertWhen_CommitTwice() public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 2);
        _open(c, 1 ether);
        vm.prank(alice);
        vm.expectRevert(Vault.AccountActive.selector);
        v.depositAndCommit{value: 1 ether}(bytes32(uint256(1)));
    }

    function test_RevertWhen_ZeroValueOrCommitment() public {
        vm.startPrank(alice);
        vm.expectRevert(Vault.ZeroValue.selector);
        v.depositAndCommit(bytes32(uint256(1)));
        vm.expectRevert(Vault.ZeroCommitment.selector);
        v.depositAndCommit{value: 1}(0);
        vm.expectRevert(Vault.AccountInactive.selector);
        v.deposit{value: 1}(bytes32(uint256(1)));
        vm.stopPrank();
    }

    function test_RevertWhen_PlainTransfer() public {
        vm.prank(alice);
        (bool ok,) = address(v).call{value: 1 ether}("");
        assertFalse(ok);
    }

    function test_TopUpNeedsCurrentCommitment() public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 4);
        _open(c, 1 ether);
        vm.startPrank(alice);
        vm.expectRevert(Vault.CommitmentMismatch.selector);
        v.deposit{value: 1 ether}(c.commits[1]);
        v.deposit{value: 2 ether}(c.commits[0]);
        vm.stopPrank();
        assertEq(v.getAccount(alice).balance, 3 ether);
        assertEq(v.totalLocked(), 3 ether);
    }

    // ------------------------------------------------------------ withdraw

    function test_WithdrawAlongTheChain() public {
        Links memory c = makeChain(v, "seed", alice, bob, 0, 5);
        _open(c, 3 ether);
        uint256 b0 = bob.balance;
        _withdraw(c, 0, 1 ether);
        _withdraw(c, 1, 0.5 ether);
        _withdraw(c, 2, 0); // zero-amount withdrawal just advances the chain
        Vault.Account memory a = v.getAccount(alice);
        assertEq(bob.balance - b0, 1.5 ether);
        assertEq(a.balance, 1.5 ether);
        assertEq(a.nonce, 3);
        assertEq(a.commitment, c.commits[3]);
        assertEq(v.totalLocked(), 1.5 ether);
    }

    function test_WithdrawAllKeepsAccountOpen() public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 5);
        _open(c, 2 ether);
        _withdraw(c, 0, 2 ether);
        assertEq(v.getAccount(alice).balance, 0);
        assertEq(v.getAccount(alice).commitment, c.commits[1]); // still active
        vm.prank(alice);
        v.deposit{value: 1 ether}(c.commits[1]);
        _withdraw(c, 1, 1 ether);
        assertEq(address(v).balance, 0);
    }

    function test_ChainEndClosesAndPaysEverything() public {
        Links memory c = makeChain(v, "seed", alice, bob, 0, 2);
        _open(c, 3 ether);
        _withdraw(c, 0, 1 ether);
        uint256 b0 = bob.balance;
        _withdraw(c, 1, 0); // last link: next = 0, amount ignored
        assertEq(bob.balance - b0, 2 ether);
        Vault.Account memory a = v.getAccount(alice);
        assertEq(a.commitment, 0);
        assertEq(a.balance, 0);
        assertEq(a.nonce, 2);
        assertEq(v.totalLocked(), 0);

        // reopening continues the nonce, so a new chain never collides with the old one
        Links memory c2 = makeChain(v, "seed", alice, bob, 2, 3);
        _open(c2, 1 ether);
        assertTrue(c2.commits[0] != c.commits[0]);
        _withdraw(c2, 0, 1 ether);
    }

    function test_CloseAtAnyLinkPaysEverythingToTheFixedRecipient() public {
        Links memory c = makeChain(v, "seed", alice, bob, 0, 8);
        _open(c, 3 ether);
        _withdraw(c, 0, 1 ether);
        uint256 b0 = bob.balance;
        (bytes32 s, address r, bytes32 n) = args(c, 1);
        vm.expectEmit(address(v));
        emit Vault.Closed(alice, 1);
        vm.prank(alice);
        v.withdraw(s, r, 123, n, true); // amount ignored
        assertEq(bob.balance - b0, 2 ether);
        Vault.Account memory a = v.getAccount(alice);
        assertEq(a.commitment, 0);
        assertEq(a.balance, 0);
        assertEq(a.nonce, 2);
        // the rest of the old chain is dead
        (s, r, n) = args(c, 2);
        vm.prank(alice);
        vm.expectRevert(Vault.AccountInactive.selector);
        v.withdraw(s, r, 0, n, false);
    }

    function test_RevertWhen_WrongSalt() public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 3);
        _open(c, 1 ether);
        vm.prank(alice);
        vm.expectRevert(Vault.BadSecret.selector);
        v.withdraw(c.salts[1], alice, 1, c.commits[1], false); // salt of a later link
    }

    function test_RevertWhen_AmountAboveBalance() public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 3);
        _open(c, 1 ether);
        (bytes32 s, address r, bytes32 n) = args(c, 0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Vault.AmountTooHigh.selector, 1 ether));
        v.withdraw(s, r, 2 ether, n, false);
    }

    function test_RevertWhen_NotTheDepositor() public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 3);
        _open(c, 1 ether);
        Links memory cb = makeChain(v, "bob", bob, bob, 0, 3);
        _open(cb, 1 ether);
        (bytes32 s, address r, bytes32 n) = args(c, 0);
        vm.prank(bob); // bob replays alice's arguments against his own account
        vm.expectRevert(Vault.BadSecret.selector);
        v.withdraw(s, r, 1 ether, n, false);
    }

    // ------------------------------------------------------------ attacks (the review's scenarios)
    // The attacker holds alice's KEY (so attacker calls are vm.prank(alice)) and has seen a salt.

    /// Review C1/C2: a salt became public (failed tx, front-run, expired window in the old design).
    /// With the key, the attacker still cannot redirect funds or install their own chain.
    function test_Attack_LeakedSaltCannotRedirectOrHijack() public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 4);
        _open(c, 10 ether);
        Links memory evil = makeChain(v, "evil", alice, thief, 1, 4);
        (bytes32 s,, bytes32 n) = args(c, 0);

        vm.startPrank(alice);
        vm.expectRevert(Vault.BadSecret.selector);
        v.withdraw(s, thief, 10 ether, n, false); // other recipient
        vm.expectRevert(Vault.BadSecret.selector);
        v.withdraw(s, alice, 10 ether, evil.commits[0], false); // own next commitment
        vm.expectRevert(Vault.BadSecret.selector);
        v.withdraw(s, alice, 10 ether, 0, false); // pretend this is the last link
        vm.expectRevert(Vault.BadSecret.selector);
        v.withdraw(s, thief, 0, n, true); // close to another recipient
        vm.stopPrank();
        assertEq(thief.balance, 0);
        assertEq(v.getAccount(alice).commitment, c.commits[0]);
    }

    /// A withdrawal that reverts after broadcast leaks its salt. Replaying it only moves the depositor's
    /// own chain forward and pays the depositor's own recipient.
    function test_Attack_FailedWithdrawalLeakIsHarmless() public {
        Links memory c = makeChain(v, "seed", alice, bob, 0, 4);
        _open(c, 5 ether);
        (bytes32 s, address r, bytes32 n) = args(c, 0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Vault.AmountTooHigh.selector, 5 ether));
        v.withdraw(s, r, 6 ether, n, false); // the salt is now public

        uint256 b0 = bob.balance;
        vm.prank(alice); // attacker replays the leaked salt with the only accepted arguments
        v.withdraw(s, r, 5 ether, n, false);
        assertEq(bob.balance - b0, 5 ether); // alice's recipient got it
        assertEq(v.getAccount(alice).commitment, c.commits[1]); // alice's own next link
        assertEq(thief.balance, 0);
    }

    /// Front-running a pending withdrawal with another amount still pays the depositor's recipient.
    function test_Attack_FrontRunOnlyChangesTheAmount() public {
        Links memory c = makeChain(v, "seed", alice, bob, 0, 4);
        _open(c, 5 ether);
        uint256 b0 = bob.balance;
        _withdraw(c, 0, 1 wei); // attacker's copy lands first
        (bytes32 s, address r, bytes32 n) = args(c, 0);
        vm.prank(alice);
        vm.expectRevert(Vault.BadSecret.selector); // alice's original is now stale and harmless
        v.withdraw(s, r, 2 ether, n, false);
        _withdraw(c, 1, 2 ether); // alice simply uses the next link
        assertEq(bob.balance - b0, 2 ether + 1 wei);
        assertEq(thief.balance, 0);
    }

    /// Review L2: the attacker cannot reuse a closed account to catch alice's top-ups.
    function test_Attack_TopUpCannotLandInAHijackedAccount() public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 1);
        _open(c, 1 ether);
        _withdraw(c, 0, 0); // chain end: closed
        Links memory evil = makeChain(v, "evil", alice, thief, 1, 3);
        vm.prank(alice); // attacker reopens with their own chain
        v.depositAndCommit{value: 1 wei}(evil.commits[0]);

        // alice's client only tops up with a commitment derived from her own record
        Links memory mine = makeChain(v, "seed2", alice, alice, 1, 3);
        vm.prank(alice);
        vm.expectRevert(Vault.CommitmentMismatch.selector);
        v.deposit{value: 5 ether}(mine.commits[0]);
        vm.prank(alice);
        vm.expectRevert(Vault.AccountActive.selector);
        v.depositAndCommit{value: 5 ether}(mine.commits[0]);
    }

    // ------------------------------------------------------------ payouts and gas

    function test_RejectingRecipientIsCredited() public {
        Rejecter r = new Rejecter();
        Links memory c = makeChain(v, "seed", alice, address(r), 0, 3);
        _open(c, 1 ether);
        _withdraw(c, 0, 1 ether);
        assertEq(v.claimable(address(r)), 1 ether);
        assertEq(v.totalLocked(), 1 ether);
        assertEq(v.getAccount(alice).nonce, 1);
    }

    /// Review H1: a gas-burning recipient cannot make a withdrawal run out of gas once the gas check passes.
    function test_GasBurningRecipientIsCreditedAtTheGasFloor() public {
        GasBurner g = new GasBurner();
        Links memory c = makeChain(v, "seed", alice, address(g), 0, 3);
        _open(c, 1 ether);
        (bytes32 s, address r, bytes32 n) = args(c, 0);
        bytes memory data = abi.encodeCall(Vault.withdraw, (s, r, 1 ether, n, false));
        // find the lowest gas limit that succeeds
        uint256 lo = 50_000;
        uint256 hi = 2_000_000;
        while (lo + 1 < hi) {
            uint256 mid = (lo + hi) / 2;
            uint256 snap = vm.snapshotState();
            vm.prank(alice);
            (bool ok,) = address(v).call{gas: mid}(data);
            vm.revertToState(snap);
            if (ok) hi = mid;
            else lo = mid;
        }
        // just below that, it fails with InsufficientGas, never with a half-done payout
        vm.prank(alice);
        (bool okLow, bytes memory err) = address(v).call{gas: lo}(data);
        assertFalse(okLow);
        assertEq(bytes4(err), Vault.InsufficientGas.selector);
        vm.prank(alice);
        (bool okHi,) = address(v).call{gas: hi}(data);
        assertTrue(okHi);
        assertEq(v.claimable(address(g)), 1 ether);
    }

    function test_ReturnBombRecipientCannotBreakWithdrawal() public {
        ReturnBomb rb = new ReturnBomb();
        Links memory c = makeChain(v, "seed", alice, address(rb), 0, 3);
        _open(c, 1 ether);
        (bytes32 s, address r, bytes32 n) = args(c, 0);
        vm.prank(alice);
        v.withdraw{gas: 300_000}(s, r, 1 ether, n, false);
        assertEq(v.getAccount(alice).nonce, 1);
    }

    function test_Claim() public {
        Rejecter r = new Rejecter();
        Links memory c = makeChain(v, "seed", alice, bob, 0, 3);
        _open(c, 1 ether);
        vm.etch(bob, address(r).code); // bob refuses ETH once
        _withdraw(c, 0, 1 ether);
        vm.etch(bob, "");
        uint256 b0 = bob.balance;
        vm.prank(bob);
        v.claim();
        assertEq(bob.balance - b0, 1 ether);
        assertEq(v.totalLocked(), 0);
        vm.prank(bob);
        vm.expectRevert(Vault.NothingToClaim.selector);
        v.claim();
    }

    function test_ReentrancyBlocked() public {
        Reenterer re = new Reenterer(v);
        Links memory c = makeChain(v, "seed", alice, address(re), 0, 3);
        _open(c, 1 ether);
        _withdraw(c, 0, 1 ether);
        assertTrue(re.tried());
        assertFalse(re.reentered());
        assertEq(address(re).balance, 1 ether);
    }

    function test_WithdrawnEventReportsCreditedPayout() public {
        Rejecter r = new Rejecter();
        Links memory c = makeChain(v, "seed", alice, address(r), 0, 3);
        _open(c, 1 ether);
        (bytes32 s, address rc, bytes32 n) = args(c, 0);
        vm.expectEmit(address(v));
        emit Vault.Withdrawn(alice, address(r), 1 ether, 1, n, false);
        vm.prank(alice);
        v.withdraw(s, rc, 1 ether, n, false);
    }

    function test_Status() public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 3);
        (bool active,,,,) = v.status(alice);
        assertFalse(active);
        _open(c, 1 ether);
        (bool act, uint256 bal, uint64 nonce, bytes32 com, uint256 cl) = v.status(alice);
        assertTrue(act);
        assertEq(bal, 1 ether);
        assertEq(nonce, 0);
        assertEq(com, c.commits[0]);
        assertEq(cl, 0);
    }

    // ------------------------------------------------------------ fuzz

    function testFuzz_ChainWithdrawals(bytes32 seed, uint96 dep, uint96[4] memory takes) public {
        vm.assume(dep > 0);
        vm.deal(alice, dep);
        Links memory c = makeChain(v, seed, alice, bob, 0, 5);
        _open(c, dep);
        uint256 left = dep;
        uint256 b0 = bob.balance;
        for (uint256 i; i < 4; i++) {
            uint256 t = bound(takes[i], 0, left);
            _withdraw(c, i, t);
            left -= t;
        }
        _withdraw(c, 4, 0); // close
        assertEq(bob.balance - b0, dep);
        assertEq(address(v).balance, 0);
        assertEq(v.totalLocked(), 0);
    }

    function testFuzz_AnyOtherArgumentsFail(bytes32 salt, address rcp, bytes32 next, bool close) public {
        Links memory c = makeChain(v, "seed", alice, alice, 0, 3);
        _open(c, 1 ether);
        (bytes32 s, address r, bytes32 n) = args(c, 0);
        vm.assume(salt != s || rcp != r || next != n);
        vm.prank(alice);
        vm.expectRevert(Vault.BadSecret.selector);
        v.withdraw(salt, rcp, 0, next, close);
    }
}
