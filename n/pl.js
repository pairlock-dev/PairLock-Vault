// PairLock landing: links from config.js, live numbers from the network's RPC, menus, the withdrawal steps and the FAQ.
(() => {
  const C = window.SITE, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const short = (a) => a ? a.slice(0, 6) + "…" + a.slice(-4) : "";
  const fmt = (n) => Number(n).toLocaleString("en-US");

  // Links
  const rel = C.github + "/releases/latest";
  const cfg = { github: C.github, gitlab: C.gitlab, npm: C.npm, x: C.x, readme: "docs/",
    contract: C.github + "/blob/main/contracts/src/Vault.sol", security: C.github + "/blob/main/SECURITY.md" };
  $$("[data-cfg]").forEach((a) => {
    const u = cfg[a.dataset.cfg];
    if (!u) return a.dataset.cfg === "x" ? (a.hidden = true) : a.removeAttribute("href");
    a.href = u; a.hidden = false; if (/^https?:/.test(u)) { a.target = "_blank"; a.rel = "noopener"; }
  });
  $$("[data-rel]").forEach((a) => { a.href = rel; a.target = "_blank"; a.rel = "noopener"; });
  $$("[data-dl]").forEach((a) => { a.href = `${rel}/download/${a.dataset.dl}`; });
  $$("[data-year]").forEach((e) => (e.textContent = C.year || new Date().getFullYear()));
  $$("[data-audit]").forEach((e) => (e.textContent = `${C.audit}. Start with small amounts.`));

  // Networks
  const live = C.live || [], ready = (C.networks || []).filter((n) => !live.includes(n));
  $$("[data-nets-n]").forEach((e) => (e.textContent = live.length));
  $$("[data-nets-live]").forEach((e) => (e.innerHTML = live.map((n) => `<a href="app/?chain=${n.key}">${n.name}</a>`).join(", ") || "none yet"));
  $$("[data-nets-ready]").forEach((e) => (e.textContent = ready.map((n) => n.name).join(", ") || "Every listed chain is live"));
  $$("[data-addr]").forEach((e) => (e.textContent = short(C.create2)));
  $("[data-np-net]").textContent = C.network.name;
  $("[data-np-vault]").textContent = short(C.vault);
  $("[data-np-nets]").textContent = live.length;

  // Live block number from the active network
  const tick = async () => {
    try {
      const r = await fetch(C.network.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }) });
      const n = parseInt((await r.json()).result, 16);
      if (!n) throw 0;
      $$("[data-blk]").forEach((e) => (e.textContent = fmt(n)));
      $("[data-np-block]").textContent = fmt(n); $("[data-np-state]").textContent = "Live";
      $(".netplate").classList.add("on");
    } catch { $("[data-np-state]").textContent = "No answer"; $(".netplate").classList.remove("on"); }
  };
  $$("[data-blk-say]").forEach((e) => (e.textContent = `the latest block on ${C.network.name}`));
  tick(); setInterval(() => { if (!document.hidden) tick(); }, 15000);

  // The token's contract address, posted from the admin page (/api/token). Hidden until it is set
  (async () => {
    try {
      const r = await fetch("/api/token", { cache: "no-store" }); if (!r.ok) return;
      const t = await r.json(); if (!/^0x[0-9a-fA-F]{40}$/.test(t.address || "")) return;
      $("[data-ca]").textContent = t.address;
      $("[data-ca-explorer]").href = t.explorerUrl || `https://robinhoodchain.blockscout.com/token/${t.address}`;
      if (/^https:\/\//.test(t.buyUrl || "")) { $("[data-ca-buy]").href = t.buyUrl; $("[data-ca-buy]").hidden = false; }
      $("#token").hidden = false;
      const b = $("[data-ca-copy]");
      b.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(t.address); b.querySelector("span").textContent = "Copied"; } catch { b.querySelector("span").textContent = "Select it"; }
        setTimeout(() => (b.querySelector("span").textContent = "Copy address"), 1600);
      });
    } catch {}
  })();

  // Phone menu
  const menu = $(".menu");
  addEventListener("keydown", (e) => { if (e.key === "Escape" && menu.open) { menu.open = false; $("summary", menu).focus(); } });
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) menu.open = false; });
  addEventListener("resize", () => { if (menu.open && innerWidth > 1020) menu.open = false; });

  // Header menus: click, tap or hover; arrow keys; Escape or leaving closes
  $$(".drop").forEach((d) => {
    const b = $("button", d), items = $$(".panel a", d);
    let byHover = false, shut;
    const isOpen = () => b.getAttribute("aria-expanded") === "true";
    const set = (on) => { clearTimeout(shut); b.setAttribute("aria-expanded", on); d.classList.toggle("open", on); if (!on) byHover = false; };
    b.onclick = () => { if (byHover) { byHover = false; return; } set(!isOpen()); };
    d.onpointerenter = (e) => { if (e.pointerType !== "mouse") return; clearTimeout(shut); if (!isOpen()) { set(true); byHover = true; setTimeout(() => (byHover = false), 400); } };
    d.onpointerleave = (e) => { if (e.pointerType === "mouse") shut = setTimeout(() => set(false), 180); };
    d.addEventListener("keydown", (e) => {
      const i = items.indexOf(document.activeElement);
      if (e.key === "Escape" && isOpen()) { set(false); b.focus(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); if (!isOpen()) set(true);
        items[e.key === "ArrowDown" ? (i + 1) % items.length : i < 0 ? items.length - 1 : (i - 1 + items.length) % items.length].focus();
      }
    });
    d.addEventListener("focusout", (e) => { if (!d.contains(e.relatedTarget)) set(false); });
    addEventListener("pointerdown", (e) => { if (isOpen() && !d.contains(e.target)) set(false); });
  });

  // The withdrawal steps: plays slowly while on screen; a click picks a step and pauses it for a while
  (() => {
    const w = $("[data-sig]"); if (!w) return;
    const box = $(".sg-stone", w), steps = $$(".sg-step", w), notes = $$(".sg-note p", w);
    const total = $("[data-sg-total]", w), say = $("[data-sg-say]", w);
    const sizes = w.dataset.sizes.split(",").map(Number), says = w.dataset.says.split("|");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cur = 0, seen = false, hold = 0;
    const go = (i) => {
      cur = i; box.dataset.sgStep = i;
      steps.forEach((s, k) => { s.classList.toggle("on", k === i); s.setAttribute("aria-pressed", k === i ? "true" : "false"); });
      notes.forEach((p, k) => (p.hidden = k !== i));
      say.textContent = says[i]; total.textContent = fmt(sizes[i]);
    };
    steps.forEach((s) => s.addEventListener("click", () => { go(+s.dataset.n); hold = Date.now() + 20000; }));
    new IntersectionObserver(([e]) => (seen = e.isIntersecting), { threshold: 0.35 }).observe(box);
    if (!still) setInterval(() => { if (seen && !document.hidden && Date.now() >= hold) go((cur + 1) % steps.length); }, 4200);
  })();

  // FAQ
  const FAQ = [
    ["What happens if I lose my record file?", `One record covers the whole chain of withdrawals for an account (64 by default), so it is the one file to back up. Without it the remaining balance cannot be withdrawn: there is no admin and no reset. Keep an offline copy of the ${C.folder} folder; a password-encrypted record is safe to keep in more than one place.`],
    ["Is it safe that a secret becomes public after a withdrawal?", "Yes. Each secret opens one link of your chain, once, and is bound to your address, vault and chain. Its commitment already fixed the recipient and the next commitment, so anyone replaying it can only pay your own recipient."],
    ["What if someone steals my wallet key?", "Without your record file the key moves nothing. Even with a secret that was already revealed, the recipient and the next link were fixed before it was ever shown, so funds cannot be redirected."],
    ["Does the CLI send transactions or hold keys?", "It never sends anything. It prints calldata and makes read-only RPC calls. Secrets stay in a local folder on your machine, optionally password-encrypted."],
    ["Which networks are supported?", `Any EVM chain with the Cancun upgrade. Multi-chain support is still in development. Today the vault is deployed on ${live.map((n) => n.name).join(", ") || "none yet"}, and the deploy page puts it on any other listed chain at the same address, ${short(C.create2)}, from your own wallet.`],
    ["Is this made with AI?", "Partly. The website, the docs and our posts on X are made with AI assistance. Deploying the contract to each network is done by the team, by hand, from our own wallet. The code is public, so you can read all of it."],
    ["Is the contract audited?", `${C.audit}. It has unit, attack, fuzz and invariant tests that run in CI, and the source is public, but no third party has audited it yet. Start with small amounts.`],
  ];
  $("#faq-list").innerHTML = FAQ.map(([q, a]) => `<details><summary><span>${q}</span></summary><p>${a}</p></details>`).join("");
})();
