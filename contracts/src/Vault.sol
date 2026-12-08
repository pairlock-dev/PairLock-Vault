// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title PairLock Vault: two-factor ETH vault
/// @notice Withdrawing needs the depositor's key (msg.sender) AND a one-time secret ("salt") that only the
///         depositor's machine holds. The vault stores a keccak256 commitment, never a salt.
///
///         Every commitment already fixes two things before its salt is ever revealed:
///           - the recipient the withdrawal pays, and
///           - the commitment that replaces it (the next link of a pre-generated chain).
///         Only the amount is chosen at withdrawal time.
///
///         So a salt is useless once seen: replaying it (in a front-run, after a failed transaction, from a
///         public block) can only pay the depositor's own recipient and only advance to the depositor's own
///         next commitment. There is no announcement step, no window and nothing to expire.
///
///         Clients derive the chain from one secret seed: salt_i = H(seed, i), and from the end backwards
///         c_i = commitmentOf(salt_i, depositor, recipient, startNonce + i, c_{i+1}) with c_{last+1} = 0.
///         Any link can close the account instead (pays the whole balance to the same fixed recipient);
///         the last link always closes.
contract Vault {
    struct Account {
        uint128 balance;
        uint64 nonce; // completed withdrawals; bound into every commitment
        bytes32 commitment; // 0 = no active account
    }

    bytes32 public constant COMMIT_TAG = keccak256("pairlock-vault.commit.v2");
    /// @dev Gas forwarded to the recipient: enough for a smart wallet's receive(), small enough that the
    ///      vault always keeps gas to credit `claimable` if the call fails.
    uint256 public constant PAYOUT_GAS = 100_000;
    /// @dev Gas the vault needs after the payout call (claimable SSTORE + event), with margin.
    uint256 public constant AFTER_PAYOUT_GAS = 60_000;

    mapping(address => Account) internal _accounts;
    /// @notice ETH owed to recipients whose payout call failed. Pull it with claim().
    mapping(address => uint256) public claimable;
    /// @notice Sum of all balances and all claimable amounts.
    uint256 public totalLocked;

    event Deposited(address indexed depositor, uint256 amount, uint64 nonce, bytes32 commitment);
    event ToppedUp(address indexed depositor, uint256 amount);
    /// @param paid false when the payout failed and the amount was credited to `claimable[recipient]`
    event Withdrawn(
        address indexed depositor,
        address indexed recipient,
        uint256 amount,
        uint64 newNonce,
        bytes32 nextCommitment,
        bool paid
    );
    event Closed(address indexed depositor, uint64 nonce);
    event Credited(address indexed recipient, uint256 amount);
    event Claimed(address indexed recipient, uint256 amount);

    error ZeroValue();
    error ZeroCommitment();
    error AccountActive();
    error AccountInactive();
    error CommitmentMismatch();
    error BadSecret();
    error AmountTooHigh(uint256 balance);
    error NothingToClaim();
    error TransferFailed();
    error Reentrancy();
    error BalanceOverflow();
    error InsufficientGas();

    /// @dev Cancun transient-storage lock.
    modifier nonReentrant() {
        bool locked;
        assembly {
            locked := tload(0)
        }
        if (locked) revert Reentrancy();
        assembly {
            tstore(0, 1)
        }
        _;
        assembly {
            tstore(0, 0)
        }
    }

    // ---------------------------------------------------------------- hashing

    /// @notice keccak256(abi.encode(COMMIT_TAG, chainid, vault, depositor, recipient, nonce, salt, next))
    function commitmentOf(bytes32 salt, address depositor, address recipient, uint64 nonce, bytes32 next)
        public
        view
        returns (bytes32)
    {
        return keccak256(abi.encode(COMMIT_TAG, block.chainid, address(this), depositor, recipient, nonce, salt, next));
    }

    // ---------------------------------------------------------------- deposit

    /// @notice Open an account (or reopen a closed one) with the first commitment of a chain.
    function depositAndCommit(bytes32 commitment) external payable {
        if (msg.value == 0) revert ZeroValue();
        if (commitment == 0) revert ZeroCommitment();
        Account storage a = _accounts[msg.sender];
        if (a.commitment != 0) revert AccountActive();
        a.commitment = commitment;
        _credit(a, msg.value);
        emit Deposited(msg.sender, msg.value, a.nonce, commitment);
    }

    /// @notice Add ETH to an active account.
    /// @param expectedCommitment The commitment the caller computed from their own record. Prevents topping up
    ///        an account that someone holding a leaked key closed and reopened with their own chain.
    function deposit(bytes32 expectedCommitment) external payable {
        if (msg.value == 0) revert ZeroValue();
        Account storage a = _accounts[msg.sender];
        if (a.commitment == 0) revert AccountInactive();
        if (a.commitment != expectedCommitment) revert CommitmentMismatch();
        _credit(a, msg.value);
        emit ToppedUp(msg.sender, msg.value);
    }

    function _credit(Account storage a, uint256 value) private {
        uint256 b = uint256(a.balance) + value;
        if (b > type(uint128).max) revert BalanceOverflow();
        // forge-lint: disable-next-line(unsafe-typecast) b <= type(uint128).max (checked above)
        a.balance = uint128(b);
        totalLocked += value;
    }

    // ---------------------------------------------------------------- withdraw

    /// @notice Reveal the current salt and withdraw.
    /// @param recipient     must be the recipient fixed in the current commitment
    /// @param amount        wei to pay; ignored when closing (closing pays the whole balance)
    /// @param nextCommitment must be the next commitment fixed in the current one (0 for the last link)
    /// @param close         close the account now; implied for the last link
    function withdraw(bytes32 salt, address recipient, uint256 amount, bytes32 nextCommitment, bool close)
        external
        nonReentrant
    {
        Account storage a = _accounts[msg.sender];
        bytes32 current = a.commitment;
        if (current == 0) revert AccountInactive();
        uint64 nonce = a.nonce;
        if (commitmentOf(salt, msg.sender, recipient, nonce, nextCommitment) != current) revert BadSecret();

        uint256 pay;
        if (close || nextCommitment == 0) {
            close = true;
            pay = a.balance;
            a.balance = 0;
            emit Closed(msg.sender, nonce);
        } else {
            if (amount > a.balance) revert AmountTooHigh(a.balance);
            pay = amount;
            // forge-lint: disable-next-line(unsafe-typecast) amount <= balance < 2^128 (checked above)
            a.balance -= uint128(amount); // amount <= balance < 2^128
        }
        a.commitment = close ? bytes32(0) : nextCommitment;
        a.nonce = nonce + 1;

        bool paid = true;
        if (pay != 0) {
            // Enough gas for the payout AND for crediting it if the recipient fails or burns all of it.
            if (gasleft() < (PAYOUT_GAS * 64) / 63 + AFTER_PAYOUT_GAS) revert InsufficientGas();
            // No return-data copy: a recipient returning huge data cannot make this run out of gas.
            assembly {
                paid := call(PAYOUT_GAS, recipient, pay, 0, 0, 0, 0)
            }
            if (paid) {
                totalLocked -= pay;
            } else {
                claimable[recipient] += pay; // stays in totalLocked
                // forge-lint: disable-next-line(reentrancy-events) withdraw and claim share the nonReentrant lock
                emit Credited(recipient, pay);
            }
        }
        // forge-lint: disable-next-line(reentrancy-events) withdraw and claim share the nonReentrant lock
        emit Withdrawn(msg.sender, recipient, pay, nonce + 1, a.commitment, paid);
    }

    /// @notice Pull ETH that could not be pushed to you during a withdrawal.
    function claim() external nonReentrant {
        uint256 amt = claimable[msg.sender];
        if (amt == 0) revert NothingToClaim();
        claimable[msg.sender] = 0;
        totalLocked -= amt;
        emit Claimed(msg.sender, amt);
        (bool ok,) = payable(msg.sender).call{value: amt}("");
        if (!ok) revert TransferFailed();
    }

    // ---------------------------------------------------------------- views

    function getAccount(address depositor) external view returns (Account memory) {
        return _accounts[depositor];
    }

    /// @notice Everything a client needs before signing, in one eth_call.
    function status(address depositor)
        external
        view
        returns (bool active, uint256 balance, uint64 nonce, bytes32 commitment, uint256 claimableAmount)
    {
        Account memory a = _accounts[depositor];
        return (a.commitment != 0, a.balance, a.nonce, a.commitment, claimable[depositor]);
    }
}
