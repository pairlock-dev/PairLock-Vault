// pairlock-vault: JavaScript SDK for PairLock Vault.
// Records, commitment chains, calldata and status decoding. Byte-for-byte compatible with the
// `pairlock` CLI and the web dashboard. This package never signs and never sends transactions.
import { keccak_256 } from "@noble/hashes/sha3.js";
import { argon2idAsync } from "@noble/hashes/argon2.js";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";

/* ------------------------------------------------------------ bytes and addresses */
const te = new TextEncoder();
const HEX = /^[0-9a-f]*$/i;

/** Uint8Array -> 0x-prefixed lowercase hex. */
export const toHex = (b) => "0x" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
/** 0x-prefixed (or bare) hex -> Uint8Array. */
export function fromHex(h) {
  const s = String(h).replace(/^0x/, "");
  if (s.length % 2 || !HEX.test(s)) throw new TypeError("not hex: " + h);
  return Uint8Array.from(s.match(/../g) || [], (x) => parseInt(x, 16));
}
/** keccak256 of bytes or of a UTF-8 string. */
export const keccak = (data) => keccak_256(typeof data === "string" ? te.encode(data) : data);
/** True for a 0x address that is not the zero address. */
export const isAddress = (v) => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v) && !/^0x0{40}$/.test(v);
/** EIP-55 checksum form. */
export function checksum(address) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new TypeError("not an address: " + address);
  const l = address.toLowerCase().slice(2);
  const h = toHex(keccak(l)).slice(2);
  return "0x" + [...l].map((c, i) => (parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c)).join("");
}
const lc = (a) => String(a).toLowerCase();
const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

/* ------------------------------------------------------------ amounts */
const WEI = 10n ** 18n;
/** "1.5" -> 1500000000000000000n */
export function parseEther(value) {
  const t = String(value).trim();
  if (!/^\d*\.?\d*$/.test(t) || t === "" || t === ".") throw new TypeError("not an ETH amount: " + value);
  const [i, f = ""] = t.split(".");
  if (f.length > 18) throw new RangeError("more than 18 decimals: " + value);
  return BigInt(i || "0") * WEI + BigInt((f + "0".repeat(18)).slice(0, 18));
}
/** 1500000000000000000n -> "1.5" */
export function formatEther(wei) {
  wei = BigInt(wei);
  const neg = wei < 0n;
  if (neg) wei = -wei;
  const i = wei / WEI, f = (wei % WEI).toString().padStart(18, "0").replace(/0+$/, "");
  return (neg ? "-" : "") + (f ? `${i}.${f}` : `${i}`);
}

/* ------------------------------------------------------------ ABI (every argument is one static word) */
function word(v) {
  if (typeof v === "bigint" || typeof v === "number" || typeof v === "boolean") {
    const n = BigInt(v);
    if (n < 0n || n >= 1n << 256n) throw new RangeError("uint256 out of range");
    return n.toString(16).padStart(64, "0");
  }
  const s = String(v).replace(/^0x/, "").toLowerCase();
  if (!HEX.test(s)) throw new TypeError("bad ABI word " + v);
  if (s.length === 40) return s.padStart(64, "0");
  if (s.length === 64) return s;
  throw new TypeError("bad ABI word " + v);
}
/** abi.encode of static words (bytes32, address, uint, bool). */
export const encode = (...words) => "0x" + words.map(word).join("");
/** 4-byte selector of a function signature. */
export const selector = (signature) => toHex(keccak(signature).slice(0, 4));
const call = (sig, ...ws) => selector(sig) + encode(...ws).slice(2);
const words = (hex) => (String(hex).replace(/^0x/, "").match(/.{64}/g) || []).map((w) => "0x" + w);

