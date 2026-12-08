import * as V from "./chain.js";
const { short, lc, fmtEth, isAddr } = V;
const C = window.SITE;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- config fill ---------- */
$$("[data-brand]").forEach((e) => (e.textContent = C.brand));
$$("[data-cfg-text]").forEach((e) => (e.textContent = C[e.dataset.cfgText]));
$$("[data-cfg-href]").forEach((e) => (e.href = C[e.dataset.cfgHref]));
$("#vault-short").textContent = short(C.vault);

// Network picker: every network the vault is live on. Switching reloads the app on that network.
{
  const sel = $("#chain-sel"), live = C.live || [C.network];
  sel.innerHTML = live.map((n) => `<option value="${n.key || ""}"${n === C.network ? " selected" : ""}>${n.name}${n.testnet ? " (testnet)" : ""}</option>`).join("");
  sel.disabled = live.length < 2;
  sel.addEventListener("change", () => {
    try { localStorage.setItem("pairlock.chain", sel.value); } catch {}
    const u = new URL(location.href); u.searchParams.delete("chain"); location.href = u.toString();
  });
}
$("#net-name").textContent = V.NET.name;
if (!C.x) $("#x-link")?.remove();
$$(".meta [data-cfg-text='chainName']").forEach((e) => (e.textContent = V.NET.name));

/* ---------- toast / theme ---------- */
const toastEl = $("#toast"); let tt;
const toast = (m, ms = 2600) => { toastEl.textContent = m; toastEl.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove("show"), ms); };
const themeBtn = $(".theme-toggle");
const setIcon = () => themeBtn.querySelector("use").setAttribute("href", document.documentElement.dataset.theme === "light" ? "#i-sun" : "#i-moon");
setIcon();
themeBtn.addEventListener("click", () => {
  const t = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = t; try { localStorage.setItem("theme", t); } catch {} setIcon();
});

/* ---------- chain state ---------- */
const S = { ok: false, error: "", block: 0, scanned: V.NET.deployBlock - 1, events: [], status: new Map(), tvl: 0n, claim: 0n };
let me = null, sel = null;

async function refreshStatus(addrs) {
  await Promise.all([...new Set(addrs.filter(Boolean))].map(async (a) => S.status.set(a, await V.status(a))));
}
// One read at a time. A caller that awaits poll() while a read is running gets a fresh read after it,
// so "await poll()" after a transaction always reflects that transaction.
let running = null, queued = null;
function poll() {
  if (running) return (queued ||= running.then(() => { queued = null; return poll(); }));
  running = readChain().finally(() => { running = null; });
  return running;
}
async function readChain() {
  try {
    if (!S.ok) {
      if (!(await V.hasCode())) throw new Error(`No vault contract at ${short(C.vault)} on ${V.NET.name}`);
      S.ok = true;
    }
    const b = await V.blockNumber();
    let touched = [sel, me];
    if (b > S.scanned) {
      const ev = await V.logs(S.scanned + 1, b);
      S.events.push(...ev);
      S.scanned = b;
      touched.push(...ev.map((e) => e.addr));
      if (!S.status.size) touched.push(...S.events.map((e) => e.addr));
    }
    S.block = b;
    S.tvl = await V.totalLocked();
    await refreshStatus(touched);
    S.claim = me ? await V.claimable(me) : 0n;
    S.error = "";
  } catch (e) {
    S.ok = false; S.error = e.message || String(e);
  }
  render();
}
setInterval(poll, 3000);

