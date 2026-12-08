// Drives the real dashboard (app/) in headless Chrome against a fresh local anvil with the vault deployed.
// A stub EIP-1193 provider forwards wallet calls to anvil's unlocked test account 1.
// Needs: anvil, forge, cast on PATH; Chrome (CHROME env, or the default install path); the CLI built;
// Node 22+ (global WebSocket). Port 8545 must be free: the test serves config.js pointed at 127.0.0.1:8545.
// Usage: node scripts/web-e2e.mjs
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { writeFileSync, mkdtempSync, existsSync, rmSync } from "node:fs";
import { join, dirname, extname, normalize, sep } from "node:path";
import { tmpdir, platform } from "node:os";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RPC = "http://127.0.0.1:8545";
const CDP_PORT = Number(process.env.CDP_PORT || 9335);
// anvil's public test accounts: never use these keys anywhere else
const DEPLOYER_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const DEP = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const DEP_KEY = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
const RCP = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const VAULT = "0x5FbDB2315678afecb367f032d93F642f64180aa3"; // first contract of anvil account 0 = config.js vault
let CLI = join(root, "cli/target/release/pairlock");
if (!existsSync(CLI)) CLI += ".exe";
const CHROME = process.env.CHROME || {
  win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
}[platform()] || "google-chrome";
const work = mkdtempSync(join(tmpdir(), "web-e2e-"));
const PW = "web-e2e-pass-1";
const ENV = { ...process.env, PAIRLOCK_PASSWORD: PW, PAIRLOCK_DIR: join(work, ".pl") };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (c, m) => { if (!c) { console.log("FAIL", m); finish(1); } n++; console.log("ok  ", m); };
const rpc = async (method, params = []) => (await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json()).result;
const procs = [];
let server, ws;
function finish(code) {
  try { ws?.close(); } catch {}
  for (const p of procs) try { p.kill(); } catch {}
  server?.close();
  try { rmSync(work, { recursive: true, force: true }); } catch {}
  process.exit(code);
}
process.on("uncaughtException", (e) => { console.log("FAIL", e.stack || e); finish(1); });
process.on("unhandledRejection", (e) => { console.log("FAIL", e?.stack || e); finish(1); });

// ---- chain + vault
if (await rpc("eth_chainId").catch(() => null)) { console.log("FAIL port 8545 is in use: stop the other node first"); process.exit(1); }
procs.push(spawn("anvil", ["--port", "8545", "--silent"], { stdio: "ignore" }));
for (let i = 0; i < 50 && !(await rpc("eth_chainId").catch(() => null)); i++) await sleep(200);
const dep = execFileSync("forge", ["script", "script/Deploy.s.sol", "--rpc-url", RPC, "--broadcast", "--private-key", DEPLOYER_KEY], { cwd: join(root, "contracts"), stdio: "pipe" }).toString();
ok(dep.includes(VAULT), "vault deployed at the address the test serves in config.js");

// ---- static server for the site (same files GitHub Pages would serve)
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png" };
server = createServer(async (req, res) => {
  let p = normalize(join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (!p.startsWith(root + sep) && p !== root) { res.writeHead(403).end(); return; }
  if (p.endsWith(sep) || !extname(p)) p = join(p, "index.html");
  try {
    let b = await readFile(p);
    // The published config targets a public network; the test runs the app against this local anvil.
    if (p === join(root, "config.js")) b = Buffer.from(b.toString() + `\nObject.assign(window.SITE, { vault: "${VAULT}", network: { name: "Local anvil", chainId: 31337, rpc: "${RPC}", explorer: "", deployBlock: 0 } });\n`);
    res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }).end(b);
  }
  catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(Number(process.env.WEB_PORT || 0), "127.0.0.1", r));
const APP = `http://127.0.0.1:${server.address().port}/app/`;