/* ------------------------------------------------------------ protocol constants */
export const RECORD_VERSION = 2;
export const DEFAULT_LENGTH = 64;
export const MAX_LENGTH = 1024;
export const ZERO32 = "0x" + "0".repeat(64);
export const COMMIT_TAG = toHex(keccak("pairlock-vault.commit.v2"));
export const SALT_TAG = toHex(keccak("pairlock-vault.salt.v2"));
/** Lowest gas limit to sign a withdrawal with (above the vault's InsufficientGas floor, with margin). */
export const WITHDRAW_MIN_GAS = 300000n;

/** Human-readable ABI of the vault (works with viem's parseAbi and ethers' Interface). */
export const vaultAbi = [
  "function depositAndCommit(bytes32 commitment) payable",
  "function deposit(bytes32 expectedCommitment) payable",
  "function withdraw(bytes32 salt, address recipient, uint256 amount, bytes32 nextCommitment, bool close)",
  "function claim()",
  "function status(address depositor) view returns (bool active, uint256 balance, uint64 nonce, bytes32 commitment, uint256 claimableAmount)",
  "function getAccount(address depositor) view returns ((uint128 balance, uint64 nonce, bytes32 commitment))",
  "function commitmentOf(bytes32 salt, address depositor, address recipient, uint64 nonce, bytes32 next) view returns (bytes32)",
  "function claimable(address) view returns (uint256)",
  "function totalLocked() view returns (uint256)",
  "event Deposited(address indexed depositor, uint256 amount, uint64 nonce, bytes32 commitment)",
  "event ToppedUp(address indexed depositor, uint256 amount)",
  "event Withdrawn(address indexed depositor, address indexed recipient, uint256 amount, uint64 newNonce, bytes32 nextCommitment, bool paid)",
  "event Closed(address indexed depositor, uint64 nonce)",
  "event Credited(address indexed recipient, uint256 amount)",
  "event Claimed(address indexed recipient, uint256 amount)",
];

/* ------------------------------------------------------------ commitments */
/** Same as Vault.commitmentOf. */
export function commitmentOf({ chainId, vault, depositor, recipient, nonce, salt, next }) {
  return toHex(keccak(fromHex(encode(COMMIT_TAG, BigInt(chainId), vault, depositor, recipient, BigInt(nonce), salt, next))));
}
/** salt_i = keccak256(abi.encode(SALT_TAG, seed, i)) */
export const saltAt = (seed, i) => toHex(keccak(fromHex(encode(SALT_TAG, seed, BigInt(i)))));
/**
 * The whole chain of a seed. `commits[i]` is the commitment the vault holds at nonce startNonce + i;
 * `commits[length]` is zero.
 */
export function deriveLinks({ chainId, vault, depositor, recipient, startNonce, length, seed }) {
  if (!Number.isInteger(length) || length < 1 || length > MAX_LENGTH) throw new RangeError("length must be 1.." + MAX_LENGTH);
  const salts = Array.from({ length }, (_, i) => saltAt(seed, i));
  const commits = new Array(length + 1).fill(ZERO32);
  for (let i = length - 1; i >= 0; i--) {
    commits[i] = commitmentOf({ chainId, vault, depositor: lc(depositor), recipient: lc(recipient), nonce: startNonce + i, salt: salts[i], next: commits[i + 1] });
  }
  return { salts, commits };
}

/* ------------------------------------------------------------ records */
const ARGON = { m: 65536, t: 3, p: 1 };
async function kdf(password, salt, m, t, p) {
  if (m > 1 << 21 || t > 16 || p > 8) throw new Error("unsupported record encryption parameters");
  return argon2idAsync(te.encode(password), salt, { m, t, p, dkLen: 32, version: 0x13 });
}
async function encryptSeed(seed, password, aad) {
  const ks = rand(16), nonce = rand(24);
  const key = await kdf(password, ks, ARGON.m, ARGON.t, ARGON.p);
  const ct = xchacha20poly1305(key, nonce, fromHex(aad)).encrypt(fromHex(seed));
  return { kdf: "argon2id", m_cost: ARGON.m, t_cost: ARGON.t, p_cost: ARGON.p, kdf_salt: toHex(ks), cipher: "xchacha20poly1305", nonce: toHex(nonce), ciphertext: toHex(ct) };
}
async function decryptSeed(e, password, aad) {
  if (e.kdf !== "argon2id" || e.cipher !== "xchacha20poly1305") throw new Error("unsupported record encryption");
  const key = await kdf(password, fromHex(e.kdf_salt), e.m_cost, e.t_cost, e.p_cost);
  try {
    return toHex(xchacha20poly1305(key, fromHex(e.nonce), fromHex(aad)).decrypt(fromHex(e.ciphertext)));
  } catch {
    throw new Error("wrong password, or the record was modified");
  }
}

