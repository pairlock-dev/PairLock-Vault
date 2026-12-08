// Deploys Vault through the standard CREATE2 deployer from the visitor's own wallet, on any network in
// config.js, and verifies the runtime code. Same salt + same init code = same address on every chain.
import { INIT_CODE, RUNTIME_CODE, SOURCE_COMMIT, DEPLOYER, SALT, CREATE2_ADDRESS } from "./bytecode.js";

const $ = (s) => document.querySelector(s);
const NETS = window.SITE.networks;
let net = null, account = null;

$("#addr").textContent = CREATE2_ADDRESS;
$("#commit").textContent = SOURCE_COMMIT;
$("#net").innerHTML = NETS.map((n, i) => `<option value="${i}">${n.name}${n.testnet ? " (testnet)" : " (mainnet)"}${n.vault ? " · live" : ""}</option>`).join("");

const say = (id, html, cls = "") => { const e = $(id); e.className = "st " + cls; e.innerHTML = html; };
const rpc = async (method, params) => {
  const r = await fetch(net.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
};
const eth = () => {
  if (!window.ethereum) throw new Error("No browser wallet found. Install MetaMask, Rabby, OKX or another EIP-1193 wallet.");
  return window.ethereum;
};
const hexId = () => "0x" + net.chainId.toString(16);
const link = (path, text) => (net.explorer ? `<a href="${net.explorer}/${path}" target="_blank" rel="noopener" class="mono">${text}</a>` : `<code>${text}</code>`);
const snippet = (block) => `{ key: "${net.key}", vault: "${CREATE2_ADDRESS}", deployBlock: ${block} }`;

async function ensureChain() {
  if ((await eth().request({ method: "eth_chainId" })) === hexId()) return;
  try {
    await eth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId() }] });
  } catch (e) {
    if (e.code !== 4902 && e?.data?.originalError?.code !== 4902) throw e;
    const sym = net.symbol || "ETH";
    await eth().request({ method: "wallet_addEthereumChain", params: [{
      chainId: hexId(), chainName: net.name, rpcUrls: [net.rpc],
      nativeCurrency: { name: sym, symbol: sym, decimals: 18 }, blockExplorerUrls: net.explorer ? [net.explorer] : undefined,
    }] });
  }
}

const mainnetBlocked = () => !net.testnet && !$("#main-ok").checked;

let live = false;
async function selectNet() {
  net = NETS[+$("#net").value];
  live = false;
  account = null;
  $("#deploy").disabled = true;
  say("#st-connect", ""); say("#st-deploy", ""); say("#st-verify", `The deployed code is compared byte for byte with the build of commit <code>${SOURCE_COMMIT}</code>.`);
  $("#main-warn").hidden = !!net.testnet;
  $("#main-ok").checked = false;
  say("#st-net", "Checking the network…");
  try {
    if (Number(await rpc("eth_chainId", [])) !== net.chainId) throw new Error("The RPC answers for another chain.");
    if ((await rpc("eth_getCode", [DEPLOYER, "latest"])).length <= 2) throw new Error("The standard CREATE2 deployer is not on this chain.");
    const code = (await rpc("eth_getCode", [CREATE2_ADDRESS, "latest"])).toLowerCase();
    if (code.length > 2) {
      const same = code === RUNTIME_CODE.toLowerCase();
      live = true;
      say("#st-net", same ? `Already live on ${net.name}: ${link("address/" + CREATE2_ADDRESS, CREATE2_ADDRESS)} (code verified). Nothing to deploy here.` : "Something else is deployed at this address. Do not use it.", same ? "ok" : "bad");
      return;
    }
    const first = net.vault && net.vault.toLowerCase() !== CREATE2_ADDRESS.toLowerCase();
    say("#st-net", (first
      ? `Already live on ${net.name} at ${link("address/" + net.vault, net.vault)} (the first deployment). Deploying here adds the same-address vault as well; it is not needed.`
      : `Not deployed on ${net.name} yet.`) + (net.faucet ? ` Testnet coins: <a href="${net.faucet}" target="_blank" rel="noopener">faucet</a>.` : ""), first ? "ok" : "");
  } catch (e) { say("#st-net", `${net.name}: ${e.message}`, "bad"); }
}

