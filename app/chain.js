// Talks to the real vault: read-only JSON-RPC for state and logs, the browser wallet (EIP-1193) for
// transactions. Records use exactly the CLI's format and crypto, so they work in both.
import { keccak_256, argon2idAsync, xchacha20poly1305 } from "./vendor/crypto.js";

const C = window.SITE;
export const NET = C.network;

/* ------------------------------------------------------------ bytes */
const te = new TextEncoder();
export const toHex = (b) => "0x" + [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export const fromHex = (h) => {
  const s = h.replace(/^0x/, "");
  if (s.length % 2 || /[^0-9a-f]/i.test(s)) throw new Error("not hex: " + h);
  return Uint8Array.from(s.match(/../g) || [], (x) => parseInt(x, 16));
};
export const keccak = (b) => keccak_256(typeof b === "string" ? te.encode(b) : b);
export const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
export const isAddr = (v) => /^0x[0-9a-fA-F]{40}$/.test(v) && !/^0x0{40}$/.test(v);
export const lc = (a) => (a || "").toLowerCase();
export const short = (a) => (a ? a.slice(0, 6) + "…" + a.slice(-4) : "—");
export function checksum(a) {
  const l = lc(a).slice(2);
  const h = toHex(keccak(l)).slice(2);
  return "0x" + [...l].map((c, i) => (parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c)).join("");
}

/* ------------------------------------------------------------ amounts */
const WEI = 10n ** 18n;
export function parseEth(s) {
  const t = String(s).trim();
  if (!/^\d*\.?\d*$/.test(t) || t === "" || t === ".") throw new Error("Enter an amount in ETH, like 0.5");
  const [i, f = ""] = t.split(".");
  if (f.length > 18) throw new Error("At most 18 decimals");
  return BigInt(i || "0") * WEI + BigInt((f + "0".repeat(18)).slice(0, 18));
}
export function fmtEth(wei, max = 6) {
  wei = BigInt(wei);
  const i = wei / WEI, f = (wei % WEI).toString().padStart(18, "0").slice(0, max).replace(/0+$/, "");
  return f ? `${i}.${f}` : `${i}`;
}

/* ------------------------------------------------------------ ABI (all static words) */
const word = (v) => {
  if (typeof v === "bigint" || typeof v === "number") return BigInt(v).toString(16).padStart(64, "0");
  const s = v.replace(/^0x/, "").toLowerCase();
  if (s.length === 40) return s.padStart(64, "0");
  if (s.length === 64) return s;
  throw new Error("bad ABI word " + v);
};
export const encode = (...ws) => "0x" + ws.map(word).join("");
const sel = (sig) => toHex(keccak(sig).slice(0, 4));
export const calldata = (sig, ...ws) => sel(sig) + encode(...ws).slice(2);
const words = (hex) => (hex.replace(/^0x/, "").match(/.{64}/g) || []).map((w) => "0x" + w);

const COMMIT_TAG = toHex(keccak("pairlock-vault.commit.v2"));
const SALT_TAG = toHex(keccak("pairlock-vault.salt.v2"));
export const ZERO32 = "0x" + "0".repeat(64);
/** Same as Vault.commitmentOf. */
export const commitmentOf = (salt, dep, rcp, nonce, next) =>
  toHex(keccak(fromHex(encode(COMMIT_TAG, BigInt(NET.chainId), C.vault, dep, rcp, BigInt(nonce), salt, next))));
export const saltAt = (seed, i) => toHex(keccak(fromHex(encode(SALT_TAG, seed, BigInt(i)))));
/** The whole chain of a seed: salts[i], commits[i] (commits[length] = 0). */
export function deriveLinks(seed, dep, rcp, start, length) {
  const salts = Array.from({ length }, (_, i) => saltAt(seed, i));
  const commits = new Array(length + 1).fill(ZERO32);
  for (let i = length - 1; i >= 0; i--) commits[i] = commitmentOf(salts[i], dep, rcp, start + i, commits[i + 1]);
  return { salts, commits };
}
export const WITHDRAW_SIG = "withdraw(bytes32,address,uint256,bytes32,bool)";
/** Lowest gas limit we sign a withdrawal with: above the vault's InsufficientGas floor with margin. */
export const WITHDRAW_MIN_GAS = 300000n;

const ERRORS = Object.fromEntries([
  "ZeroValue()", "ZeroCommitment()", "AccountActive()", "AccountInactive()", "CommitmentMismatch()", "BadSecret()",
  "AmountTooHigh(uint256)", "NothingToClaim()", "TransferFailed()", "Reentrancy()", "BalanceOverflow()", "InsufficientGas()",
].map((s) => [sel(s), s]));
const ERROR_TEXT = {
  "ZeroValue()": "Enter an amount above zero.",
  "AccountActive()": "This wallet already has an active account.",
  "AccountInactive()": "This wallet has no active account.",
  "CommitmentMismatch()": "The vault's account does not belong to this record. It may have been reopened with another record.",
  "BadSecret()": "This record does not match the vault's current commitment.",
  "AmountTooHigh(uint256)": "The amount is more than the balance.",
  "NothingToClaim()": "Nothing to claim.",
  "InsufficientGas()": "The gas limit is too low for a withdrawal.",
  "BalanceOverflow()": "That balance would be too large.",
};
export function explainRevert(e) {
  const data = e?.data?.data || e?.data || (typeof e?.message === "string" && e.message.match(/0x[0-9a-f]{8,}/i)?.[0]);
  if (typeof data === "string" && data.length >= 10) {
    const name = ERRORS[data.slice(0, 10).toLowerCase()];
    if (name) return ERROR_TEXT[name] || name;
  }
  if (e?.code === 4001) return "You rejected the request in your wallet.";
  return e?.message || String(e);
}

/* ------------------------------------------------------------ read RPC */
let rid = 0;
export async function rpc(method, params = []) {
  const res = await fetch(NET.rpc, {
    method: "POST",
    signal: AbortSignal.timeout(15000), // a stuck node must not freeze polling forever
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method, params }),
  });
  const j = await res.json();
  if (j.error) { const e = new Error(j.error.message); e.data = j.error.data; e.code = j.error.code; throw e; }
  return j.result;
}
export const blockNumber = async () => Number(await rpc("eth_blockNumber"));
export const call = (data) => rpc("eth_call", [{ to: C.vault, data }, "latest"]);
export const hasCode = async () => (await rpc("eth_getCode", [C.vault, "latest"])).length > 2;
export const totalLocked = async () => BigInt(await call(calldata("totalLocked()")));
export const claimable = async (a) => BigInt(await call(calldata("claimable(address)", a)));
export async function status(dep) {
  const w = words(await call(calldata("status(address)", dep)));
  if (w.length !== 5) throw new Error("The contract at this address is not a PairLock vault (v2).");
  const n = (i) => BigInt(w[i]);
  return { active: n(0) !== 0n, balance: n(1), nonce: Number(n(2)), commitment: w[3], claimable: n(4) };
}

