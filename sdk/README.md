# pairlock-vault

JavaScript SDK for [PairLock Vault](https://github.com/pairlock-dev/PairLock-Vault), two-factor custody
for ETH: a withdrawal needs the wallet key **and** a one-time secret from a record file on the user's
own disk.

- Creates and opens records (argon2id + XChaCha20-Poly1305), byte-for-byte compatible with the
  `pairlock` CLI and the web dashboard.
- Derives commitment chains and builds calldata for every vault call.
- Decodes `status()` and vault revert errors.
- **Never signs and never sends.** Pair it with viem, ethers, a hardware wallet or any signer.
- Two dependencies: [`@noble/hashes`](https://github.com/paulmillr/noble-hashes) and
  [`@noble/ciphers`](https://github.com/paulmillr/noble-ciphers). ESM, TypeScript types included.

> [!WARNING]
> Pre-release. The vault contract has not been audited by a third party and is not deployed on a
> public network yet.

## Install

```bash
npm install pairlock-vault
```

Node.js 20+ or any modern browser (uses `crypto.getRandomValues`).

## Usage

### Open an account

```js
import { createRecord, encodeDepositAndCommit, readStatus } from "pairlock-vault";
import { writeFile } from "node:fs/promises";

const vault = "0xVAULT";
const depositor = "0xYOU";
const { nonce } = await readStatus({ rpcUrl, vault, depositor });

const { record } = await createRecord({
  chainId: 1,
  vault,
  depositor,
  recipient: depositor,   // fixed for every withdrawal of this record
  startNonce: nonce,
  length: 64,             // withdrawals this record allows
  password,               // at least 8 characters
});

// Save the record BEFORE depositing. Without it the deposit cannot be withdrawn.
await writeFile(`${depositor.slice(2, 10).toLowerCase()}-n${nonce}.json`, JSON.stringify(record, null, 2));

const data = encodeDepositAndCommit(record.commitment);
// send { to: vault, data, value } with your signer
```

### Withdraw

```js
import { parseRecord, openRecord, readStatus, planWithdraw, parseEther } from "pairlock-vault";

const record = parseRecord(await readFile(path, "utf8"), { chainId: 1, vault });
const links = await openRecord(record, password);
const status = await readStatus({ rpcUrl, vault, depositor: record.depositor });

const plan = planWithdraw(record, links, status, { amount: parseEther("0.5") });
// or: planWithdraw(record, links, status, { close: true })

// send { to: vault, data: plan.data, gas: >= plan.gasLimitMin } from record.depositor
```

`planWithdraw` refuses records that do not match the vault's current state, so a stale or foreign
record never produces a transaction.

### With viem

```js
import { parseAbi } from "viem";
import { vaultAbi } from "pairlock-vault";

const abi = parseAbi(vaultAbi); // for readContract / decodeEventLog
// walletClient is your viem WalletClient
await walletClient.sendTransaction({ to: vault, data: plan.data, gas: plan.gasLimitMin });
```

## API

| Function | Description |
|---|---|
| `createRecord(opts)` | New record with a random seed; returns `{ record, links }` |
| `parseRecord(input, { chainId?, vault? })` | Validate a record (JSON text or object) |
| `openRecord(record, password)` | Decrypt and derive `{ salts, commits }`, verified against the record |
| `linkIndex(record, nonce)` | Link for a vault nonce, or `-1` |
| `planWithdraw(record, links, status, { amount \| close })` | Calldata for the next withdrawal |
| `encodeDepositAndCommit(c)`, `encodeDeposit(c)`, `encodeWithdraw(args)`, `encodeClaim()`, `encodeStatus(addr)` | Calldata |
| `readStatus({ rpcUrl, vault, depositor })` | Read-only `status()` over JSON-RPC |
| `decodeStatus(hex)`, `decodeError(hex)` | Decoding |
| `commitmentOf(args)`, `saltAt(seed, i)`, `deriveLinks(args)` | Protocol primitives |
| `vaultAbi` | Human-readable ABI |
| `parseEther`, `formatEther`, `checksum`, `isAddress` | Helpers |

## Protocol

```text
salt_i = keccak256(abi.encode(SALT_TAG, seed, i))
c_i    = keccak256(abi.encode(COMMIT_TAG, chainId, vault, depositor, recipient, startNonce + i, salt_i, c_{i+1}))
```

Each commitment fixes the recipient and the next commitment before its salt is revealed, so a seen
salt can only pay the depositor's own recipient. See the
[repository](https://github.com/pairlock-dev/PairLock-Vault#security-model) for the full security model.

## License

MIT