$("#net").addEventListener("change", selectNet);
$("#main-ok").addEventListener("change", () => { $("#deploy").disabled = live || !account || mainnetBlocked(); });

$("#connect").addEventListener("click", async () => {
  try {
    [account] = await eth().request({ method: "eth_requestAccounts" });
    await ensureChain();
    const bal = BigInt(await rpc("eth_getBalance", [account, "latest"]));
    say("#st-connect", `Connected <code>${account}</code> on ${net.name}. Balance: ${(Number(bal) / 1e18).toFixed(5)} ${net.symbol || "ETH"}.`, bal > 0n ? "ok" : "bad");
    $("#deploy").disabled = live || bal === 0n || mainnetBlocked();
    if (bal === 0n) say("#st-deploy", `This account has no ${net.symbol || "ETH"} on ${net.name} for gas.`, "bad");
  } catch (e) { say("#st-connect", e.message, "bad"); }
});

$("#deploy").addEventListener("click", async () => {
  if (mainnetBlocked()) return;
  $("#deploy").disabled = true;
  try {
    await ensureChain();
    const data = SALT + INIT_CODE.replace(/^0x/, "");
    const gas = BigInt(await rpc("eth_estimateGas", [{ from: account, to: DEPLOYER, data }]));
    const limit = gas + gas / 4n;
    const price = BigInt(await rpc("eth_gasPrice", []));
    const need = (limit * price * 3n) / 2n, bal = BigInt(await rpc("eth_getBalance", [account, "latest"]));
    const sym = net.symbol || "ETH", f = (w) => (Number(w) / 1e18).toFixed(6);
    if (bal < need) throw new Error(`Not enough ${sym} for gas on ${net.name}. The connected account ${account} has ${f(bal)} ${sym}; the deployment needs about ${f(need)} ${sym}. Send ${sym} on ${net.name} to that address, or switch your wallet to the account that holds it, then press Connect again.`);
    say("#st-deploy", "Confirm the transaction in your wallet…");
    const hash = await eth().request({ method: "eth_sendTransaction", params: [{ from: account, to: DEPLOYER, data, gas: "0x" + limit.toString(16) }] });
    say("#st-deploy", `Sent ${link("tx/" + hash, hash)}. Waiting for the receipt…`);
    let r;
    while (!(r = await rpc("eth_getTransactionReceipt", [hash]))) await new Promise((s) => setTimeout(s, 1500));
    if (r.status !== "0x1") throw new Error("The deployment reverted: " + hash);
    const block = Number(r.blockNumber);
    const code = (await rpc("eth_getCode", [CREATE2_ADDRESS, "latest"])).toLowerCase();
    const same = code === RUNTIME_CODE.toLowerCase();
    say("#st-deploy", `Deployed on ${net.name} at ${link("address/" + CREATE2_ADDRESS, CREATE2_ADDRESS)} in block <b>${block}</b>. Send this line to the site maintainer:<pre>${snippet(block)}</pre>`, "ok");
    say("#st-verify", same
      ? `Verified: the on-chain code matches the build of commit <code>${SOURCE_COMMIT}</code> byte for byte.`
      : "The on-chain code does NOT match the expected build. Do not use this contract.", same ? "ok" : "bad");
  } catch (e) {
    const m = e.message || String(e);
    say("#st-deploy", e.code === 4001 || /denied|rejected/i.test(m) ? "The wallet did not sign. If it showed an error such as insufficient funds, check that the connected account holds gas on this network, then try again." : m, "bad");
    $("#deploy").disabled = false;
  }
});

// Start on the first network that is not live yet.
$("#net").value = String(Math.max(0, NETS.findIndex((n) => !n.vault)));
selectNet();
