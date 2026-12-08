// Cross-checks the web record code (app/chain.js) against the Rust CLI, and the commitment hash against
// Solidity's abi.encode via `cast` (Foundry). Offline: no chain needed.
// Usage: node scripts/interop.mjs        (needs cli/target/release/pairlock[.exe] and cast on PATH)
import { execFileSync } from "node:child_process";
import { writeFileSync, readFileSync, mkdtempSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL, fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const VAULT = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
globalThis.window = { SITE: { vault: VAULT, network: { chainId: 31337, rpc: "", name: "t", deployBlock: 0 } } };
const V = await import(pathToFileURL(join(root, "app/chain.js")).href);
const SDK = await import(pathToFileURL(join(root, "sdk/src/index.js")).href);
let CLI = join(root, "cli/target/release/pairlock");
if (!existsSync(CLI)) CLI += ".exe";
const dir = mkdtempSync(join(tmpdir(), "interop-"));
const PW = "interop-pass-1";
const env = { ...process.env, PAIRLOCK_DIR: join(dir, ".pl"), PAIRLOCK_PASSWORD: PW };
delete env.RPC_URL;
const DEP = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8", RCP = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const cli = (args, e = env) => execFileSync(CLI, args, { env: e, stdio: "pipe" }).toString();
const fails = (args, e) => { try { cli(args, e); return false; } catch { return true; } };
let n = 0;
const ok = (c, m) => { if (!c) { console.log("FAIL", m); process.exit(1); } n++; console.log("ok  ", m); };

// 0. the commitment hash equals Solidity's keccak256(abi.encode(...))
try {
  const salt = "0x" + "11".repeat(32), next = "0x" + "22".repeat(32);
  const tag = execFileSync("cast", ["keccak", "pairlock-vault.commit.v2"]).toString().trim();
  const enc = execFileSync("cast", ["abi-encode", "f(bytes32,uint256,address,address,address,uint64,bytes32,bytes32)",
    tag, "31337", VAULT, DEP, RCP, "7", salt, next]).toString().trim();
  const want = execFileSync("cast", ["keccak", enc]).toString().trim();
  ok(V.commitmentOf(salt, V.lc(DEP), V.lc(RCP), 7, next) === want, "web commitmentOf == Solidity abi.encode + keccak (cast)");
} catch (e) {
  if (e.code === "ENOENT") console.log("skip  cast not on PATH: Solidity hash check skipped");
  else throw e;
}

// 1. CLI -> web
const out = cli(["commit", "--vault", VAULT, "--chain-id", "31337", "--depositor", DEP, "--recipient", RCP, "--length", "5"]);
const cliPath = out.match(/record:\s+(\S+)/)[1];
const cliRec = V.parseRecord(readFileSync(cliPath, "utf8"));
const links = await V.openRecord(cliRec, PW);
ok(links.commits.length === 6 && links.commits[5] === V.ZERO32 && links.commits[0] === V.lc(cliRec.commitment), "web opens a CLI record and derives the same chain");
ok(await V.openRecord(cliRec, "nope").then(() => false, () => true), "web rejects a wrong password on a CLI record");

for (const [nonce, args, close] of [[0, ["--amount", "0.4ether"], false], [2, ["--close"], true], [4, ["--amount", "1"], true]]) {
  const enc = cli(["encode-withdraw", "--record", cliPath, "--nonce", String(nonce), ...args]);
  const data = enc.match(/data: (0x[0-9a-f]+)/)[1];
  const amount = close ? 0n : 400000000000000000n;
  const want = V.calldata(V.WITHDRAW_SIG, links.salts[nonce], V.lc(RCP), amount, links.commits[nonce + 1], close ? 1n : 0n);
  ok(data === want, `withdraw calldata identical at link ${nonce + 1}${nonce === 4 ? " (last link forces close)" : close ? " (close)" : ""}`);
}
ok(fails(["encode-withdraw", "--record", cliPath, "--nonce", "5", "--amount", "1"]), "CLI refuses a used-up record");
const top = cli(["top-up", "--record", cliPath, "--nonce", "3"]).match(/data: (0x[0-9a-f]+)/)[1];
ok(top === V.calldata("deposit(bytes32)", links.commits[3]), "top-up calldata identical (CLI vs web)");

// 2. web -> CLI
const { record: webRec, links: wl } = await V.makeRecord({ dep: DEP, rcp: RCP, nonce: 3, pw: PW, length: 4 });
const webPath = join(dir, "web.json");
writeFileSync(webPath, JSON.stringify(webRec, null, 2));
const enc2 = cli(["encode-withdraw", "--record", webPath, "--nonce", "4", "--amount", "1"]);
ok(enc2.includes(wl.salts[1].slice(2)) && enc2.includes(wl.commits[2].slice(2)), "CLI opens a web record (link 2 salt and next commitment in its calldata)");
ok(fails(["encode-withdraw", "--record", webPath, "--nonce", "3", "--close"], { ...env, PAIRLOCK_PASSWORD: "bad" }), "CLI rejects a wrong password on a web record");
const v1 = join(dir, "v1.json");
writeFileSync(v1, JSON.stringify({ ...webRec, version: 1 }));
ok(fails(["status", "--record", v1, "--rpc", "http://127.0.0.1:1"]) && (() => { try { V.parseRecord(readFileSync(v1, "utf8")); return false; } catch (e) { return /version 1/.test(e.message); } })(),
  "both refuse old version 1 records with a clear message");

// 3. npm SDK <-> CLI <-> web
const sdkLinks = await SDK.openRecord(readFileSync(cliPath, "utf8"), PW);
ok(JSON.stringify(sdkLinks) === JSON.stringify(links), "SDK opens a CLI record and derives the same chain as the web");
const { record: sdkRec, links: sl } = await SDK.createRecord({ chainId: 31337, vault: VAULT, depositor: DEP, recipient: RCP, startNonce: 0, length: 3, password: PW });
const sdkPath = join(dir, "sdk.json");
writeFileSync(sdkPath, JSON.stringify(sdkRec, null, 2));
const enc3 = cli(["encode-withdraw", "--record", sdkPath, "--nonce", "0", "--amount", "1"]);
const plan = SDK.planWithdraw(sdkRec, sl, { active: true, balance: 10n, nonce: 0, commitment: sl.commits[0], claimable: 0n }, { amount: 1n });
ok(enc3.match(/data: (0x[0-9a-f]+)/)[1] === plan.data, "CLI and SDK produce identical withdraw calldata for an SDK record");
const webOpened = await V.openRecord(V.parseRecord(JSON.stringify(sdkRec)), PW);
ok(JSON.stringify(webOpened) === JSON.stringify(sl), "web opens an SDK record");

rmSync(dir, { recursive: true, force: true });
console.log(`INTEROP OK (${n} checks)`);