// ---- browser
// CI Linux runners restrict the user namespaces Chrome's sandbox needs; the test only loads local pages.
const chromeArgs = ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-dev-shm-usage", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${join(work, "profile")}`];
if (process.env.CI && process.platform === "linux") chromeArgs.push("--no-sandbox");
let chromeErr = "";
const chrome = spawn(CHROME, [...chromeArgs, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
chrome.stderr.on("data", (d) => { chromeErr = (chromeErr + d).slice(-2000); });
chrome.on("error", (e) => { chromeErr += String(e); });
procs.push(chrome);
let targets;
for (let i = 0; i < 180; i++) { try { targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json`)).json(); break; } catch { await sleep(250); } }
if (!targets) { console.log("FAIL Chrome did not start (set CHROME)" + (chromeErr ? ": " + chromeErr : "")); finish(1); }
ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = {}; const pageErrors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; }
  if (d.method === "Runtime.exceptionThrown") pageErrors.push(JSON.stringify(d.params.exceptionDetails).slice(0, 500));
  if (d.method === "Log.entryAdded" && d.params.entry.level === "error" && /Content.Security.Policy|Refused/i.test(d.params.entry.text)) pageErrors.push("CSP: " + d.params.entry.text);
};
const send = (method, params = {}) => new Promise((r) => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error("eval: " + JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  return r.result?.result?.value;
};
const text = (sel) => ev(`document.querySelector('${sel}')?.textContent || ''`);
const waitFor = async (expr, what, ms = 60000) => {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await ev(expr)) return; await sleep(300); }
  const dbg = await ev(`JSON.stringify(['#d-err','#d-prog','#w-err','#w-prog','#t-err','#t-prog'].map(s => document.querySelector(s)?.textContent))`);
  ok(false, "timeout waiting for " + what + " " + dbg);
};

await send("Runtime.enable");
await send("Log.enable");
await send("Page.enable");
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
  window.__dl = [];
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) { const name = this.download; window.__dl.push(fetch(this.href).then(r => r.text()).then(t => ({ name, t }))); return; }
    return origClick.call(this);
  };
  window.__sent = [];
  window.ethereum = {
    async request({ method, params }) {
      if (method === "eth_requestAccounts" || method === "eth_accounts") return ["${DEP}"];
      if (method === "wallet_switchEthereumChain") return null;
      if (method === "eth_sendTransaction") window.__sent.push(params[0]);
      const r = await (await fetch("${RPC}", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json();
      if (r.error) { const e = new Error(r.error.message); e.code = r.error.code; e.data = r.error.data; throw e; }
      return r.result;
    },
    on() {},
  };` });
await send("Page.navigate", { url: APP });
await waitFor(`document.querySelector('#net-badge')?.classList.contains('ok')`, "chain connection");
ok(true, "dashboard reads the chain");
await waitFor(`document.querySelector('#connect').textContent.startsWith('0x7099')`, "auto-connect via eth_accounts");
ok(true, "wallet connected");

const setFile = (input, t, name) => ev(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(t)}], ${JSON.stringify(name)})); const i = document.querySelector('${input}'); i.files = dt.files; i.dispatchEvent(new Event('change')); return true })()`);
const val = (sel, v) => ev(`document.querySelector('${sel}').value = ${JSON.stringify(v)}`);
const click = (sel) => ev(`document.querySelector('${sel}').click()`);
const dl = (i) => ev(`window.__dl[${i}]`);
const balanceOf = async (a) => BigInt(await rpc("eth_getBalance", [a, "latest"]));
const sentCount = () => ev(`window.__sent.length`);

// ---- deposit
await click('[data-open="deposit"]');
await val("#d-amt", "1"); await val("#d-rcp", RCP); await val("#d-len", "3"); await val("#d-pw", PW); await val("#d-pw2", PW);
await click("#d-go");
await waitFor(`!document.querySelector('#m-deposit').open`, "deposit to finish", 90000);
const rec = await dl(0);
ok(rec && rec.name === "70997970-n0.json", "record downloaded before deposit: " + rec?.name);
const r0 = JSON.parse(rec.t);
ok(r0.version === 2 && r0.encrypted_seed && !r0.seed && r0.length === 3, "web record: version 2, encrypted seed, 3 links");
await waitFor(`document.querySelector('#acc-bal').textContent === '1'`, "balance 1 ETH shown");
ok(true, "dashboard shows the 1 ETH balance");
const recPath = join(work, rec.name); writeFileSync(recPath, rec.t);
ok(/ready_to_withdraw: yes/.test(execFileSync(CLI, ["status", "--record", recPath, "--rpc", RPC], { env: ENV }).toString()), "CLI status on the web-made record: ready");

// ---- refusals before any transaction
let sent = await sentCount();
await click('[data-open="deposit"]');
await val("#d-amt", "1"); await val("#d-pw", PW); await val("#d-pw2", PW);
await click("#d-go");
await waitFor(`document.querySelector('#d-err').textContent.length > 0`, "second deposit refused");
ok((await text("#d-err")).includes("already has an active account"), "second deposit refused");
await ev(`document.querySelector('#m-deposit').close()`);

await click('[data-open="withdraw"]');
await setFile("#w-file", rec.t, rec.name);
await val("#w-pw", "wrong-password"); await val("#w-amt", "0.4");
await click("#w-go");
await waitFor(`document.querySelector('#w-err').textContent.length > 0`, "wrong password error", 90000);
ok((await text("#w-err")).includes("Wrong password"), "wrong password refused");
await val("#w-pw", PW); await val("#w-amt", "5");
await click("#w-go");
await waitFor(`document.querySelector('#w-err').textContent.includes('balance')`, "over-balance refused", 90000);
ok(true, "amount above the balance refused");
ok((await sentCount()) === sent, "no transaction was sent for any refusal");

// ---- withdraw 0.4 (one transaction)
const before = await balanceOf(RCP);
await val("#w-amt", "0.4");
await click("#w-go");
await waitFor(`!document.querySelector('#m-withdraw').open`, "withdraw to finish", 90000);
ok((await balanceOf(RCP)) - before === 400000000000000000n, "recipient received exactly 0.4 ETH in one transaction");
ok((await sentCount()) === sent + 1, "exactly one transaction for the withdrawal");
const tx = await ev(`window.__sent.at(-1)`);
ok(BigInt(tx.gas) >= 300000n, "withdrawal signed with a gas limit at or above the safe minimum");
await waitFor(`document.querySelector('#acc-bal').textContent === '0.6'`, "balance 0.6 shown");

// ---- check record (no password: link 2 cannot be verified; with password: verified)
await click('[data-open="check"]');
await setFile("#c-file", rec.t, rec.name);
await click("#c-go");
await waitFor(`document.querySelector('#c-out').textContent.includes('ready_to_withdraw')`, "check without password");
ok((await text("#c-out")).includes("current link: 2 of 3") && (await text("#c-out")).includes("enter the password"), "check without password: link 2, asks for the password to verify");
await val("#c-pw", PW); await click("#c-go");
await waitFor(`document.querySelector('#c-out').textContent.includes('ready_to_withdraw: yes')`, "check with password", 90000);
ok(true, "check with password: commitment verified, ready");
await ev(`document.querySelector('#m-check').close()`);

// ---- top up 0.5 in the web
await click('[data-open="topup"]');
await setFile("#t-file", rec.t, rec.name);
await val("#t-pw", PW); await val("#t-amt", "0.5");
await click("#t-go");
await waitFor(`!document.querySelector('#m-topup').open`, "top-up to finish", 90000);
await waitFor(`document.querySelector('#acc-bal').textContent === '1.1'`, "balance 1.1 shown");
ok(true, "top-up through the record: balance 1.1 ETH");

// ---- CLI withdraws from the web record (link 2), web follows
execFileSync("cast", ["send", VAULT, execFileSync(CLI, ["encode-withdraw", "--record", recPath, "--amount", "0.1ether", "--rpc", RPC], { env: ENV }).toString().match(/data: (0x[0-9a-f]+)/)[1],
  "--private-key", DEP_KEY, "--rpc-url", RPC]);
await waitFor(`document.querySelector('#acc-bal').textContent === '1'`, "web sees CLI withdrawal");
ok(true, "CLI withdrew 0.1 ETH with the web record; dashboard updated");

// ---- last link: web closes automatically
const b2 = await balanceOf(RCP);
await click('[data-open="withdraw"]');
await setFile("#w-file", rec.t, rec.name);
await val("#w-pw", PW); await val("#w-amt", "0.2");
await click("#w-go");
await waitFor(`!document.querySelector('#m-withdraw').open`, "last-link withdraw", 90000);
ok((await balanceOf(RCP)) - b2 === 1000000000000000000n, "last link closed the account and paid the whole 1 ETH");
ok((await balanceOf(VAULT)) === 0n, "vault is empty");
await click('[data-open="withdraw"]');
await setFile("#w-file", rec.t, rec.name);
await val("#w-pw", PW); await val("#w-amt", "0.1");
await click("#w-go");
await waitFor(`document.querySelector('#w-err').textContent.length > 0`, "closed account refused");
ok((await text("#w-err")).includes("closed"), "used record on a closed account refused");
await ev(`document.querySelector('#m-withdraw').close()`);

// ---- reopen, close early from the web
await click('[data-open="deposit"]');
await val("#d-amt", "0.3"); await val("#d-rcp", RCP); await val("#d-len", "64"); await val("#d-pw", PW); await val("#d-pw2", PW);
await click("#d-go");
await waitFor(`!document.querySelector('#m-deposit').open`, "reopen deposit", 90000);
const rec2 = await dl(1);
ok(rec2.name === "70997970-n3.json", "reopened account continues at nonce 3: " + rec2.name);
const b3 = await balanceOf(RCP);
await click('[data-open="withdraw"]');
await setFile("#w-file", rec2.t, rec2.name);
await val("#w-pw", PW);
await ev(`document.querySelector('input[name=w-mode][value=close]').click()`);
await click("#w-go");
await waitFor(`!document.querySelector('#m-withdraw').open`, "early close", 90000);
ok((await balanceOf(RCP)) - b3 === 300000000000000000n, "early close at link 1 paid the whole 0.3 ETH");

// ---- external signer (hardware wallet / cast): the app shows the tx, the user sends it, the app detects it
await click("#connect"); // disconnect the browser wallet
await waitFor(`document.querySelector('#connect').textContent === 'Connect wallet'`, "disconnect");
await click("#connect");
await waitFor(`document.querySelector('#m-connect').open`, "connect dialog");
await val("#cn-addr", DEP); await click("#cn-ext");
await waitFor(`document.querySelector('#connect').textContent.includes('external')`, "external signer connected");
ok(true, "connected as an external signer");
sent = await sentCount();
await click('[data-open="deposit"]');
await val("#d-amt", "0.2"); await val("#d-rcp", RCP); await val("#d-len", "8"); await val("#d-pw", PW); await val("#d-pw2", PW);
await click("#d-go");
await waitFor(`document.querySelector('#m-sign').open`, "sign dialog", 90000);
ok((await dl(2))?.name === "70997970-n4.json", "external deposit: record saved before the transaction is shown");
const extData = await ev(`document.querySelector('#s-data').value`);
ok((await ev(`document.querySelector('#s-cast').value`)).includes("--value 200000000000000000"), "sign dialog shows a ready cast command with the value");
execFileSync("cast", ["send", VAULT, extData, "--value", "200000000000000000", "--private-key", DEP_KEY, "--rpc-url", RPC], { stdio: "pipe" });
await waitFor(`!document.querySelector('#m-sign').open && !document.querySelector('#m-deposit').open`, "external tx detected", 60000);
ok((await sentCount()) === sent, "nothing went through the browser wallet in external mode");
await waitFor(`document.querySelector('#acc-bal').textContent === '0.2'`, "external deposit balance");
ok(true, "the app detected the externally sent deposit on chain");
await click("#connect"); // forget the external address again

// ---- events list and page health
await ev(`document.querySelector('[data-l=events]').click()`);
// Deposited, Withdrawn, ToppedUp, Withdrawn, Withdrawn+Closed, Deposited, Withdrawn+Closed, Deposited
await waitFor(`document.querySelectorAll('#rows .r:not(.head)').length >= 10`, "all 10 events listed", 15000);
ok(true, "events tab lists every on-chain event (10)");
ok(pageErrors.length === 0, "no page exceptions or CSP violations" + (pageErrors.length ? ": " + pageErrors.join(" | ") : ""));
console.log(`WEB E2E OK (${n} checks)`);
finish(0);
