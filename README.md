<div align="center">

# PairLock Vault

**Two-factor custody for ETH. A wallet key alone opens nothing.**

[![CI](https://github.com/pairlock-dev/PairLock-Vault/actions/workflows/ci.yml/badge.svg)](https://github.com/pairlock-dev/PairLock-Vault/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Solidity 0.8.28](https://img.shields.io/badge/solidity-0.8.28-363636.svg)
![EVM Cancun](https://img.shields.io/badge/evm-cancun-555.svg)
![Status: pre-release](https://img.shields.io/badge/status-pre--release-orange.svg)
[![npm](https://img.shields.io/npm/v/pairlock-vault.svg?label=npm)](https://www.npmjs.com/package/pairlock-vault)

[GitHub](https://github.com/pairlock-dev/PairLock-Vault) · [GitLab mirror](https://gitlab.com/pairlock-vault-group/PairLock-Vault) · [npm SDK](https://www.npmjs.com/package/pairlock-vault)

</div>

---

PairLock Vault is a non-custodial smart contract that holds ETH behind two independent factors:

1. **Your wallet key**, which signs the transaction, and
2. **A one-time secret** derived from an encrypted record file that never leaves your machine.

There is no server, no administrator, no upgrade key and no recovery backdoor. The contract, the
command-line tool and the web dashboard in this repository are everything there is.

> [!WARNING]
> **Pre-release software.** The contract has not been deployed to a public network and has not been
> audited by a third party. It is covered by unit, adversarial, fuzz and invariant tests that run on
> every commit, but tests are not an audit. Do not deposit funds you cannot afford to lose.

## Contents

- [Why PairLock](#why-pairlock)
- [How it works](#how-it-works)
- [Security model](#security-model)
- [Repository layout](#repository-layout)
- [Quick start](#quick-start)
- [Command-line tool](#command-line-tool)
- [Web dashboard](#web-dashboard)
- [Desktop app](#desktop-app)
- [JavaScript SDK](#javascript-sdk)
- [Development](#development)
- [Releases and verification](#releases-and-verification)
- [Roadmap](#roadmap)
- [Security](#security)
- [Contributing](#contributing)
- [License](#license)

## Why PairLock

A stolen or phished private key normally means stolen funds. PairLock separates *authorization*
(your key) from *knowledge* (a secret on your disk), so a compromise of either one alone is not enough
to move money, and even a compromise of both can only pay the recipient you chose at deposit time.

| | Plain wallet | PairLock Vault |
|---|---|---|
| Key stolen | Funds lost | Funds safe: the secret is missing |
| Record file stolen | n/a | Funds safe: the key (and the password) is missing |
| Secret seen in a failed or pending transaction | n/a | Harmless: it can only pay your own recipient |
| Transactions per withdrawal | 1 | 1 |
| Trusted third parties | none | none |

## How it works

A **record** holds one random 32-byte seed, encrypted with your password using argon2id and
XChaCha20-Poly1305. From the seed, the client derives a chain of one-time salts and commitments:

```text
salt_i = keccak256(abi.encode(SALT_TAG, seed, i))
c_len  = 0
c_i    = keccak256(abi.encode(COMMIT_TAG, chainId, vault, depositor, recipient,
                              startNonce + i, salt_i, c_{i+1}))
```

| Step | Call | What the vault checks |
|---|---|---|
| Deposit | `depositAndCommit(c_0)` with ETH | No active account for the sender |
| Withdraw | `withdraw(salt_i, recipient, amount, c_{i+1}, close)` | The arguments hash to the stored commitment |
| Close | same call with `close = true` | Pays the entire balance; the last link always closes |
| Top up | `deposit(c_i)` with ETH | The caller names the current commitment |
| Claim | `claim()` | Pulls a payout that the recipient could not receive |

One record covers every withdrawal in its chain (64 by default), so a single offline backup is
sufficient. Records are plain JSON and are interchangeable between the CLI and the web dashboard.

## Security model

**Each commitment fixes, before its salt is ever revealed, who gets paid and which commitment comes
next.** Only the amount is chosen at withdrawal time. Anyone who observes a salt, in the mempool, in a
reverted transaction or in an old block, and even holds the depositor's key, can at most pay the
depositor's own recipient and advance the account to the depositor's own next commitment, whose salt
they do not know.

Additional properties:

- **Bounded payouts.** The recipient receives 100,000 gas. If the transfer fails, the amount is
  credited to `claimable[recipient]` instead of reverting the withdrawal.
- **No half-completed withdrawals.** The vault refuses to start a payout without enough gas to finish
  either path (`InsufficientGas`).
- **Return-data bombs neutralized.** The payout call copies no return data.
- **Re-entrancy lock** in transient storage (EIP-1153).
- **Replay protection** across chains, vaults and account reopenings: chain ID, vault address and a
  persistent nonce are part of every commitment.
- **Top-ups cannot be redirected.** `deposit` reverts unless the caller names the current commitment.
- **Solvency invariant.** `address(vault).balance == totalLocked == Σ balances + Σ claimable`, checked
  by the invariant suite after every random action sequence.

**Design history.** An earlier two-step design (announce an intent, then reveal the salt) was replaced
after an internal review showed that a reveal which failed or landed late exposed a reusable salt.
Every scenario from that review is now a regression test (`test_Attack_*` in
[`contracts/test/Vault.t.sol`](contracts/test/Vault.t.sol)), and the invariant suite includes an
attacker that replays every salt ever revealed.

**Out of scope.** Malware that controls your machine while you enter your password, loss of the record
file together with all backups (funds become unrecoverable by design), and bugs in your wallet.

## Repository layout

```text
contracts/            Solidity vault, Foundry tests and deployment script
desktop/              Desktop app (Tauri): the dashboard with native record saving
sdk/                  `pairlock-vault` npm package: records, calldata, status decoding
cli/                  `pairlock` command-line tool (Rust): records, calldata, read-only status
app/                  Web dashboard (static ES modules, no framework)
index.html, main.js   Project website
config.js             Network, vault address and links used by the website
scripts/              End-to-end tests: CLI on anvil, web/CLI interop, dashboard in headless Chrome
.github/workflows/    CI and tagged releases
```

## Quick start

Requirements: [Foundry](https://book.getfoundry.sh/), [Rust](https://rustup.rs/) (stable),
Node.js 22+ and Python 3 (for a static file server).

```bash
git clone --recurse-submodules https://github.com/pairlock-dev/PairLock-Vault.git
cd PairLock-Vault

# 1. Start a local chain
anvil

# 2. Deploy (anvil test key 0; never use it anywhere else)
cd contracts
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast \
  --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
cd ..

# 3. Serve the site and open http://127.0.0.1:5173/app/
python3 -m http.server 5173
```

The first deployment from anvil's account 0 lands at the address already configured in
[`config.js`](config.js).

## Command-line tool

The CLI never signs and never broadcasts. It writes records, prints calldata for any signer
(cast, viem, ethers, a hardware wallet) and makes read-only RPC calls.

```bash
cd cli && cargo build --release      # binary at target/release/pairlock

pairlock init
pairlock commit --vault 0xVAULT --depositor 0xYOU --rpc "$RPC_URL"
cast send 0xVAULT "depositAndCommit(bytes32)" <commitment> --value 1ether --ledger

pairlock status          --record .pairlock/records/<file>.json --rpc "$RPC_URL"
pairlock encode-withdraw --record <file> --amount 0.5ether      --rpc "$RPC_URL"
pairlock encode-withdraw --record <file> --close                --rpc "$RPC_URL"
pairlock top-up          --record <file>                        --rpc "$RPC_URL"
```

| Variable | Purpose |
|---|---|
| `RPC_URL` | Default for `--rpc` |
| `VAULT` | Default for `--vault` |
| `PAIRLOCK_DIR` | Records folder (default `.pairlock`) |
| `PAIRLOCK_PASSWORD` | Record password, for scripted use |

`encode-withdraw` and `top-up` also work fully offline with `--nonce` instead of `--rpc`.

## Web dashboard

The dashboard in [`app/`](app) is a set of static files with no build step. It reads the vault over
JSON-RPC and sends transactions through any EIP-1193 browser wallet.

- Records are created and encrypted in the browser and downloaded **before** the deposit is sent.
- Every transaction is simulated with `eth_estimateGas` first; a call that would revert is never
  broadcast.
- A strict Content Security Policy allows no third-party scripts.
- Cryptography comes from the widely used [`@noble`](https://paulmillr.com/noble/) libraries, vendored as
  a reproducible bundle (`npm run build:vendor`; CI verifies it byte for byte).

## Desktop app

The desktop app ([`desktop/`](desktop)) runs the same dashboard in the operating system's webview
([Tauri](https://tauri.app/)), with records saved through the native save dialog. It never holds or
sees a private key. Transactions are signed with an **external signer**: the app prepares and
simulates each transaction, shows the destination, value, calldata and a ready `cast send` command
(use `--ledger`, `--trezor` or `--account`), and detects the transaction on chain once it is sent.
The same mode is available in the web dashboard.

```bash
npm ci
npm run desktop:dev      # development window
npm run desktop:build    # installer for the current platform
```

Tagged releases build installers for Windows (`.exe`, `.msi`), macOS (Apple silicon and Intel `.dmg`)
and Linux (`.AppImage`, `.deb`). The builds are not code-signed yet, so Windows SmartScreen and macOS
Gatekeeper ask once before the first launch.

## JavaScript SDK

[`pairlock-vault`](sdk) on npm exposes the record format and protocol for integrations:

```bash
npm install pairlock-vault
```

```js
import { parseRecord, openRecord, readStatus, planWithdraw, parseEther } from "pairlock-vault";

const record = parseRecord(json, { chainId, vault });
const links = await openRecord(record, password);
const status = await readStatus({ rpcUrl, vault, depositor: record.depositor });
const { data, gasLimitMin } = planWithdraw(record, links, status, { amount: parseEther("0.5") });
// send { to: vault, data, gas: gasLimitMin } with viem, ethers or any signer
```

The SDK never signs or sends. `scripts/interop.mjs` checks that the SDK, the CLI and the dashboard
produce identical records and calldata.

## Development

```bash
cd contracts && forge test           # 25 tests + 4 invariants
cd cli && cargo test
cd sdk && npm ci && npm test
npm ci
bash scripts/e2e.sh                  # CLI against a fresh anvil (port 8546)
node scripts/interop.mjs             # web and CLI agree; hashes match Solidity's abi.encode
node scripts/web-e2e.mjs             # dashboard in headless Chrome (set CHROME if needed)
```

CI runs all of the above, plus `forge fmt --check` and `cargo fmt --check`, on every push and pull
request. The scripts use anvil's publicly known test keys; never use those keys with real funds.

## Releases and verification

Pushing a tag such as `v0.1.0` runs [`release.yml`](.github/workflows/release.yml), which builds the
CLI for Linux (x86_64), Windows (x86_64) and macOS (Apple silicon and Intel), publishes a
`SHA256SUMS` file and attaches signed build provenance. Verify a download with:

```bash
sha256sum -c SHA256SUMS --ignore-missing
gh attestation verify pairlock-linux-x86_64 --repo pairlock-dev/PairLock-Vault
```

## Roadmap

- [x] Vault contract with commitment chains, adversarial and invariant test suites
- [x] Command-line tool and web dashboard sharing one record format
- [x] CI and reproducible, attested CLI releases
- [x] Desktop app (Windows, macOS, Linux) with external-signer support
- [x] JavaScript SDK (`pairlock-vault` on npm)
- [ ] Independent security audit
- [ ] Public testnet deployment, then mainnet
- [ ] WalletConnect signing in the desktop app
- [ ] Code-signed desktop installers

## Security

Please do not open public issues for vulnerabilities. Report them privately through
[GitHub Security Advisories](https://github.com/pairlock-dev/PairLock-Vault/security/advisories/new).
See [SECURITY.md](SECURITY.md) for scope and response targets.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the development
workflow and the checks a pull request must pass.

## License

Released under the [MIT License](LICENSE). Copyright © 2026 PairLock Vault contributors.