/* ------------------------------------------------------------ logs */
const EV = {
  Deposited: "Deposited(address,uint256,uint64,bytes32)",
  ToppedUp: "ToppedUp(address,uint256)",
  Withdrawn: "Withdrawn(address,address,uint256,uint64,bytes32,bool)",
  Closed: "Closed(address,uint64)",
  Credited: "Credited(address,uint256)",
  Claimed: "Claimed(address,uint256)",
};
const TOPIC = Object.fromEntries(Object.entries(EV).map(([k, s]) => [toHex(keccak(s)), k]));
const topicAddr = (t) => "0x" + t.slice(26);
function parseLog(l) {
  const type = TOPIC[l.topics[0]];
  if (!type) return null;
  const d = words(l.data);
  const e = { type, block: Number(l.blockNumber), tx: l.transactionHash, idx: Number(l.logIndex), addr: topicAddr(l.topics[1]) };
  if (type === "Deposited") Object.assign(e, { amount: BigInt(d[0]), nonce: Number(d[1]) });
  if (type === "ToppedUp" || type === "Credited" || type === "Claimed") e.amount = BigInt(d[0]);
  if (type === "Withdrawn") Object.assign(e, { recipient: topicAddr(l.topics[2]), amount: BigInt(d[0]), nonce: Number(d[1]), paid: BigInt(d[3]) !== 0n });
  if (type === "Closed") e.nonce = Number(d[0]);
  return e;
}
// Public RPCs cap eth_getLogs ranges (often 1k-10k blocks); the chunk shrinks on error and grows back on success.
let span = 5000;
export async function logs(from, to) {
  const out = [];
  for (let a = from; a <= to; ) {
    const b = Math.min(to, a + span - 1);
    let ls;
    try {
      ls = await rpc("eth_getLogs", [{ address: C.vault, fromBlock: "0x" + a.toString(16), toBlock: "0x" + b.toString(16) }]);
    } catch (e) {
      if (span <= 1) throw e;
      span = Math.max(1, Math.floor(span / 2));
      continue;
    }
    for (const l of ls) { const e = parseLog(l); if (e) out.push(e); }
    a = b + 1;
    if (span < 50000) span = Math.min(50000, span * 2);
  }
  return out;
}

