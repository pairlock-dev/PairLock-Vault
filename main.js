(() => {
  const C = window.SITE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
  const releases = C.github.replace(/\/$/, "") + "/releases/latest";
  const fileStem = C.brand.replace(/\s+/g, "-");

  /* ---------- config fill ---------- */
  $$("[data-brand]").forEach((e) => (e.textContent = C.brand));
  $$("[data-cfg-text]").forEach((e) => (e.textContent = C[e.dataset.cfgText] + (e.dataset.suffix || "")));
  $$("[data-cfg-href]").forEach((e) => (e.href = C[e.dataset.cfgHref]));
  $$("[data-file]").forEach((e) => (e.textContent = `${fileStem}-${e.dataset.file}`));

  // Only link what exists. Unreleased downloads become inert buttons instead of 404 links.
  $$("[data-rel]").forEach((e) => {
    if (C.releases[e.dataset.kind]) {
      e.href = e.dataset.rel ? `${releases}/download/${e.dataset.rel}` : releases;
    } else {
      e.removeAttribute("href");
      e.classList.add("disabled");
      e.setAttribute("aria-disabled", "true");
      e.title = "Not released yet";
    }
  });
  if (!C.releases.desktop) {
    $("#dl-title").innerHTML = 'Desktop app, <span class="accent">coming soon</span>.';
    $("#dl-sub").textContent = "A desktop app with the same dashboard is planned. Until it ships, use the web dashboard with a browser wallet, or the CLI from the Guide.";
    $$(".os .note").forEach((n) => { n.textContent = "Not released yet"; n.classList.add("pending"); });
    // The install steps stay visible (owner's request), marked as not yet available.
    $("#inst-note").hidden = false;
  }
  if (C.releases.cli) {
    $("#cli-note").insertAdjacentHTML("beforeend", ` Every release file is built by GitHub Actions from the public source: check it with <code>sha256sum -c SHA256SUMS</code> and <code>gh attestation verify &lt;file&gt; --repo ${C.repo}</code>.`);
  } else {
    $("#cli-note").textContent = "Prebuilt CLI binaries come with the first release. Until then, build it from source: cargo build --release in cli/.";
  }

  // Never claim what is not true: no token, no buy buttons; not deployed, say so.
  if (!C.token) $("#ca-wrap").remove();
  if (!C.buyUrl) $$(".buy").forEach((b) => b.remove());
  if (!C.x) $$('[data-cfg-href="x"]').forEach((b) => b.remove());
  // Networks: live ones link straight into the app on that chain; the rest can be deployed from deploy/.
  const nets = C.networks || [];
  $("#nets-live").innerHTML = (C.live || []).map((n) => `<a href="app/?chain=${n.key}">${n.name}</a>`).join("") || "<span>none yet</span>";
  $("#nets-ready").innerHTML = nets.filter((n) => !(C.live || []).includes(n)).map((n) => `<span>${n.name}</span>`).join("") + `<a href="deploy/">any EVM chain →</a>`;
  $("#vault-link").href = C.deployed ? C.explorer + C.vault : C.github + "/blob/main/contracts/src/Vault.sol";
  // Hero dateline: plain facts, not a slogan.
  $("#dl-net").textContent = "Multi-chain";
  $("#dl-addr").textContent = C.deployed ? `live on ${C.chainName}` : "not deployed yet";
  $("#dl-addr").href = C.deployed ? `app/?chain=${C.live[0].key}` : "deploy/";
  $("#dl-addr").removeAttribute("target");
  $("#announce-net").textContent = C.deployed ? `Live on ${C.chainName}` : `Not deployed on ${C.chainName} yet`;
  $("#announce-link").href = C.github + "/blob/main/contracts/src/Vault.sol";

  /* ---------- toast + copy ---------- */
  const toastEl = $("#toast");
  let tt;
  const toast = (m) => { toastEl.textContent = m; toastEl.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove("show"), 1600); };
  const copy = async (text, msg = "Copied") => {
    try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast("Copy failed"); }
  };

  /* ---------- theme ---------- */
  const themeBtn = $(".theme-toggle");
  // The icon shows the theme a click switches to; aria-pressed reflects whether dark is on.
  const setIcon = () => {
    const dark = document.documentElement.dataset.theme === "dark";
    themeBtn.querySelector("use").setAttribute("href", dark ? "#i-sun" : "#i-moon");
    themeBtn.setAttribute("aria-pressed", String(dark));
  };
  setIcon();
  themeBtn.addEventListener("click", () => {
    const t = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem("theme", t); } catch {}
    setIcon();
  });

  /* ---------- nav: scrolled state, active link, mobile menu ---------- */
  const nav = $("#nav");
  addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 10), { passive: true });
  const links = $$(".nav-links a[href^='#']");
  const secObs = new IntersectionObserver((ents) => {
    ents.forEach((en) => {
      if (en.isIntersecting) links.forEach((l) => l.classList.toggle("active", l.getAttribute("href") === "#" + en.target.id));
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  links.forEach((l) => { const s = $(l.getAttribute("href")); if (s) secObs.observe(s); });
  const mm = $("#mobile-menu");
  mm.innerHTML = $(".nav-links").innerHTML + '<a href="app/">Open app</a>';
  const burger = $(".burger");
  burger.setAttribute("aria-expanded", "false");
  // The announcement bar scrolls away while the nav sticks, so the menu opens right under the nav's current bottom edge.
  const placeMenu = () => { mm.style.top = Math.max(0, nav.getBoundingClientRect().bottom) + "px"; };
  addEventListener("scroll", () => { if (mm.classList.contains("open")) placeMenu(); }, { passive: true });
  burger.addEventListener("click", () => { placeMenu(); burger.setAttribute("aria-expanded", mm.classList.toggle("open")); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && mm.classList.contains("open")) { mm.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); burger.focus(); } });
  mm.addEventListener("click", (e) => { if (e.target.tagName === "A") { mm.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); } });

  /* ---------- reveal on scroll ---------- */
  const rev = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("in"); rev.unobserve(en.target); }
  }), { threshold: 0.12 });
  $$(".reveal").forEach((el, i) => { el.style.transitionDelay = (i % 4) * 60 + "ms"; rev.observe(el); });

  /* ---------- hero command builder ---------- */
  const addr = $("#cmd-addr"), out = $("#cmd-out"), err = $("#cmd-err"), go = $("#cmd-go");
  const isAddr = (v) => /^0x[0-9a-fA-F]{40}$/.test(v);
  const buildCmd = () => {
    const v = addr.value.trim();
    const ok = isAddr(v);
    err.textContent = v && !ok ? "Not a valid 0x address" : "";
    const dep = ok ? `<span class="hl">${v}</span>` : `<span class="ph">&lt;YOUR_ADDRESS&gt;</span>`;
    const vault = C.deployed ? C.vault : `<span class="ph">&lt;VAULT_ADDRESS&gt;</span>`;
    out.innerHTML = `$ ${C.cli} status --vault ${vault} --depositor ${dep} --rpc <span class="ph">&lt;RPC_URL&gt;</span>`;
    go.href = ok ? `app/#lookup=${v}` : "app/";
    return ok;
  };
  addr.addEventListener("input", buildCmd);
  addr.addEventListener("keydown", (e) => { if (e.key === "Enter" && buildCmd()) location.href = go.href; });
  buildCmd();
  $("#cmd-copy").addEventListener("click", () => copy(out.textContent, "Command copied"));
  $("#ca-copy")?.addEventListener("click", () => copy(C.token, "Contract address copied"));

  /* ---------- flow animation ---------- */
  const v = short(C.vault);
  const OK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const FLOW = [
    { kind: "Transaction", title: "depositAndCommit", sub: `vault ${v}`, chain: [0, -1], note: "c0 committed on deposit",
      kv: [["value", "1 ETH"], ["first commitment", "0x0be1…40ab"], ["recipient (fixed)", "0x…B0b0"], ["withdrawals", "64"]],
      f: [["Wallet key", "signs the deposit", true], ["Record", "saved before sending", true]] },
    { kind: "Read-only", ro: true, title: "status(0xYOU…1a2b)", sub: "no signature, no gas", chain: [0, -1], note: "c0 is waiting for its salt",
      kv: [["active", "yes"], ["balance", "1 ETH"], ["nonce", "0"], ["claimable", "0 ETH"]],
      f: [["Wallet key", "not needed", false], ["Record", "not needed", false]] },
    { kind: "Transaction", title: "withdraw · nonce 0 → 1", sub: "one call, exact calldata", chain: [1, 0], note: "salt 0 spent · c1 is next",
      kv: [["amount", "0.5 ETH"], ["to (fixed)", "0x…B0b0"], ["reveals", "salt 0"], ["next commitment", "0x7c3a…91fe"]],
      f: [["Wallet key", "signs the transaction", true], ["Record secret", "salt 0 opens c0", true]] },
  ];
  const prompts = $$(".prompt"), fMain = $("#fc-main"), chainLinks = $$(".chain .cl[data-l]"), note = $("#chain-note");
  const FLOW_MS = 4200;
  let fi = 0, ft;
  const render = (s) => `
    <div class="tx-h"><div><b>${s.title}</b><small class="mono">${s.sub}</small></div><span class="pill${s.ro ? " ro" : ""}">${s.kind}</span></div>
    <div class="tx-kv">${s.kv.map(([k, val]) => `<div><span>${k}</span><code>${val}</code></div>`).join("")}</div>
    <div class="tx-f"><p>Two factors</p><div>${s.f.map(([n, d, on]) => `<span class="fac${on ? " on" : ""}"><i>${on ? OK : ""}</i><b>${n}</b><small>${d}</small></span>`).join("")}</div></div>`;
  const showFlow = (i) => {
    fi = i; const s = FLOW[i];
    prompts.forEach((p, k) => { p.classList.toggle("on", k === i); p.style.setProperty("--dur", reduced ? "0s" : FLOW_MS + "ms"); });
    chainLinks.forEach((l, k) => { l.classList.toggle("cur", k === s.chain[0]); l.classList.toggle("spent", k <= s.chain[1]); });
    note.textContent = s.note;
    fMain.classList.add("swap");
    setTimeout(() => { fMain.innerHTML = render(s); fMain.classList.remove("swap"); }, 220);
  };
  const loopFlow = () => { clearInterval(ft); if (!reduced) ft = setInterval(() => showFlow((fi + 1) % FLOW.length), FLOW_MS); };
  prompts.forEach((p) => p.addEventListener("click", () => { showFlow(+p.dataset.step); loopFlow(); }));
  showFlow(0); loopFlow();

  /* ---------- typed JSON (local-first tile) ---------- */
  const jsonEl = $("#typed-json");
  const JSON_LINES = [
    `{ "version": 2, "length": 64,`,
    `<k>"vault": "${v}",</k>`,
    `<k>"commitment": "0x0be1…40ab",</k>`,
    `<k>"encrypted_seed": "argon2id…" }</k>`,
  ];
  const typeJson = async () => {
    const plain = JSON_LINES.map((l) => l.replace(/<\/?k>/g, ""));
    for (;;) {
      for (let n = 0; n <= plain.join("\n").length; n += 2) {
        let rem = n;
        jsonEl.innerHTML = plain.map((l, i) => {
          const part = l.slice(0, Math.max(0, rem)); rem -= l.length + 1;
          return i ? `<span class="k">${part}</span>` : part;
        }).join("\n") + '<span class="caret"></span>';
        await new Promise((r) => setTimeout(r, 28));
      }
      await new Promise((r) => setTimeout(r, 3500));
    }
  };
  if (reduced) jsonEl.innerHTML = JSON_LINES.join("\n").replace(/<k>/g, '<span class="k">').replace(/<\/k>/g, "</span>");
  else {
    const o = new IntersectionObserver((e) => { if (e[0].isIntersecting) { typeJson(); o.disconnect(); } });
    o.observe(jsonEl);
  }

  /* ---------- read-only status tile ---------- */
  let zoom = 1;
  const stage = $(".status-stage");
  $$(".mini").forEach((b) => b.addEventListener("click", () => {
    const z = b.dataset.z;
    zoom = z === "in" ? Math.min(1.4, zoom + 0.1) : z === "out" ? Math.max(0.7, zoom - 0.1) : 1;
    stage.style.transform = `scale(${zoom})`;
  }));
  const chk = $("#status-check"), sline = $("#status-line");
  const STAT = ["chainId: " + C.chainId, "code: present", "nonce: 0", "ready_to_withdraw: yes"];
  $("#run-status").addEventListener("click", async () => {
    chk.classList.add("busy");
    for (const s of STAT) { sline.textContent = s; await new Promise((r) => setTimeout(r, 420)); }
    chk.classList.remove("busy");
  });

  /* ---------- command copy ---------- */
  $$(".cmd .cp").forEach((b) => b.addEventListener("click", () => {
    copy(b.parentElement.textContent.trim().replace(/^\$ /, ""), "Command copied");
  }));

  /* ---------- OS detection ---------- */
  const ua = navigator.userAgent;
  const os = /Win/.test(ua) ? "win" : /Mac/.test(ua) ? "mac" : /Linux|X11/.test(ua) ? "linux" : null;
  if (os) $(`.os[data-os="${os}"]`).classList.add("mine");

  /* ---------- linux terminal ---------- */
  $("#linux-term").innerHTML = [
    `<span class="c"># AppImage, no install needed</span>`,
    `<span class="p">$</span> chmod +x ${fileStem}-linux-x86_64.AppImage`,
    `<span class="p">$</span> ./${fileStem}-linux-x86_64.AppImage`,
    `<span class="c"># or Debian, Ubuntu</span>`,
    `<span class="p">$</span> sudo apt install ./${fileStem}-linux-amd64.deb`,
  ].join("\n");

  /* ---------- guide ---------- */
  const panel = (h) => `<div class="panel">${h}</div>`;
  const GUIDE = {
    web: [
      { t: "Connect", d: `Open the app and connect your wallet. Make sure it is on ${C.deployed ? C.chainName : "the vault's network"}.`, url: "",
        s: panel(`<h5>Your ${C.brand}</h5><p>Connect a wallet or look up an address.</p><div class="pbtn w">Connect wallet</div><div style="margin-top:10px"><span class="tag">${C.chainName} · ${C.chainId}</span></div>`) },
      { t: "Deposit", d: "Enter an amount and a record password. The recipient is fixed in the record (your own address by default). The record downloads before the deposit is sent.", url: " · Deposit",
        s: panel(`<h5>Deposit</h5><div class="field">Deposit, ETH<code>0.5</code></div><div class="field">Withdrawal recipient<code>0xYOU…</code></div><div class="field">Withdrawals in this record<code>64</code></div><div class="field">Record password<code>••••••••••</code></div><div class="field">Repeat password<code>••••••••••</code></div><div class="btns"><div class="pbtn w full">Download record, then deposit</div></div>`) },
      { t: "Check", d: "The account shows up under Accounts with its balance, nonce 0 and nothing claimable.", url: " · Accounts",
        s: panel(`<h5>Accounts</h5><div class="acct"><span><i class="dot"></i>0xYOU…1a2b</span><code>0.5 ETH</code></div><div class="field" style="margin-top:8px">nonce<code>0</code></div><div class="field">commitment<code>0x0be1…40ab</code></div><div class="field">claimable<code>0 ETH</code></div>`) },
      { t: "Withdraw", d: "Load the record, enter its password, then pick an amount or close the account. One transaction, paid to the recipient fixed in the record.", url: " · Withdraw",
        s: panel(`<h5>Withdraw</h5><div class="field">Record file<code>70997970-n0.json</code></div><div class="field">Record password<code>••••••••••</code></div><div class="radio"><i class="on"></i>Withdraw an amount<code>0.2 ETH</code></div><div class="radio"><i></i>Close the account (pays the whole balance)</div><div class="btns"><div class="pbtn w full">Withdraw</div></div>`) },
      { t: "Top up", d: "Add ETH to the same account any time. The same record keeps working, so there is nothing new to back up.", url: " · Top up",
        s: panel(`<h5>Top up</h5><div class="field">Amount, ETH<code>0.3</code></div><div class="field">Expected commitment<code>0x7c3a…91fe</code></div><div class="btns"><div class="pbtn w full">Top up</div></div><div class="okbox">Same record. No new backup needed.</div>`) },
    ],
    cli: [
      { t: "Get the CLI", d: C.releases.cli ? "Download the binary for your system from GitHub Releases and check it before you run it." : "Build it from the public source with Rust. Prebuilt binaries come with the first release.",
        s: C.releases.cli
          ? `<pre class="gterm"><span class="c"># the file is intact</span>\n$ sha256sum -c SHA256SUMS --ignore-missing\n${C.cli}-linux-x86_64: OK\n<span class="c"># it was built by the repository's CI</span>\n$ gh attestation verify ${C.cli}-linux-x86_64 \\\n    --repo ${C.repo}</pre>`
          : `<pre class="gterm">$ git clone ${C.github}\n$ cd ${C.repo.split("/")[1]}/cli\n$ cargo build --release\n<span class="c"># binary: target/release/${C.cli}</span></pre>` },
      { t: "First run", d: "Create the local records folder, and back it up offline from now on.",
        s: `<pre class="gterm">$ ${C.cli} init\ncreated ${C.folder}/records\n<span class="c"># back this folder up offline: without a record</span>\n<span class="c"># its deposit cannot be withdrawn</span></pre>` },
      { t: "Commit", d: `Draw a seed and save one record that covers 64 withdrawals. Nothing is sent; the seed stays in ${C.folder}/.`,
        s: `<pre class="gterm">$ ${C.cli} commit --vault 0xVAULT \\\n    --depositor 0xYOU --rpc $RPC_URL\nRecord password: ********\nrecord:     ${C.folder}/records/70997970-n0.json\nlength:     64 withdrawals\ncommitment: <span class="o">0x0be1a6…40ab</span></pre>` },
      { t: "Deposit", d: "Send depositAndCommit with that commitment from your own wallet or with cast.",
        s: `<pre class="gterm">$ cast send 0xVAULT \\\n    "depositAndCommit(bytes32)" <span class="o">0x0be1a6…40ab</span> \\\n    --value 1ether --ledger\nstatus: 1 (success)</pre>` },
      { t: "Withdraw", d: "Choose an amount (or --close). The CLI prints one calldata for one transaction; sign and send it however you like.",
        s: `<pre class="gterm">$ ${C.cli} encode-withdraw --rpc $RPC_URL \\\n    --record 70997970-n0.json --amount 0.5ether\nnonce:     0 → 1\nrecipient: 0x…B0b0 (fixed in the record)\nto:        0xVAULT\ndata:      <span class="o">withdraw(salt, recipient, amount, next, close)</span>\n<span class="c"># one transaction: cast send 0xVAULT &lt;data&gt; --ledger</span></pre>` },
    ],
  };
  const stepsEl = $("#g-steps"), screenEl = $("#g-screen"), urlEl = $("#g-url"), cliDl = $("#cli-dl");
  let gTab = "web", gi = 0, gt;
  const DUR = 5200;
  const showStep = (i) => {
    gi = i;
    $$("button", stepsEl).forEach((b, k) => {
      b.classList.toggle("on", k === i);
      b.style.setProperty("--dur", DUR + "ms");
      if (k === i) { b.style.animation = "none"; b.offsetHeight; b.style.animation = ""; }
    });
    const s = GUIDE[gTab][i];
    screenEl.classList.add("fade");
    setTimeout(() => { screenEl.innerHTML = s.s; urlEl.textContent = gTab === "web" ? location.host + "/app" + s.url : "terminal"; screenEl.classList.remove("fade"); }, 180);
  };
  const loopGuide = () => { clearInterval(gt); if (!reduced) gt = setInterval(() => showStep((gi + 1) % GUIDE[gTab].length), DUR); };
  const renderTab = (tab) => {
    gTab = tab;
    $$(".tab").forEach((t) => {
      const on = t.dataset.tab === tab;
      t.classList.toggle("on", on); t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
      if (on) $("#guide-panel").setAttribute("aria-labelledby", t.id);
    });
    stepsEl.innerHTML = GUIDE[tab].map((s, i) => `<li><button><span class="n">0${i + 1}</span><div><b>${s.t}</b><span>${s.d}</span></div></button></li>`).join("");
    $$("button", stepsEl).forEach((b, i) => b.addEventListener("click", () => { showStep(i); loopGuide(); }));
    cliDl.hidden = tab !== "cli";
    showStep(0); loopGuide();
  };
  $$(".tab").forEach((t) => t.addEventListener("click", () => renderTab(t.dataset.tab)));
  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  $(".tabs").addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const tabs = $$(".tab"), i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const n = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    renderTab(tabs[n].dataset.tab); tabs[n].focus();
  });
  renderTab("web");

  /* ---------- FAQ ---------- */
  const FAQ = [
    ["What happens if I lose my record file?", `One record covers the whole chain of withdrawals for an account (64 by default), so it is the one file to back up. Without it the remaining balance cannot be withdrawn: there is no admin and no reset. Keep an offline copy of the ${C.folder} folder; a password-encrypted record is safe to keep in more than one place.`],
    ["Is it safe that a secret becomes public after a withdrawal?", "Yes. Each salt opens one link of your chain, once, and is bound to your address, vault and chain. Its commitment already fixed the recipient and the next commitment, so anyone replaying it can only pay your own recipient and move your account to your own next link. Later salts come from the seed, which never leaves your record."],
    ["Why is a leaked secret harmless, even with a stolen key?", "Everything that matters is fixed before the salt is ever revealed. Each commitment already contains the recipient and the next commitment, so a stolen key plus a seen salt cannot redirect funds or install a new chain. The only choice left at withdrawal time is the amount, and closing the account always pays the whole balance to the fixed recipient."],
    ["What if a payout fails?", "If the recipient cannot receive ETH, the withdrawal still goes through and the amount is credited to claimable. The recipient pulls it later with claim(). status() shows it."],
    ["Does the CLI send transactions or hold keys?", "It never sends anything. It prints calldata and makes read-only RPC calls. Secrets stay in a local folder on your machine, optionally password-encrypted, and nowhere else."],
    ["What about quantum computers?", "Vault withdrawals already need a keccak256 preimage (the salt) on top of your key. Hash functions are expected to hold up against known quantum attacks; no system can promise more than that."],
    ["Is the contract audited?", `${C.audit}. The contract has unit, attack, fuzz and invariant tests that run in CI, and the source is public, but no third party has audited it yet. Start with small amounts.`],
    ["Which networks are supported?", C.deployed
      ? `Any EVM chain with the Cancun upgrade. It is live on ${(C.live || []).map((n) => n.name).join(", ")}, and deploy/ puts it on any other listed chain at the same address, ${short(C.create2)}, from your own wallet.`
      : `None in production yet: ${C.chainName} is the planned network. Any EVM chain with the Cancun upgrade can run its own copy of the contract.`],

  ];
  if (C.token) FAQ.push(["What is the token?", "A separate asset from the vault. The vault works without it, and nothing on this page is financial advice."]);
  const fl = $("#faq-list");
  fl.innerHTML = FAQ.map(([q, a], i) => `<details${i ? "" : " open"}><summary>${q}</summary><div class="ans"><p>${a}</p></div></details>`).join("");
  // one open at a time + smooth height
  $$("details", fl).forEach((d) => {
    const ans = $(".ans", d);
    d.querySelector("summary").addEventListener("click", (e) => {
      e.preventDefault();
      if (d.open) {
        ans.animate([{ height: ans.scrollHeight + "px" }, { height: "0px" }], { duration: 220, easing: "ease" }).onfinish = () => (d.open = false);
      } else {
        $$("details[open]", fl).forEach((o) => (o.open = false));
        d.open = true;
        ans.animate([{ height: "0px" }, { height: ans.scrollHeight + "px" }], { duration: 260, easing: "ease" });
      }
    });
  });
})();