/* ---------- wallet ---------- */
const connectBtn = $("#connect");
const EXT_KEY = "pairlock.external";
const setMe = (a, how = V.signerMode()) => {
  me = a ? lc(a) : null;
  V.setSignerMode(how);
  connectBtn.textContent = me ? short(me) + (how === "external" ? " · external" : "") : "Connect wallet";
  if (me && !sel) sel = me;
  poll();
};
connectBtn.addEventListener("click", () => {
  if (me) {
    if (V.signerMode() === "external") try { localStorage.removeItem(EXT_KEY); } catch {}
    setMe(null); toast("Disconnected in this page."); return;
  }
  $("#cn-injected").hidden = !V.eth();
  $("#cn-err").textContent = "";
  $("#m-connect").showModal();
});
$("#cn-injected").addEventListener("click", async () => {
  try { const a = await V.connect(); sel = a; setMe(a, "injected"); $("#m-connect").close(); toast("Wallet connected"); }
  catch (e) { $("#cn-err").textContent = V.explainRevert(e); }
});
$("#cn-ext").addEventListener("click", () => {
  const a = $("#cn-addr").value.trim();
  if (!isAddr(a)) { $("#cn-err").textContent = "Enter the 0x address you will send from."; return; }
  try { localStorage.setItem(EXT_KEY, lc(a)); } catch {}
  sel = lc(a); setMe(a, "external"); $("#m-connect").close();
  toast("External signer: transactions will be shown for you to send.", 4000);
});
let savedExt = null;
try { savedExt = localStorage.getItem(EXT_KEY); } catch {}
if (savedExt && isAddr(savedExt)) setMe(savedExt, "external");
else if (V.eth()) {
  V.eth().request({ method: "eth_accounts" }).then((a) => a[0] && setMe(a[0], "injected")).catch(() => {});
  V.eth().on?.("accountsChanged", (a) => { if (V.signerMode() === "injected") setMe(a[0] || null, "injected"); });
}

/* external signer: show the simulated transaction, detect it on chain */
const fmtValue = (v) => (v ? `${fmtEth(v)} ETH (${v} wei)` : "0");
V.setExternalSigner(({ tx, gas, startBlock }) => new Promise((resolve, reject) => {
  const dlg = $("#m-sign"), prog = $("#s-prog"), err = $("#s-err"), hashIn = $("#s-hash");
  const value = BigInt(tx.value);
  $("#s-from").textContent = V.checksum(tx.from);
  $("#s-to").value = V.checksum(tx.to);
  $("#s-value").value = fmtValue(value);
  $("#s-data").value = tx.data;
  $("#s-gas").value = gas.toString();
  $("#s-cast").value = `cast send ${V.checksum(tx.to)} ${tx.data}` + (value ? ` --value ${value}` : "") + ` --gas-limit ${gas} --from ${V.checksum(tx.from)} --rpc-url ${V.NET.rpc}`;
  err.textContent = ""; hashIn.value = ""; prog.textContent = "Waiting for the transaction on chain…";
  let done = false;
  const finish = (fn, v) => { if (done) return; done = true; dlg.removeEventListener("close", onClose); if (dlg.open) dlg.close(); fn(v); };
  const onClose = () => finish(reject, new Error("Closed. This app sent nothing; if you already sent it, it will still show up here."));
  dlg.addEventListener("close", onClose);
  hashIn.oninput = () => {
    const h = hashIn.value.trim();
    if (/^0x[0-9a-fA-F]{64}$/.test(h)) finish(resolve, h);
    else if (h) err.textContent = "A transaction hash is 0x and 64 hex characters.";
  };
  V.watchFor(tx.from, tx.data, startBlock, () => done).then((h) => h && finish(resolve, h)).catch((e) => { err.textContent = e.message; });
  dlg.showModal();
}));
$("#s-copy-data").addEventListener("click", () => copyText($("#s-data").value, "Data copied"));
$("#s-copy-cast").addEventListener("click", () => copyText($("#s-cast").value, "Command copied"));
function copyText(t, msg) {
  (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => toast(msg), () => toast("Select the text and copy it"));
}

/* desktop app: external links open in the system browser */
if (window.__TAURI__) {
  document.documentElement.classList.add("desktop");
  const home = $(".brand"); if (home) home.href = C.github;
  $$('a[href^="../#"]').forEach((a) => (a.href = C.github + "#how-it-works"));
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || !/^https?:/.test(a.href) || a.href.startsWith(location.origin)) return;
    e.preventDefault();
    window.__TAURI__.opener?.openUrl(a.href).catch(() => {});
  });
}
const needWallet = () => { if (!me) throw new Error("Connect your wallet first."); };

