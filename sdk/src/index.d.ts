export type Hex = `0x${string}`;
export type Address = `0x${string}`;

export interface EncryptedSeed {
  kdf: "argon2id";
  m_cost: number;
  t_cost: number;
  p_cost: number;
  kdf_salt: Hex;
  cipher: "xchacha20poly1305";
  nonce: Hex;
  ciphertext: Hex;
}

/** A PairLock record (version 2). Same format as the `pairlock` CLI and the web dashboard. */
export interface VaultRecord {
  version: 2;
  chain_id: number;
  vault: Address;
  depositor: Address;
  recipient: Address;
  start_nonce: number;
  length: number;
  /** First commitment: the value for depositAndCommit. */
  commitment: Hex;
  seed?: Hex;
  encrypted_seed?: EncryptedSeed;
  created_at: number;
}

/** salts[i] and commits[i] for vault nonce start_nonce + i; commits[length] is zero. */
export interface Links {
  salts: Hex[];
  commits: Hex[];
}

export interface VaultStatus {
  active: boolean;
  balance: bigint;
  nonce: number;
  commitment: Hex;
  claimable: bigint;
}

export interface WithdrawPlan {
  data: Hex;
  /** Index of the link used. */
  link: number;
  close: boolean;
  /** Wei paid (the whole balance when closing). */
  amount: bigint;
  /** Sign with at least this gas limit. */
  gasLimitMin: bigint;
}

export const RECORD_VERSION: 2;
export const DEFAULT_LENGTH: 64;
export const MAX_LENGTH: 1024;
export const ZERO32: Hex;
export const COMMIT_TAG: Hex;
export const SALT_TAG: Hex;
export const WITHDRAW_MIN_GAS: bigint;
/** Human-readable ABI (viem parseAbi / ethers Interface). */
export const vaultAbi: readonly string[];

export function toHex(bytes: Uint8Array): Hex;
export function fromHex(hex: string): Uint8Array;
export function keccak(data: Uint8Array | string): Uint8Array;
export function isAddress(value: unknown): value is Address;
export function checksum(address: string): Address;
export function parseEther(value: string | number): bigint;
export function formatEther(wei: bigint | number | string): string;
export function encode(...words: Array<Hex | string | bigint | number | boolean>): Hex;
export function selector(signature: string): Hex;

export function commitmentOf(args: {
  chainId: number | bigint;
  vault: Address;
  depositor: Address;
  recipient: Address;
  nonce: number | bigint;
  salt: Hex;
  next: Hex;
}): Hex;
export function saltAt(seed: Hex, index: number | bigint): Hex;
export function deriveLinks(args: {
  chainId: number | bigint;
  vault: Address;
  depositor: Address;
  recipient: Address;
  startNonce: number;
  length: number;
  seed: Hex;
}): Links;

export function createRecord(args: {
  chainId: number | bigint;
  vault: Address;
  depositor: Address;
  /** Defaults to the depositor. Fixed for every withdrawal of the record. */
  recipient?: Address;
  /** The vault's current nonce for the depositor. Default 0. */
  startNonce?: number;
  /** Withdrawals the record allows. Default 64. */
  length?: number;
  /** At least 8 characters. */
  password: string;
  createdAt?: number;
}): Promise<{ record: VaultRecord; links: Links }>;
export function parseRecord(input: string | object, expect?: { chainId?: number | bigint; vault?: Address }): VaultRecord;
export function openRecord(record: VaultRecord | string, password?: string): Promise<Links>;
export function linkIndex(record: VaultRecord, nonce: number | bigint): number;

export function encodeDepositAndCommit(commitment: Hex): Hex;
export function encodeDeposit(expectedCommitment: Hex): Hex;
export function encodeWithdraw(args: { salt: Hex; recipient: Address; amount?: bigint; next: Hex; close?: boolean }): Hex;
export function encodeClaim(): Hex;
export function encodeStatus(depositor: Address): Hex;
export function planWithdraw(record: VaultRecord, links: Links, status: VaultStatus, options: { amount?: bigint; close?: boolean }): WithdrawPlan;

export function decodeStatus(returnData: Hex): VaultStatus;
export function decodeError(revertData: string): { name: string; message: string } | null;
export function readStatus(args: { rpcUrl: string; vault: Address; depositor: Address; fetch?: typeof fetch }): Promise<VaultStatus>;
