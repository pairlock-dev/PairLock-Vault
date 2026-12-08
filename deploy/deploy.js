// Deploys Vault (no constructor arguments) from the visitor's own wallet and verifies the runtime code.
import { INIT_CODE, RUNTIME_CODE, SOURCE_COMMIT } from "./bytecode.js";

const NET = {
  name: "Robinhood Chain Testnet",
  chainId: 46630,
  // Relay on this site: the robinhood.com RPC domain is blocked by some ISPs (and wallets need a reachable RPC too).
  rpc: "https://pairlockvault.com/rpc/testnet",
  explorer: "https://explorer.testnet.chain.robinhood.com",
  faucet: "https://faucet.testnet.chain.robinhood.com",
};
const $ = (s) => document.querySelector(s);
const hexId = "0x" + NET.chainId.toString(16);
let account = null;

$("#net-name").textContent = NET.name;
$("#faucet").href = NET.faucet;
$("#commit").textContent = SOURCE_COMMIT;

const say = (id, html, cls = "") => { const e = $(id); e.className = "st " + cls; e.innerHTML = html; };
const rpc = async (method, params) => {
  const r = await fetch(NET.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
};
const eth = () => {
  if (!window.ethereum) throw new Error("No browser wallet found. Install MetaMask, Rabby or another EIP-1193 wallet.");
  return window.ethereum;
};

async function ensureChain() {
  if ((await eth().request({ method: "eth_chainId" })) === hexId) return;
  try {
    await eth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
  } catch (e) {
    if (e.code !== 4902) throw e;
    await eth().request({ method: "wallet_addEthereumChain", params: [{
      chainId: hexId, chainName: NET.name, rpcUrls: [NET.rpc],
      nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, blockExplorerUrls: [NET.explorer],
    }] });
  }
}

$("#connect").addEventListener("click", async () => {
  try {
    [account] = await eth().request({ method: "eth_requestAccounts" });
    await ensureChain();
    const bal = BigInt(await rpc("eth_getBalance", [account, "latest"]));
    const ethBal = (Number(bal) / 1e18).toFixed(5);
    say("#st-connect", `Connected <code>${account}</code> on ${NET.name}. Balance: ${ethBal} ETH.`, bal > 0n ? "ok" : "bad");
    if (bal === 0n) say("#st-deploy", `This account has no testnet ETH. Get some from the <a href="${NET.faucet}" target="_blank" rel="noopener">faucet</a>, then connect again.`, "bad");
    $("#deploy").disabled = bal === 0n;
  } catch (e) { say("#st-connect", e.message, "bad"); }
});

$("#deploy").addEventListener("click", async () => {
  $("#deploy").disabled = true;
  try {
    await ensureChain();
    const gas = BigInt(await rpc("eth_estimateGas", [{ from: account, data: INIT_CODE }]));
    const limit = gas + gas / 4n;
    say("#st-deploy", "Confirm the contract creation in your wallet…");
    const hash = await eth().request({ method: "eth_sendTransaction", params: [{ from: account, data: INIT_CODE, gas: "0x" + limit.toString(16) }] });
    say("#st-deploy", `Sent <a href="${NET.explorer}/tx/${hash}" target="_blank" rel="noopener" class="mono">${hash}</a>. Waiting for the receipt…`);
    let r;
    while (!(r = await rpc("eth_getTransactionReceipt", [hash]))) await new Promise((s) => setTimeout(s, 1500));
    if (r.status !== "0x1" || !r.contractAddress) throw new Error("The deployment reverted: " + hash);
    const block = Number(r.blockNumber);
    say("#st-deploy", `Deployed at <a href="${NET.explorer}/address/${r.contractAddress}" target="_blank" rel="noopener" class="mono">${r.contractAddress}</a> in block <b>${block}</b>.<br>Send this address and block number to the site maintainer.`, "ok");
    const code = (await rpc("eth_getCode", [r.contractAddress, "latest"])).toLowerCase();
    const same = code === RUNTIME_CODE.toLowerCase();
    say("#st-verify", same
      ? `Verified: the on-chain code matches the build of commit <code>${SOURCE_COMMIT}</code> byte for byte.`
      : "The on-chain code does NOT match the expected build. Do not use this contract.", same ? "ok" : "bad");
  } catch (e) {
    say("#st-deploy", e.message || String(e), "bad");
    $("#deploy").disabled = false;
  }
});