/* ---------- UI state ---------- */
let listTab = "accounts", filter = "all", rtab = "timeline", scope = "vault";
const pickSeg = (root, attr, val) => $$(`[data-${attr}]`, root).forEach((b) => b.classList.toggle("on", b.dataset[attr] === val));
const onSeg = (id, fn) => $(id).addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { fn(b); render(); } });
onSeg("#ltabs", (b) => (listTab = b.dataset.l));
onSeg("#filters", (b) => (filter = b.dataset.f));
onSeg("#rtabs", (b) => (rtab = b.dataset.r));
onSeg("#scope", (b) => (scope = b.dataset.scope));
onSeg("#views", (b) => { if (b.dataset.view) { pickSeg($("#views"), "view", b.dataset.view); listTab = b.dataset.view === "activity" ? "events" : "accounts"; } });
$("#only-mine").addEventListener("change", render);
$("#refresh").addEventListener("click", async () => { await poll(); toast("Read block " + S.block.toLocaleString()); });
const pickRow = (e) => { const r = e.target.closest("[data-a]"); if (r) { sel = r.dataset.a; refreshStatus([sel]).then(render); render(); } };
$("#rows").addEventListener("click", pickRow);
$("#rows").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickRow(e); } });

const lookup = $("#lookup");
const doLookup = (v) => { if (isAddr(v)) { sel = lc(v); history.replaceState(null, "", "#lookup=" + v); refreshStatus([sel]).then(render); } };
lookup.addEventListener("input", () => doLookup(lookup.value.trim()));
const hm = location.hash.match(/lookup=(0x[0-9a-fA-F]{40})/);
if (hm) { lookup.value = hm[1]; sel = lc(hm[1]); }

/* ---------- render ---------- */
const LABEL = { Deposited: "Deposit", ToppedUp: "Top-up", Withdrawn: "Withdrawal", Closed: "Closed", Credited: "Credited", Claimed: "Claimed" };
const SIGN = { Deposited: "+", ToppedUp: "+", Withdrawn: "−", Claimed: "−" };
const evAmount = (e) => (e.amount != null ? (SIGN[e.type] || "") + fmtEth(e.amount) : "");
const txLink = (e) => (V.NET.explorer ? ` href="${V.NET.explorer}/tx/${e.tx}" target="_blank" rel="noopener"` : "");