/**
 * Creates a record with a fresh random seed, encrypted with `password` (argon2id + XChaCha20-Poly1305).
 * Save `record` (JSON) BEFORE sending depositAndCommit(record.commitment): without it the deposit
 * cannot be withdrawn. `startNonce` is the vault's current nonce for the depositor (status().nonce).
 */
export async function createRecord({ chainId, vault, depositor, recipient = depositor, startNonce = 0, length = DEFAULT_LENGTH, password, createdAt }) {
  if (!isAddress(vault) || !isAddress(depositor) || !isAddress(recipient)) throw new TypeError("vault, depositor and recipient must be non-zero addresses");
  if (typeof password !== "string" || password.length < 8) throw new TypeError("password must be at least 8 characters");
  const seed = toHex(rand(32));
  const links = deriveLinks({ chainId, vault, depositor, recipient, startNonce, length, seed });
  const record = {
    version: RECORD_VERSION, chain_id: Number(chainId), vault: checksum(vault), depositor: checksum(depositor), recipient: checksum(recipient),
    start_nonce: startNonce, length, commitment: links.commits[0], encrypted_seed: await encryptSeed(seed, password, links.commits[0]),
    created_at: createdAt ?? Math.floor(Date.now() / 1000),
  };
  return { record, links };
}

/** Parses and validates a record (JSON text or object). Optionally checks it belongs to `chainId` / `vault`. */
export function parseRecord(input, { chainId, vault } = {}) {
  let r = input;
  if (typeof input === "string") {
    try { r = JSON.parse(input); } catch { throw new Error("not a record file"); }
  }
  if (r?.version === 1) throw new Error("version 1 records belong to the old vault design and do not work with this vault");
  if (r?.version !== RECORD_VERSION || !/^0x[0-9a-fA-F]{64}$/.test(r.commitment || "") || !isAddress(r.depositor) || !isAddress(r.recipient) || !isAddress(r.vault)
    || !Number.isInteger(r.start_nonce) || !Number.isInteger(r.length) || r.length < 1 || r.length > MAX_LENGTH || !(r.seed || r.encrypted_seed)) {
    throw new Error("not a record file");
  }
  if (chainId != null && r.chain_id !== Number(chainId)) throw new Error(`record is for chain ${r.chain_id}`);
  if (vault != null && lc(r.vault) !== lc(vault)) throw new Error(`record is for vault ${r.vault}`);
  return r;
}

/** Decrypts the seed and derives the chain, verified against the record's first commitment. */
export async function openRecord(record, password) {
  const r = parseRecord(record);
  const seed = r.seed || (await decryptSeed(r.encrypted_seed, password ?? "", r.commitment));
  const links = deriveLinks({ chainId: r.chain_id, vault: r.vault, depositor: r.depositor, recipient: r.recipient, startNonce: r.start_nonce, length: r.length, seed });
  if (links.commits[0] !== lc(r.commitment)) throw new Error("the seed does not open this record (corrupt record)");
  return links;
}

/** Index of the link for a vault nonce, or -1 if the nonce is outside the record. */
export const linkIndex = (record, nonce) => {
  const n = Number(nonce);
  return n >= record.start_nonce && n < record.start_nonce + record.length ? n - record.start_nonce : -1;
};

