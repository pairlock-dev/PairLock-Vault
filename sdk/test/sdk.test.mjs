// Unit tests. Expected values were computed with Foundry's `cast` (Solidity's abi.encode + keccak256).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as P from "../src/index.js";

const VAULT = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const DEP = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const RCP = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const S11 = "0x" + "11".repeat(32), S22 = "0x" + "22".repeat(32), S33 = "0x" + "33".repeat(32);

test("tags match Solidity", () => {
  assert.equal(P.COMMIT_TAG, "0xe6085c752a4b3048d30f1bf029a6e4bc551b383a0c33ceec1c18e16e2664d40c");
  assert.equal(P.SALT_TAG, "0x901135e38369639786c8192bbcc6e3911a06ea856897cfa900027fc2fbf56423");
});

test("commitmentOf matches Solidity abi.encode + keccak256", () => {
  const c = P.commitmentOf({ chainId: 31337, vault: VAULT, depositor: DEP, recipient: RCP, nonce: 7, salt: S11, next: S22 });
  assert.equal(c, "0x4ccb6a2d493d7bd027d00e65e45d35a1f5268d4213c66b101c9af61d538d4bfd");
});

test("saltAt matches Solidity", () => {
  assert.equal(P.saltAt(S33, 5), "0x10c056d067a151d1997e4b6013678fab05a98545702c4c84446354095c5aab70");
});

test("withdraw calldata matches cast calldata", () => {
  assert.equal(
    P.encodeWithdraw({ salt: S11, recipient: RCP, amount: 1000n, next: S22, close: true }),
    "0xa866e743" + "11".repeat(32) + "0".repeat(24) + "3c44cdddb6a900fa2b585dd299e03d12fa4293bc" +
      (1000).toString(16).padStart(64, "0") + "22".repeat(32) + "1".padStart(64, "0"),
  );
});

test("chain shape: ends in zero, links point at each other", () => {
  const l = P.deriveLinks({ chainId: 1, vault: VAULT, depositor: DEP, recipient: DEP, startNonce: 3, length: 4, seed: S33 });
  assert.equal(l.commits.length, 5);
  assert.equal(l.commits[4], P.ZERO32);
  assert.equal(l.commits[2], P.commitmentOf({ chainId: 1, vault: VAULT, depositor: DEP, recipient: DEP, nonce: 5, salt: l.salts[2], next: l.commits[3] }));
  assert.equal(new Set(l.salts).size, 4);
});

test("records: create, parse, open, wrong password, tamper", async () => {
  const { record, links } = await P.createRecord({ chainId: 31337, vault: VAULT, depositor: DEP, recipient: RCP, length: 3, password: "test-pass-123" });
  assert.equal(record.version, 2);
  assert.equal(record.recipient, RCP);
  assert.ok(record.encrypted_seed && !record.seed);
  const parsed = P.parseRecord(JSON.stringify(record), { chainId: 31337, vault: VAULT });
  const opened = await P.openRecord(parsed, "test-pass-123");
  assert.deepEqual(opened, links);
  await assert.rejects(P.openRecord(record, "wrong-password"), /wrong password/);
  const moved = { ...record, commitment: links.commits[1] };
  await assert.rejects(P.openRecord(moved, "test-pass-123"));
  assert.throws(() => P.parseRecord({ ...record, version: 1 }), /version 1/);
  assert.throws(() => P.parseRecord(record, { chainId: 1 }), /chain/);
});

test("planWithdraw: amount, close, last link, mismatches", async () => {
  const { record, links } = await P.createRecord({ chainId: 31337, vault: VAULT, depositor: DEP, length: 2, password: "test-pass-123" });
  const st = { active: true, balance: 10n, nonce: 0, commitment: links.commits[0], claimable: 0n };
  const w = P.planWithdraw(record, links, st, { amount: 4n });
  assert.equal(w.close, false);
  assert.equal(w.data, P.encodeWithdraw({ salt: links.salts[0], recipient: DEP.toLowerCase(), amount: 4n, next: links.commits[1] }));
  assert.equal(P.planWithdraw(record, links, st, { close: true }).amount, 10n);
  const last = P.planWithdraw(record, links, { ...st, nonce: 1, commitment: links.commits[1] }, { amount: 1n });
  assert.equal(last.close, true);
  assert.throws(() => P.planWithdraw(record, links, st, { amount: 11n }), RangeError);
  assert.throws(() => P.planWithdraw(record, links, { ...st, commitment: P.ZERO32 }, { amount: 1n }), /not this record/);
  assert.throws(() => P.planWithdraw(record, links, { ...st, nonce: 2 }, { amount: 1n }), /outside/);
});

test("status and error decoding", () => {
  const hex = P.encode(1n, 5n, 2n, S11, 0n);
  assert.deepEqual(P.decodeStatus(hex), { active: true, balance: 5n, nonce: 2, commitment: S11, claimable: 0n });
  assert.deepEqual(P.decodeError(P.selector("BadSecret()")), { name: "BadSecret", message: "the arguments do not open the vault's current commitment" });
  assert.equal(P.decodeError("0x12345678"), null);
});

test("ether and address helpers", () => {
  assert.equal(P.parseEther("1.5"), 1500000000000000000n);
  assert.equal(P.formatEther(1500000000000000000n), "1.5");
  assert.equal(P.checksum("0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed"), "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed");
  assert.equal(P.isAddress("0x" + "0".repeat(40)), false);
  assert.throws(() => P.parseEther("1.2.3"));
});
