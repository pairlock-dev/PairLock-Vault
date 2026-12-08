# Contributing to PairLock Vault

Thank you for your interest in improving PairLock Vault. This document describes how to set up the
project and what a pull request needs before it can be merged.

## Setup

```bash
git clone --recurse-submodules https://github.com/pairlock-dev/PairLock-Vault.git
cd PairLock-Vault
npm ci
```

You also need [Foundry](https://book.getfoundry.sh/), a stable [Rust](https://rustup.rs/) toolchain,
Node.js 22+ and Google Chrome (for the browser test).

## Before opening a pull request

Run the same checks as CI:

```bash
(cd contracts && forge fmt --check && forge test)
(cd cli && cargo fmt --check && cargo test)
(cd cli && cargo build --release)
bash scripts/e2e.sh
node scripts/interop.mjs
node scripts/web-e2e.mjs
```

## Guidelines

- **Contract changes** need tests. Security-relevant changes need an adversarial test that fails
  without the change.
- **Record format or hashing changes** must keep the CLI (`cli/src/record.rs`) and the web
  (`app/chain.js`) identical; `scripts/interop.mjs` enforces this.
- **Dependencies:** keep them minimal. If you change `@noble/*`, rebuild the vendored bundle with
  `npm run build:vendor` and commit it.
- **User-facing claims** on the website must be accurate. Do not describe something as deployed,
  audited or released before it is.
- Keep commits focused and describe *why* in the commit message.

## Reporting security issues

Do not use issues or pull requests for vulnerabilities. See [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