function render() {
  pickSeg($("#ltabs"), "l", listTab); pickSeg($("#filters"), "f", filter); pickSeg($("#rtabs"), "r", rtab); pickSeg($("#scope"), "scope", scope);
  $("#filters").style.display = listTab === "accounts" ? "" : "none";
  const badge = $("#net-badge");
  badge.className = "net-badge " + (S.ok ? "ok" : S.error ? "bad" : "");
  badge.title = S.error || "";
  $("#blk").textContent = S.ok ? S.block.toLocaleString() : S.error ? "offline" : "…";

  const mine = me && S.status.get(me);
  // left column
  $("#scope-title").textContent = scope === "vault" ? "Vault" : "Account";
  if (scope === "mine") {
    $("#tvl").textContent = mine ? fmtEth(mine.balance) : "—";
    $("#tvl-label").textContent = me ? "Your ETH in the vault" : "Connect a wallet to see your account";
    $("#tvl-bar").style.width = mine && S.tvl ? Number((mine.balance * 100n) / S.tvl) + "%" : "0";
  } else {
    $("#tvl").textContent = fmtEth(S.tvl);
    $("#tvl-label").textContent = "ETH locked in the vault";
    $("#tvl-bar").style.width = S.tvl ? "100%" : "0";
  }
  $("#tvl-state").textContent = S.ok ? "Live" : S.error ? "Offline" : "Reading…";
  $("#tvl-state").className = "muted " + (S.ok ? "ok" : S.error ? "bad" : "");
  $("#since").textContent = V.NET.deployBlock.toLocaleString();
  $("#recent").innerHTML = S.events.slice(-6).reverse().map((e) => `<li><span>${LABEL[e.type]} · ${short(e.addr)}</span><b>${evAmount(e)}</b></li>`).join("")
    || `<li>${S.error ? S.error : "No events yet"}</li>`;

  // value over time from the event stream
  let run = 0n; const hist = [0n];
  for (const e of S.events) {
    if (e.type === "Deposited" || e.type === "ToppedUp" || e.type === "Credited") run += e.amount;
    if ((e.type === "Withdrawn" && e.paid) || e.type === "Claimed") run -= e.amount;
    hist.push(run);
  }
  const hs = hist.slice(-80), max = hs.reduce((m, v) => (v > m ? v : m), 1n);
  const pts = hs.map((v, i) => `${(i / Math.max(1, hs.length - 1)) * 300},${86 - Number((v * 76n) / max)}`).join(" ");
  $("#spark").innerHTML = `<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".14"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <polygon points="0,90 ${pts} 300,90" fill="url(#sg)"/><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;

  // stats
  const count = (t) => S.events.filter((e) => e.type === t).length;
  const accs = [...S.status.entries()].filter(([a]) => S.events.some((e) => e.type === "Deposited" && e.addr === a));
  $("#st-w").textContent = count("Withdrawn");
  $("#st-w2").textContent = `${count("Closed")} closed`;
  $("#st-a").textContent = accs.filter(([, s]) => s.active).length;
  $("#st-d").textContent = count("Deposited");

  // list
  const onlyMine = $("#only-mine").checked;
  if (listTab === "accounts") {
    let list = accs.filter(([, s]) => filter === "all" || (filter === "active") === s.active);
    if (onlyMine) list = list.filter(([a]) => a === me);
    list.sort((x, y) => (y[1].balance > x[1].balance ? 1 : -1));
    $("#rows").innerHTML = `<div class="r head"><span>Account</span><span>Balance</span><span>Nonce</span><span>Status</span></div>` +
      (list.map(([a, s]) => `<div class="r ${a === sel ? "sel" : ""}" data-a="${a}" role="button" tabindex="0" aria-label="Show account ${a}"><code>${short(a)}${a === me ? " · you" : ""}</code><span class="mono">${fmtEth(s.balance)} ETH</span><span class="mono">${s.nonce}</span><span class="st ${s.active ? "active" : "closed"}">${s.active ? "active" : "closed"}</span></div>`).join("")
        || `<div class="empty">${S.error ? S.error : onlyMine && !me ? "Connect a wallet first." : "No accounts yet."}</div>`);
  } else {
    let ev = S.events.slice().reverse();
    if (onlyMine) ev = ev.filter((e) => e.addr === me);
    $("#rows").innerHTML = `<div class="r head"><span>Event</span><span>Account</span><span>Amount</span><span>Block</span></div>` +
      (ev.slice(0, 300).map((e) => `<div class="r" data-a="${e.addr}" role="button" tabindex="0"><span>${LABEL[e.type]}</span><code>${short(e.addr)}</code><span class="mono">${e.amount != null ? fmtEth(e.amount) : "—"}</span>${V.NET.explorer ? `<a class="mono"${txLink(e)}>${e.block.toLocaleString()}</a>` : `<span class="mono">${e.block.toLocaleString()}</span>`}</div>`).join("") || `<div class="empty">No events.</div>`);
  }

  // right panel
  const s = sel && S.status.get(sel);
  $("#acc-addr").textContent = sel ? V.checksum(sel) + (sel === me ? "  (you)" : "") : "Connect a wallet or look up an address.";
  $("#acc-bal").textContent = s ? fmtEth(s.balance) : "—";
  $("#acc-nonce").textContent = s ? s.nonce : "—";
  $("#acc-bar").style.width = s && S.tvl ? Number((s.balance * 100n) / S.tvl) + "%" : "0";
  let body;
  if (!sel) body = `<p class="muted">No account selected.</p>`;
  else if (!s) body = `<p class="muted">Reading…</p>`;
  else if (rtab === "timeline") {
    const ev = S.events.filter((e) => e.addr === sel || e.recipient === sel).reverse();
    body = ev.map((e) => `<div class="tl-item">${LABEL[e.type]}${e.amount != null ? " · " + fmtEth(e.amount) + " ETH" : ""}${e.type === "Withdrawn" ? " → " + short(e.recipient) + (e.paid ? "" : " (credited, claimable)") : ""}<small>block ${e.block.toLocaleString()}</small></div>`).join("") || `<p class="muted">No events for this account yet.</p>`;
  } else if (rtab === "details") {
    body = `<dl class="kvl"><dt>Status</dt><dd>${s.active ? "active" : s.nonce ? "closed" : "no account"}</dd><dt>Balance</dt><dd>${fmtEth(s.balance)} ETH</dd><dt>Nonce</dt><dd>${s.nonce}</dd>
      <dt>Claimable</dt><dd>${fmtEth(s.claimable)} ETH</dd>
      <dt>ready_to_withdraw</dt><dd>${s.active && s.balance > 0n ? "yes" : "no"}</dd></dl>
      ${sel === me && S.claim > 0n ? `<button class="btn light claim-btn" id="claim">Claim ${fmtEth(S.claim)} ETH</button>` : ""}`;
  } else {
    body = s.active ? `<dl class="kvl"><dt>Commitment</dt><dd>${short(s.commitment)}</dd><dt>Nonce</dt><dd>${s.nonce}</dd><dt>Chain</dt><dd>${V.NET.chainId}</dd></dl><p class="muted small" style="margin-top:14px">The secret behind this commitment exists only in the depositor's record file. It also fixes the recipient and the next commitment.</p>` : `<p class="muted">No active commitment.</p>`;
  }
  $("#rbody").innerHTML = body;
  $("#claim")?.addEventListener("click", claim);
}