/* ------------------------------------------------------------ calldata */
export const encodeDepositAndCommit = (commitment) => call("depositAndCommit(bytes32)", commitment);
export const encodeDeposit = (expectedCommitment) => call("deposit(bytes32)", expectedCommitment);
export const encodeWithdraw = ({ salt, recipient, amount = 0n, next, close = false }) =>
  call("withdraw(bytes32,address,uint256,bytes32,bool)", salt, recipient, BigInt(amount), next, !!close);
export const encodeClaim = () => call("claim()");
export const encodeStatus = (depositor) => call("status(address)", depositor);

/**
 * Builds the withdrawal for the vault's current state. Pass the status() result, the opened links,
 * and either { amount } or { close: true }. The record's last link always closes.
 * Returns { data, link, close, amount, gasLimitMin }. Throws if the record does not match the vault.
 */
export function planWithdraw(record, links, status, { amount, close = false } = {}) {
  if (!status.active) throw new Error("the account is not active");
  const i = linkIndex(record, status.nonce);
  if (i < 0) throw new Error("the vault's nonce is outside this record (used up, or another account)");
  if (links.commits[i] !== lc(status.commitment)) throw new Error("the vault's commitment is not this record's");
  const last = i === record.length - 1;
  const closing = close || last;
  const amt = closing ? 0n : BigInt(amount ?? -1);
  if (!closing && (amt <= 0n || amt > BigInt(status.balance))) throw new RangeError("amount must be above 0 and at most the balance");
  return {
    data: encodeWithdraw({ salt: links.salts[i], recipient: lc(record.recipient), amount: amt, next: links.commits[i + 1], close: closing }),
    link: i, close: closing, amount: closing ? BigInt(status.balance) : amt, gasLimitMin: WITHDRAW_MIN_GAS,
  };
}

/* ------------------------------------------------------------ decoding */
/** Decodes the return data of status(address). */
export function decodeStatus(hex) {
  const w = words(hex);
  if (w.length !== 5) throw new Error("not a PairLock vault (v2) status() answer");
  const n = (i) => BigInt(w[i]);
  return { active: n(0) !== 0n, balance: n(1), nonce: Number(n(2)), commitment: w[3], claimable: n(4) };
}

const ERRORS = {
  "ZeroValue()": "the amount must be above zero",
  "ZeroCommitment()": "the commitment must not be zero",
  "AccountActive()": "this depositor already has an active account",
  "AccountInactive()": "this depositor has no active account",
  "CommitmentMismatch()": "the account's commitment is not the expected one (reopened with another record?)",
  "BadSecret()": "the arguments do not open the vault's current commitment",
  "AmountTooHigh(uint256)": "the amount is more than the balance",
  "NothingToClaim()": "nothing to claim",
  "TransferFailed()": "the transfer failed",
  "Reentrancy()": "re-entrant call",
  "BalanceOverflow()": "the balance would overflow",
  "InsufficientGas()": "the gas limit is too low for a withdrawal",
};
const BY_SELECTOR = Object.fromEntries(Object.keys(ERRORS).map((s) => [selector(s), s]));
/** Maps revert data to { name, message }, or null if it is not a vault error. */
export function decodeError(data) {
  if (typeof data !== "string" || data.length < 10) return null;
  const name = BY_SELECTOR[data.slice(0, 10).toLowerCase()];
  return name ? { name: name.replace(/\(.*/, ""), message: ERRORS[name] } : null;
}

/* ------------------------------------------------------------ read-only RPC helper */
/** Reads status(depositor) over JSON-RPC with fetch. Read-only. */
export async function readStatus({ rpcUrl, vault, depositor, fetch: f = globalThis.fetch }) {
  const res = await f(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: vault, data: encodeStatus(depositor) }, "latest"] }),
  });
  const j = await res.json();
  if (j.error) throw new Error(j.error.message);
  return decodeStatus(j.result);
}
