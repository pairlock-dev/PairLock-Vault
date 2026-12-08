// PairLock site API: the token's contract address (CA) shown on the landing page, and the admin endpoint that sets it.
// No dependencies. Listens on 127.0.0.1 only; nginx passes /api/ to it.
//   GET  /api/token        public: { address, ticker, chain, buyUrl, explorerUrl, updated }
//   POST /api/admin/login  { password }                       -> { ok }
//   POST /api/admin/token  { password, address, buyUrl }      -> the saved token (address "" hides it)
// The admin password is stored only as a scrypt hash in ADMIN_HASH ("scrypt$<salt-hex>$<hash-hex>"), e.g. from /etc/pairlock-admin.env.
// Make one with: node server/admin-api.js hash   (reads the password from stdin)
"use strict";
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");

const PORT = +process.env.PORT || 8787;
const DATA = process.env.DATA_FILE || "/var/lib/pairlock/token.json";
const HASH = process.env.ADMIN_HASH || "";
const TICKER = "$PAIRLOCK", CHAIN = "Robinhood Chain", EXPLORER = "https://robinhoodchain.blockscout.com/token/";

if (process.argv[2] === "hash") {
  let pw = ""; process.stdin.on("data", (d) => (pw += d)).on("end", () => {
    pw = pw.replace(/\r?\n$/, ""); const salt = crypto.randomBytes(16);
    console.log(`scrypt$${salt.toString("hex")}$${crypto.scryptSync(pw, salt, 64).toString("hex")}`);
  });
} else main();

function main() {
if (!/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/.test(HASH)) { console.error("ADMIN_HASH is missing or malformed"); process.exit(1); }
const [, saltHex, hashHex] = HASH.split("$");

const empty = { address: "", ticker: TICKER, chain: CHAIN, buyUrl: "", explorerUrl: "", updated: null };
const load = () => { try { return { ...empty, ...JSON.parse(fs.readFileSync(DATA, "utf8")) }; } catch { return { ...empty }; } };
const save = (t) => { fs.mkdirSync(path.dirname(DATA), { recursive: true }); const tmp = DATA + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(t, null, 2)); fs.renameSync(tmp, DATA); };

// Wrong passwords: 5 per address in 15 minutes, then locked for the rest of the window. Every check takes the same time.
const fails = new Map();
const locked = (ip) => { const f = fails.get(ip); if (!f) return false; if (Date.now() - f.t > 15 * 60e3) { fails.delete(ip); return false; } return f.n >= 5; };
const fail = (ip) => { const f = fails.get(ip); if (!f || Date.now() - f.t > 15 * 60e3) fails.set(ip, { n: 1, t: Date.now() }); else f.n++; };
const check = (pw) => new Promise((ok) => {
  if (typeof pw !== "string" || pw.length > 200) return ok(false);
  crypto.scrypt(pw, Buffer.from(saltHex, "hex"), 64, (e, k) => ok(!e && crypto.timingSafeEqual(k, Buffer.from(hashHex, "hex"))));
});

const send = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(JSON.stringify(body));
};
const body = (req) => new Promise((ok, no) => {
  let b = ""; req.on("data", (d) => { b += d; if (b.length > 4096) { no(new Error("too large")); req.destroy(); } });
  req.on("end", () => { try { ok(JSON.parse(b || "{}")); } catch { no(new Error("bad json")); } });
});

http.createServer(async (req, res) => {
  const url = req.url.split("?")[0], ip = req.headers["x-real-ip"] || req.socket.remoteAddress;
  try {
    if (req.method === "GET" && url === "/api/token") return send(res, 200, load());
    if (req.method === "POST" && (url === "/api/admin/login" || url === "/api/admin/token")) {
      if (locked(ip)) return send(res, 429, { error: "Too many wrong passwords. Try again in 15 minutes." });
      const b = await body(req);
      if (!(await check(b.password))) { fail(ip); return send(res, 401, { error: "Wrong password." }); }
      fails.delete(ip);
      if (url === "/api/admin/login") return send(res, 200, { ok: true, token: load() });
      const address = String(b.address || "").trim(), buyUrl = String(b.buyUrl || "").trim();
      if (address && !/^0x[0-9a-fA-F]{40}$/.test(address)) return send(res, 400, { error: "The address must be 0x followed by 40 hex characters." });
      if (buyUrl && !/^https:\/\/[^\s"'<>]{3,300}$/.test(buyUrl)) return send(res, 400, { error: "The buy link must start with https://" });
      const t = { address, ticker: TICKER, chain: CHAIN, buyUrl: address ? buyUrl : "", explorerUrl: address ? EXPLORER + address : "", updated: new Date().toISOString() };
      save(t); console.log(`${t.updated} token set to ${address || "(hidden)"} from ${ip}`);
      return send(res, 200, { ok: true, token: t });
    }
    send(res, 404, { error: "Not found" });
  } catch (e) { send(res, 400, { error: e.message }); }
}).listen(PORT, "127.0.0.1", () => console.log(`admin api on 127.0.0.1:${PORT}`));
}