async function claim() {
  try {
    needWallet();
    await V.send(me, V.calldata("claim()"), 0n, () => toast("Claim sent…"));
    toast("Claimed."); poll();
  } catch (e) { toast(V.explainRevert(e), 4000); }
}

/* ---------- modals ---------- */
const readFile = (input) => new Promise((res, rej) => {
  const f = input.files[0];
  if (!f) return rej(new Error("Choose a record file."));
  f.text().then(res, rej);
});
const busy = (btn, on, text) => { btn.disabled = on; if (text) btn.textContent = text; };
const clearMsgs = (...ids) => ids.forEach((id) => { $(id).textContent = ""; });
$$("[data-open]").forEach((b) => b.addEventListener("click", () => {
  const k = b.dataset.open;
  if (k === "deposit") { $("#d-rcp").value = me ? V.checksum(me) : ""; clearMsgs("#d-err", "#d-prog"); }
  if (k === "withdraw") { clearMsgs("#w-err", "#w-prog"); $("#w-cd").hidden = true; $("#w-pw").value = ""; }
  if (k === "topup") { clearMsgs("#t-err", "#t-prog"); $("#t-pw").value = ""; }
  if (k === "check") { $("#c-out").hidden = true; $("#c-pw").value = ""; }
  $("#m-" + k).showModal();
}));
[["#w-file", "#w-fname"], ["#t-file", "#t-fname"], ["#c-file", "#c-fname"]].forEach(([f, n]) =>
  $(f).addEventListener("change", () => ($(n).textContent = $(f).files[0]?.name || "Choose a record…")));

/** Loads a record for the connected wallet and finds the vault's current link in it. */
async function loadLink(fileSel, pw, prog) {
  needWallet();
  const r = V.parseRecord(await readFile($(fileSel)));
  const dep = lc(r.depositor);
  if (dep !== me) throw new Error(`Connect the depositor wallet ${short(dep)} to use this record.`);
  const st = await V.status(dep);
  if (!st.active) throw new Error(st.nonce ? "This account is closed. Open a new one with Deposit." : "This wallet has no account.");
  const i = V.linkIndex(r, st.nonce);
  if (i < 0) throw new Error(st.nonce < r.start_nonce ? "This record starts after the vault's current nonce." : "This record is used up or belongs to an earlier account. Use the record of the current account.");
  prog.textContent = "Decrypting the record (argon2id, a few seconds)…";
  const links = await V.openRecord(r, pw);
  if (links.commits[i] !== lc(st.commitment)) throw new Error("The vault's commitment is not this record's. The account was reopened with another record.");
  return { r, dep, st, i, links };
}