/* ------------------------------------------------------------ wallet */
// Two ways to sign, and the app never holds a key in either:
//  - "injected": an EIP-1193 browser wallet (window.ethereum)
//  - "external": any signer (hardware wallet through cast, Frame, a wallet that accepts raw calldata).
//    The app prepares and simulates the transaction, shows it, and detects it on chain.
export const eth = () => window.ethereum;
let mode = "injected";
export const signerMode = () => mode;
export const setSignerMode = (m) => { mode = m; };
let externalUi = null;
/** app.js registers the dialog: ({ tx, gas, hashInput }) => Promise<string hash>; reject to cancel. */
export const setExternalSigner = (fn) => { externalUi = fn; };
const SEL_EVENT = {
  [sel("depositAndCommit(bytes32)")]: "Deposited",
  [sel("deposit(bytes32)")]: "ToppedUp",
  [sel("withdraw(bytes32,address,uint256,bytes32,bool)")]: "Withdrawn",
  [sel("claim()")]: "Claimed",
};
/** Resolves with the hash of the first vault event of the expected kind from `from` after `fromBlock`. */
export async function watchFor(from, data, fromBlock, isDone) {
  const want = SEL_EVENT[data.slice(0, 10)];
  if (!want) throw new Error("Unknown vault call");
  let scanned = fromBlock;
  while (!isDone()) {
    const head = await blockNumber();
    if (head > scanned) {
      const hit = (await logs(scanned + 1, head)).find((e) => e.type === want && e.addr === lc(from));
      if (hit) return hit.tx;
      scanned = head;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}
export async function connect() {
  if (!eth()) throw new Error("No browser wallet found. Install one (MetaMask, Rabby, Coinbase Wallet) and reload.");
  const [a] = await eth().request({ method: "eth_requestAccounts" });
  return lc(a);
}
async function ensureChain() {
  const id = Number(await eth().request({ method: "eth_chainId" }));
  if (id === NET.chainId) return;
  const hex = "0x" + NET.chainId.toString(16);
  try {
    await eth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
  } catch (e) {
    if (e.code !== 4902) throw e;
    await eth().request({ method: "wallet_addEthereumChain", params: [{
      chainId: hex, chainName: NET.name, rpcUrls: [NET.rpc],
      nativeCurrency: { name: NET.symbol || "Ether", symbol: NET.symbol || "ETH", decimals: 18 },
      blockExplorerUrls: NET.explorer ? [NET.explorer] : undefined,
    }] });
  }
}
/** Simulates first (so a reverting tx is never broadcast), then sends and waits for the receipt. */
export async function send(from, data, value = 0n, onSent, minGas = 0n) {
  if (mode === "injected") await ensureChain();
  const tx = { from, to: C.vault, data, value: "0x" + value.toString(16) };
  let gas;
  try { gas = BigInt(await rpc("eth_estimateGas", [tx])); }
  catch (e) { throw new Error(explainRevert(e)); }
  let limit = gas + gas / 5n;
  if (limit < minGas) limit = minGas;
  let hash;
  if (mode === "external") {
    if (!externalUi) throw new Error("No external signer UI");
    hash = await externalUi({ tx, gas: limit, startBlock: await blockNumber() });
  } else {
    hash = await eth().request({ method: "eth_sendTransaction", params: [{ ...tx, gas: "0x" + limit.toString(16) }] });
  }
  onSent?.(hash);
  for (;;) {
    const r = await rpc("eth_getTransactionReceipt", [hash]);
    if (r) {
      if (r.status !== "0x1") throw new Error("Transaction reverted: " + hash);
      return { hash, block: Number(r.blockNumber) };
    }
    await new Promise((res) => setTimeout(res, 1200));
  }
}

/* ------------------------------------------------------------ records (same format as the CLI) */
// One record = one secret seed = a chain of `length` withdrawals for one depositor and one fixed recipient.
const ARGON = { m: 65536, t: 3, p: 1 };
export const DEFAULT_LENGTH = 64;
async function kdf(pw, salt, m, t, p) {
  if (m > 1 << 21 || t > 16 || p > 8) throw new Error("Unsupported record encryption parameters.");
  return argon2idAsync(te.encode(pw), salt, { m, t, p, dkLen: 32, version: 0x13 });
}
async function encryptSeed(seed, pw, commitment) {
  const ks = rand(16), nonce = rand(24);
  const key = await kdf(pw, ks, ARGON.m, ARGON.t, ARGON.p);
  const ct = xchacha20poly1305(key, nonce, fromHex(commitment)).encrypt(fromHex(seed));
  return { kdf: "argon2id", m_cost: ARGON.m, t_cost: ARGON.t, p_cost: ARGON.p, kdf_salt: toHex(ks), cipher: "xchacha20poly1305", nonce: toHex(nonce), ciphertext: toHex(ct) };
}
async function decryptSeed(e, pw, commitment) {
  if (e.kdf !== "argon2id" || e.cipher !== "xchacha20poly1305") throw new Error("Unsupported record encryption.");
  const key = await kdf(pw, fromHex(e.kdf_salt), e.m_cost, e.t_cost, e.p_cost);
  try { return toHex(xchacha20poly1305(key, fromHex(e.nonce), fromHex(commitment)).decrypt(fromHex(e.ciphertext))); }
  catch { throw new Error("Wrong password, or the record was modified."); }
}
/** A new record with a fresh seed. Returns { record, links }. */
export async function makeRecord({ dep, rcp, nonce, pw, length = DEFAULT_LENGTH }) {
  const seed = toHex(rand(32));
  const links = deriveLinks(seed, dep, rcp, nonce, length);
  const record = {
    version: 2, chain_id: NET.chainId, vault: checksum(C.vault), depositor: checksum(dep), recipient: checksum(rcp),
    start_nonce: nonce, length, commitment: links.commits[0], encrypted_seed: await encryptSeed(seed, pw, links.commits[0]),
    created_at: Math.floor(Date.now() / 1000),
  };
  return { record, links };
}
export function parseRecord(text) {
  let r;
  try { r = JSON.parse(text); } catch { throw new Error("Not a record file."); }
  if (r?.version === 1) throw new Error("This is a version 1 record from the old vault design. It does not work with this vault.");
  if (r?.version !== 2 || !r.commitment || !isAddr(r.depositor || "") || !isAddr(r.recipient || "")
    || !Number.isInteger(r.start_nonce) || !Number.isInteger(r.length) || r.length < 1 || r.length > 1024) throw new Error("Not a record file.");
  if (r.chain_id !== NET.chainId || lc(r.vault) !== lc(C.vault)) throw new Error(`This record is for another vault or chain (${r.chain_id}).`);
  return r;
}
/** Opens the seed and returns the chain, verified against the record's first commitment. */
export async function openRecord(r, pw) {
  const seed = r.seed || (r.encrypted_seed ? await decryptSeed(r.encrypted_seed, pw, r.commitment) : null);
  if (!seed) throw new Error("The record has no secret.");
  const links = deriveLinks(seed, r.depositor, r.recipient, r.start_nonce, r.length);
  if (links.commits[0] !== lc(r.commitment)) throw new Error("The secret does not open this record (corrupt record).");
  return links;
}
/** Link index for a vault nonce, or -1. */
export const linkIndex = (r, nonce) => (nonce >= r.start_nonce && nonce < r.start_nonce + r.length ? nonce - r.start_nonce : -1);
export const recordName = (dep, nonce) => `${lc(dep).slice(2, 10)}-n${nonce}.json`;
/** Saves a record. Resolves true once written; throws if the user cancels (so nothing gets sent). */
export async function download(obj, name) {
  const text = JSON.stringify(obj, null, 2) + "\n";
  const tauri = window.__TAURI__;
  if (tauri?.core?.invoke) {
    const path = await tauri.core.invoke("save_record", { name, contents: text });
    if (!path) throw new Error("The record was not saved, so nothing was sent.");
    return true;
  }
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
