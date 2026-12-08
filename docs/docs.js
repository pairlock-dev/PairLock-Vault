// PairLock docs: links from config.js, the networks table, menus, the sidebar and copy buttons.
(() => {
  const C = window.SITE || {}, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const short = (a) => (a ? a.slice(0, 6) + "…" + a.slice(-4) : "");
  const fmt = (n) => Number(n).toLocaleString("en-US");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // Links (same rules as the landing page)
  const gh = C.github || "https://github.com/pairlock-dev/PairLock-Vault";
  const rel = gh + "/releases/latest";
  const cfg = { github: gh, gitlab: C.gitlab, npm: C.npm, x: C.x, readme: gh + "#readme",
    contract: gh + "/blob/main/contracts/src/Vault.sol", security: gh + "/blob/main/SECURITY.md" };
  $$("[data-cfg]").forEach((a) => {
    const u = cfg[a.dataset.cfg];
    if (!u) return a.dataset.cfg === "x" ? (a.hidden = true) : a.removeAttribute("href");
    a.href = u; a.hidden = false; a.target = "_blank"; a.rel = "noopener";
  });
  $$("[data-rel]").forEach((a) => { a.href = rel; a.target = "_blank"; a.rel = "noopener"; });
  $$("[data-dl]").forEach((a) => { a.href = `${rel}/download/${a.dataset.dl}`; });
  $$("[data-year]").forEach((e) => (e.textContent = C.year || new Date().getFullYear()));
  if (C.audit) {
    $$("[data-audit]").forEach((e) => (e.textContent = `${C.audit}. Use testnets and small amounts.`));
    $$("[data-audit-short]").forEach((e) => (e.textContent = C.audit));
  }

  // Networks
  const nets = C.networks || [], live = C.live || nets.filter((n) => n.vault && n.deployBlock);
  if (C.create2) $$("[data-create2]").forEach((e) => (e.textContent = C.create2));
  const names = live.map((n) => n.name);
  $$("[data-live-names]").forEach((e) => (e.textContent = names.length ? names.join(", ") : "no network yet"));
  const rows = $("#net-rows");
  if (rows && nets.length) {
    const ordered = [...live, ...nets.filter((n) => !live.includes(n))];
    rows.innerHTML = ordered.map((n) => {
      const isLive = live.includes(n), x = n.explorer;
      const addr = isLive ? n.vault : C.create2;
      const addrHtml = addr ? (x ? `<a class="addr" href="${esc(x)}/address/${esc(addr)}" target="_blank" rel="noopener" title="${esc(addr)}">${esc(short(addr))}</a>` : `<code class="addr" title="${esc(addr)}">${esc(short(addr))}</code>`) : "";
      const links = [
        isLive ? `<a href="../app/?chain=${encodeURIComponent(n.key)}">Open app</a>` : `<a href="../deploy/">Deploy</a>`,
        x ? `<a href="${esc(x)}" target="_blank" rel="noopener">Explorer</a>` : "",
        n.faucet ? `<a href="${esc(n.faucet)}" target="_blank" rel="noopener">Faucet</a>` : "",
      ].join("");
      return `<tr><th>${esc(n.name)}<small>${n.testnet ? "Testnet" : "Mainnet"}${n.symbol ? ` · gas in ${esc(n.symbol)}` : ""}</small></th>` +
        `<td>${esc(n.chainId)}</td>` +
        `<td>${isLive ? '<span class="tag live">Live</span>' : '<span class="tag">Ready</span>'}${isLive && n.deployBlock ? `<small>since block ${fmt(n.deployBlock)}</small>` : ""}</td>` +
        `<td>${addrHtml}${isLive ? "" : "<small>after deployment</small>"}</td><td>${links}</td></tr>`;
    }).join("");
  }

  // Footer plate: the active network and its latest block
  const net = C.network, plate = $(".netplate"), set = (s, v) => { const e = $(s); if (e) e.textContent = v; };
  if (net && plate) {
    set("[data-np-net]", net.name); set("[data-np-vault]", short(C.vault)); set("[data-np-nets]", live.length);
    const tick = async () => {
      try {
        const r = await fetch(net.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }) });
        const n = parseInt((await r.json()).result, 16);
        if (!n) throw 0;
        set("[data-np-block]", fmt(n)); set("[data-np-state]", "Live"); plate.classList.add("on");
      } catch { set("[data-np-state]", "No answer"); plate.classList.remove("on"); }
    };
    tick(); setInterval(() => { if (!document.hidden) tick(); }, 15000);
  }

  // Phone menu
  const menu = $(".menu");
  if (menu) {
    addEventListener("keydown", (e) => { if (e.key === "Escape" && menu.open) { menu.open = false; $("summary", menu).focus(); } });
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) menu.open = false; });
    addEventListener("resize", () => { if (menu.open && innerWidth > 1020) menu.open = false; });
  }

  // Header menus: click, tap or hover; arrow keys; Escape or leaving closes
  $$(".drop").forEach((d) => {
    const b = $("button", d), items = $$(".panel a", d);
    let byHover = false, shut;
    const isOpen = () => b.getAttribute("aria-expanded") === "true";
    const setOpen = (on) => { clearTimeout(shut); b.setAttribute("aria-expanded", on); d.classList.toggle("open", on); if (!on) byHover = false; };
    b.onclick = () => { if (byHover) { byHover = false; return; } setOpen(!isOpen()); };
    d.onpointerenter = (e) => { if (e.pointerType !== "mouse") return; clearTimeout(shut); if (!isOpen()) { setOpen(true); byHover = true; setTimeout(() => (byHover = false), 400); } };
    d.onpointerleave = (e) => { if (e.pointerType === "mouse") shut = setTimeout(() => setOpen(false), 180); };
    d.addEventListener("keydown", (e) => {
      const i = items.indexOf(document.activeElement);
      if (e.key === "Escape" && isOpen()) { setOpen(false); b.focus(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); if (!isOpen()) setOpen(true);
        items[e.key === "ArrowDown" ? (i + 1) % items.length : i < 0 ? items.length - 1 : (i - 1 + items.length) % items.length].focus();
      }
    });
    d.addEventListener("focusout", (e) => { if (!d.contains(e.relatedTarget)) setOpen(false); });
    addEventListener("pointerdown", (e) => { if (isOpen() && !d.contains(e.target)) setOpen(false); });
  });

  // Sidebar: fold on narrow screens, mark the section being read
  const toc = $(".toc"), tb = $(".toc-t");
  if (toc && tb) {
    const fold = (on) => { toc.classList.toggle("open", on); tb.setAttribute("aria-expanded", on); };
    tb.addEventListener("click", () => fold(!toc.classList.contains("open")));
    toc.addEventListener("click", (e) => { if (e.target.closest("a")) fold(false); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && toc.classList.contains("open")) { fold(false); tb.focus(); } });
  }
  const tocLinks = $$(".toc a"), secs = tocLinks.map((a) => document.getElementById(a.hash.slice(1))).filter(Boolean);
  const mark = () => {
    const y = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--head")) || 76) + innerHeight * 0.4;
    let cur = secs[0];
    for (const s of secs) if (s.getBoundingClientRect().top <= y) cur = s;
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = secs[secs.length - 1];
    tocLinks.forEach((a) => {
      const on = cur && a.hash === "#" + cur.id;
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current");
    });
  };
  let raf = 0;
  addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; mark(); }); }, { passive: true });
  addEventListener("resize", mark);
  mark();

  // Copy buttons on code blocks
  const ICON = '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8"/><path d="M10.5 3.5v-1h-8v8h1"/></svg>' +
    '<svg class="ok" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg><span class="said-c" aria-live="polite"></span>';
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    const t = document.createElement("textarea");
    t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;opacity:0;top:0;left:0";
    document.body.append(t); t.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch {}
    t.remove(); return ok;
  };
  $$("pre.code").forEach((pre) => {
    const box = document.createElement("div");
    box.className = "d-code";
    pre.before(box); box.append(pre);
    const b = document.createElement("button");
    b.type = "button"; b.className = "cp"; b.setAttribute("aria-label", "Copy code"); b.innerHTML = ICON;
    let t;
    b.addEventListener("click", async () => {
      const ok = await copy(pre.innerText.replace(/\n$/, ""));
      if (!ok) return;
      b.classList.add("done"); $(".said-c", b).textContent = "Copied";
      clearTimeout(t); t = setTimeout(() => { b.classList.remove("done"); $(".said-c", b).textContent = ""; }, 1600);
    });
    box.append(b);
  });
})();