/* deposit: record first, then the transaction */
$("#d-go").addEventListener("click", async () => {
  const err = $("#d-err"), prog = $("#d-prog"), btn = $("#d-go");
  clearMsgs("#d-err", "#d-prog");
  try {
    needWallet();
    const amount = V.parseEth($("#d-amt").value);
    const rcp = $("#d-rcp").value.trim(), pw = $("#d-pw").value;
    const length = Number($("#d-len").value.trim());
    if (amount <= 0n) throw new Error("Enter an amount above 0.");
    if (!isAddr(rcp)) throw new Error("Recipient must be a 0x address (not the zero address).");
    if (!Number.isInteger(length) || length < 1 || length > 1024) throw new Error("Withdrawals must be a whole number from 1 to 1024.");
    if (pw.length < 8) throw new Error("Use a password of at least 8 characters.");
    if (pw !== $("#d-pw2").value) throw new Error("Passwords do not match.");
    busy(btn, true, "Working…");
    const st = await V.status(me);
    if (st.active) throw new Error("This wallet already has an active account. Use Top up, or close it first.");
    prog.textContent = "Generating the secret seed and encrypting the record (argon2id, a few seconds)…";
    const { record } = await V.makeRecord({ dep: me, rcp, nonce: st.nonce, pw, length });
    const name = V.recordName(me, st.nonce);
    await V.download(record, name);
    prog.textContent = "Record downloaded. Confirm the deposit in your wallet…";
    await V.send(me, V.calldata("depositAndCommit(bytes32)", record.commitment), amount, (h) => (prog.textContent = "Sent " + short(h) + ". Waiting for the block…"));
    $("#m-deposit").close(); $("#d-pw").value = $("#d-pw2").value = "";
    sel = me; await poll();
    toast(`Deposited ${fmtEth(amount)} ETH. Back up ${name} offline!`, 5000);
  } catch (e) { err.textContent = V.explainRevert(e); prog.textContent = ""; }
  busy(btn, false, "Create record, then deposit");
});

/* withdraw: one transaction */
$$("input[name=w-mode]").forEach((r) => r.addEventListener("change", () => ($("#w-amt-wrap").style.display = $("input[name=w-mode]:checked").value === "close" ? "none" : "")));
$("#w-go").addEventListener("click", async () => {
  const err = $("#w-err"), prog = $("#w-prog"), btn = $("#w-go"), cd = $("#w-cd");
  clearMsgs("#w-err", "#w-prog"); cd.hidden = true;
  busy(btn, true, "Checking…");
  try {
    let close = $("input[name=w-mode]:checked").value === "close";
    const amountIn = close ? 0n : V.parseEth($("#w-amt").value);
    const { r, dep, st, i, links } = await loadLink("#w-file", $("#w-pw").value, prog);
    const last = i === r.length - 1;
    if (last) close = true;
    const amount = close ? 0n : amountIn;
    if (!close && amount <= 0n) throw new Error("Enter an amount above 0, or close the account.");
    if (amount > st.balance) throw new Error(`The balance is ${fmtEth(st.balance)} ETH.`);
    const rcp = lc(r.recipient), pays = close ? st.balance : amount;
    cd.innerHTML = `<b>withdraw</b> · link ${i + 1} of ${r.length}\n${close ? "closes the account, pays the whole balance" : "pays"} ${fmtEth(pays)} ETH → ${short(rcp)}` +
      (last ? "\nThis is the record's last link, so the account closes." : close ? "" : `\n${r.length - i - 1} withdrawals left with this record`);
    cd.hidden = false;
    prog.textContent = "Confirm in your wallet…";
    const data = V.calldata(V.WITHDRAW_SIG, links.salts[i], rcp, amount, links.commits[i + 1], close ? 1n : 0n);
    await V.send(me, data, 0n, (h) => (prog.textContent = "Sent " + short(h) + ". Waiting for the block…"), V.WITHDRAW_MIN_GAS);
    await poll();
    $("#m-withdraw").close(); $("#w-pw").value = "";
    toast(close ? `Account closed. ${fmtEth(pays)} ETH went to ${short(rcp)}.` : `Withdrew ${fmtEth(amount)} ETH to ${short(rcp)}. Keep using the same record.`, 6000);
  } catch (e) { err.textContent = V.explainRevert(e); prog.textContent = ""; }
  busy(btn, false, "Withdraw");
});

