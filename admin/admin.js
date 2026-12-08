// PairLock admin: sign in, then publish or hide the token's contract address on the landing page.
// The password is kept in memory for this tab only and sent with each change over HTTPS.
(() => {
  const $ = (s) => document.querySelector(s);
  const RPC = "https://robinhood-rpc.publicnode.com", EXPLORER = "https://robinhoodchain.blockscout.com/token/";
  let pw = "";
  const say = (el, text, cls = "") => { el.className = "msg " + cls; el.textContent = text; };
  const post = async (url, data) => {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
    return j;
  };
  const show = (t) => {
    $("#current").textContent = t.address ? `${t.address}${t.buyUrl ? "  ·  buy: " + t.buyUrl : ""}` : "Nothing is shown yet.";
    $("#updated").textContent = t.updated ? `Last change: ${new Date(t.updated).toLocaleString("en-US")}` : "";
    $("#addr").value = t.address || ""; $("#buy").value = t.buyUrl || "";
  };

  $("#login").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const j = await post("/api/admin/login", { password: $("#pw").value });
      pw = $("#pw").value; $("#pw").value = "";
      $("#login").hidden = true; $("#panel").hidden = false; show(j.token);
    } catch (err) { say($("#login-msg"), err.message, "bad"); }
  });

  // Look the address up on Robinhood Chain: it should be a contract, ideally an ERC-20 with a symbol
  const call = async (method, params) => (await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json()).result;
  const symbol = (hex) => { try { const b = hex.slice(2), len = parseInt(b.slice(64, 128), 16); return decodeURIComponent(b.slice(128, 128 + len * 2).replace(/../g, "%$&")); } catch { return ""; } };
  let timer;
  $("#addr").addEventListener("input", () => {
    clearTimeout(timer);
    const a = $("#addr").value.trim();
    if (!a) return say($("#check"), "");
    if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return say($("#check"), "Not an address yet: 0x followed by 40 hex characters.", "bad");
    say($("#check"), "Checking on Robinhood Chain…");
    timer = setTimeout(async () => {
      try {
        const code = await call("eth_getCode", [a, "latest"]);
        if (!code || code === "0x") return say($("#check"), "No contract at this address on Robinhood Chain. Check it before publishing.", "bad");
        const sym = symbol((await call("eth_call", [{ to: a, data: "0x95d89b41" }, "latest"])) || "0x");
        say($("#check"), `Contract found on Robinhood Chain${sym ? `, symbol ${sym}` : ""}.`, "ok");
      } catch { say($("#check"), "Could not reach Robinhood Chain to check it.", "bad"); }
    }, 400);
  });

  const publish = async (address, buyUrl) => {
    $("#publish").disabled = $("#hide").disabled = true;
    try {
      const j = await post("/api/admin/token", { password: pw, address, buyUrl });
      show(j.token);
      say($("#set-msg"), address ? "Published. The landing page shows it now." : "Hidden from the landing page.", "ok");
    } catch (err) { say($("#set-msg"), err.message, "bad"); if (/Wrong password|Too many/.test(err.message)) location.reload(); }
    finally { $("#publish").disabled = $("#hide").disabled = false; }
  };
  $("#set").addEventListener("submit", (e) => {
    e.preventDefault();
    const a = $("#addr").value.trim(), b = $("#buy").value.trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return say($("#set-msg"), "Enter a full address first.", "bad");
    if (confirm(`Publish this contract address on pairlockvault.com?\n\n${a}\n\nExplorer: ${EXPLORER}${a}`)) publish(a, b);
  });
  $("#hide").addEventListener("click", () => { if (confirm("Hide the contract address from the landing page?")) publish("", ""); });
})();
