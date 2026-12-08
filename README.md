# PairLock Vault

A two-factor ETH vault. Withdrawing needs **your wallet key** and **a one-time secret that only your
machine holds**. No server, no admin, no upgrade key.

> **Status: not deployed, not audited.** The contract is tested (unit, attack, fuzz and invariant tests
> run in CI) but no third party has reviewed it. Do not put in more than you can afford to lose.

```
index.html, main.js   landing page (static)
app/                  web dashboard: reads the vault over RPC, sends through your browser wallet
contracts/            Solidity vault + Foundry tests
cli/                  Rust CLI `pairlock`: makes records and calldata, reads status. Never signs, never sends.
scripts/              end-to-end tests: CLI on anvil, web/CLI interop, dashboard in headless Chrome
config.js             brand, network, vault address and links for the website
```

## How it works

A **record** holds one random 32-byte **seed**, encrypted with your password (argon2id +
XChaCha20-Poly1305). From the seed, the client derives a chain of one-time salts and commitments:

```
salt_i = keccak256(abi.encode(SALT_TAG, seed, i))
c_len  = 0
c_i    = keccak256(abi.encode(COMMIT_TAG, chainId, vault, depositor, recipient, startNonce + i, salt_i, c_{i+1}))
```

1. **Deposit.** `depositAndCommit(c_0)` with ETH, from your own wallet. The record file is saved first.
2. **Withdraw.** One transaction: `withdraw(salt_i, recipient, amount, c_{i+1}, close)`. The vault checks
   that the arguments hash to its current commitment, pays `amount` to `recipient` and moves to `c_{i+1}`.
   `close = true` pays the whole balance and closes the account; the last link always closes.
3. **Top up.** `deposit(c_i)`: the caller states the current commitment, so ETH never lands in an account
   that someone else reopened.

One record covers every withdrawal of its chain (64 by default), so one offline backup is enough.

### Why a leaked secret is harmless

Each commitment fixes, before its salt is ever revealed, **who gets paid** and **which commitment comes
next**. Only the amount is chosen at withdrawal time. So whoever sees a salt (in the mempool, in a
transaction that failed, in an old block) and even holds your wallet key can only:

- pay *your* recipient, and
- move your account to *your own* next commitment, whose salt they do not know.

A stolen key alone cannot withdraw: it lacks the salt. A stolen record alone cannot withdraw: it lacks
the key (and the password). An attacker with the key *and* the record can withdraw, but only to your
fixed recipient.

The design was changed to this after an internal review found that the earlier two-step design
(announce an intent, then reveal the salt) leaked usable salts whenever a reveal failed or landed after
its window. Each scenario from that review is now a regression test in `contracts/test/Vault.t.sol`
(`test_Attack_*`), and the invariant suite has an attacker that replays every revealed salt.

### Payouts

The recipient gets 100,000 gas. If its call fails, the amount is credited to `claimable[recipient]`
and it calls `claim()` later. The vault refuses withdrawals sent with too little gas to finish either
way (`InsufficientGas`), so a hostile recipient cannot make a withdrawal half-fail.

## Contracts

```
cd contracts
forge test                     # 25 tests + 4 invariants
forge script script/Deploy.s.sol --rpc-url <rpc> --broadcast --ledger
```

Solidity 0.8.28, EVM `cancun` (the re-entrancy lock uses transient storage). `forge-std` is a git
submodule: clone with `--recurse-submodules`, or run `git submodule update --init`.

## CLI

```
cd cli && cargo build --release           # binary: target/release/pairlock
pairlock init
pairlock commit --vault 0xVAULT --depositor 0xYOU --rpc $RPC_URL          # writes .pairlock/records/<you>-n0.json
cast send 0xVAULT "depositAndCommit(bytes32)" <commitment> --value 1ether --ledger
pairlock status --record .pairlock/records/<file> --rpc $RPC_URL
pairlock encode-withdraw --record <file> --amount 0.5ether --rpc $RPC_URL  # one calldata
pairlock encode-withdraw --record <file> --close --rpc $RPC_URL
pairlock top-up --record <file> --rpc $RPC_URL
```

Without `--rpc`, `encode-withdraw` and `top-up` work offline with `--nonce`. The password can come from
`PAIRLOCK_PASSWORD`; the folder from `PAIRLOCK_DIR`.

Prebuilt binaries: pushing a `v*` tag runs `.github/workflows/release.yml`, which builds Linux, Windows
and macOS (Apple silicon and Intel), publishes `SHA256SUMS` and build provenance. Check a download with
`sha256sum -c SHA256SUMS --ignore-missing` and `gh attestation verify <file> --repo pairlock-dev/PairLock-Vault`.

## Web dashboard

Static files, no build step to run them (`app/vendor/crypto.js` is a committed esbuild bundle of
`@noble/hashes` and `@noble/ciphers`; `npm run build:vendor` rebuilds it and CI checks it matches).
Records made in the browser and by the CLI are the same format and interchangeable.

Every transaction is simulated with `eth_estimateGas` before your wallet is asked to sign, so a
transaction that would fail is never broadcast.

## Run locally

```
anvil                                                    # in one terminal
cd contracts && forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast \
  --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80   # anvil test key 0
python -m http.server 5173                               # from the repo root, then open /app/
```

The first deployment from anvil's account 0 lands at the address already in `config.js`.

## Tests

```
cd contracts && forge test
cd cli && cargo test
bash scripts/e2e.sh          # CLI against a fresh anvil (port 8546)
node scripts/interop.mjs     # web and CLI records/calldata identical, hash equals Solidity's
node scripts/web-e2e.mjs     # dashboard in headless Chrome (CHROME=path), fresh anvil on 8545
```

The scripts use anvil's well-known public test keys. Never use those keys anywhere else.

## Not built yet

- Mainnet / testnet deployment (needs the deployer's own key and a chosen network).
- Desktop app and WalletConnect (WalletConnect needs a project id from its operator).
- Prebuilt CLI binaries (published on the first `v*` tag).

## Mirrors

GitHub is the source of truth. A GitLab mirror can be created with GitLab's *Import project → GitHub*.

## License

MIT, see `LICENSE`.