/* top up: proves the account is still this record's */
$("#t-go").addEventListener("click", async () => {
  const err = $("#t-err"), prog = $("#t-prog"), btn = $("#t-go");
  clearMsgs("#t-err", "#t-prog");
  busy(btn, true, "Checking…");
  try {
    const amount = V.parseEth($("#t-amt").value);
    if (amount <= 0n) throw new Error("Enter an amount above 0.");
    const { st } = await loadLink("#t-file", $("#t-pw").value, prog);
    prog.textContent = "Confirm in your wallet…";
    await V.send(me, V.calldata("deposit(bytes32)", st.commitment), amount, (h) => (prog.textContent = "Sent " + short(h) + ". Waiting for the block…"));
    await poll();
    $("#m-topup").close(); $("#t-pw").value = "";
    toast(`Added ${fmtEth(amount)} ETH.`, 4000);
  } catch (e) { err.textContent = V.explainRevert(e); prog.textContent = ""; }
  busy(btn, false, "Top up");
});

/* check record: read-only */
$("#c-go").addEventListener("click", async () => {
  const out = $("#c-out"), btn = $("#c-go");
  busy(btn, true, "Checking…");
  try {
    const r = V.parseRecord(await readFile($("#c-file")));
    const dep = lc(r.depositor), pw = $("#c-pw").value;
    const st = await V.status(dep);
    const i = V.linkIndex(r, st.nonce);
    let match = "unknown (enter the password to verify)", ok = false;
    if (st.active && i === 0) { ok = st.commitment === lc(r.commitment); match = ok ? "yes" : "no"; }
    else if (st.active && i > 0 && pw) {
      out.textContent = "Decrypting (argon2id)…"; out.hidden = false;
      const links = await V.openRecord(r, pw);
      ok = links.commits[i] === lc(st.commitment); match = ok ? "yes" : "no";
    }
    const why = !st.active ? (st.nonce ? "the account is closed" : "no account for this depositor")
      : i < 0 ? (st.nonce < r.start_nonce ? "the record starts after the vault's nonce" : "the record is used up or belongs to an earlier account")
      : match === "no" ? "the account was reopened with another record" : st.balance === 0n ? "the balance is 0" : "";
    const ready = st.active && i >= 0 && ok && st.balance > 0n;
    out.innerHTML = `<b>Status · vault ${short(C.vault)}</b>\nchain_id: ${r.chain_id} ✓\ndepositor: ${short(r.depositor)}\nrecipient: ${short(r.recipient)} (fixed)\nvault nonce: ${st.nonce}   record covers: ${r.start_nonce}–${r.start_nonce + r.length - 1}\n` +
      (i >= 0 ? `current link: ${i + 1} of ${r.length}\n` : "") + `commitment match: ${match}\nbalance: ${fmtEth(st.balance)} ETH\n<b>ready_to_withdraw: ${ready ? "yes" : "no"}</b>${why ? "\nreason: " + why : ""}`;
    out.hidden = false;
    sel = dep; render();
  } catch (e) { out.textContent = V.explainRevert(e); out.hidden = false; }
  busy(btn, false, "Check");
});

render();
poll();
