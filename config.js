// Everything brand-, network- and release-related lives here. The landing page (index.html) and the
// dashboard (app/) fill elements marked data-brand / data-cfg-* from this object.
window.SITE = {
  brand: "PairLock Vault",       // product name shown everywhere
  short: "PairLock",             // short name (logo wordmark, tight spots)
  cli: "pairlock",               // CLI binary name used in commands
  folder: ".pairlock",           // local records folder
  repo: "pairlock-dev/PairLock-Vault",
  github: "https://github.com/pairlock-dev/PairLock-Vault",
  gitlab: "https://gitlab.com/pairlock-vault-group/PairLock-Vault", // mirror
  npm: "https://www.npmjs.com/package/pairlock-vault",            // JavaScript SDK
  x: "",                         // e.g. "https://x.com/handle"; the X icon is hidden while empty

  // Marketing target network (landing page). `deployed` must stay false until the vault is really live
  // there: while false, the site says "not deployed yet" instead of claiming a live contract.
  chainName: "Robinhood Chain Testnet",
  chainId: 46630,
  deployed: true,                // live on the testnet only; mainnet follows an audit
  explorer: "https://explorer.testnet.chain.robinhood.com/address/",

  // What exists on GitHub Releases. Download buttons only link when the matching flag is true.
  //   cli:     set true after the first `v*` tag ran .github/workflows/release.yml
  //   desktop: set true once the release also carries the desktop installers
  releases: { cli: true, desktop: true },

  // Audit status shown in the footer and FAQ. Keep it truthful.
  audit: "Not audited yet",

  // The vault the dashboard (app/) talks to. Deployed from deploy/ on 2026-12-08; its runtime code matches
  // the forge build byte for byte. For local development point this at anvil (README, "Run locally"):
  //   vault "0x5FbDB2315678afecb367f032d93F642f64180aa3", chainId 31337, rpc "http://127.0.0.1:8545".
  vault: "0x046A31c6cC26c1207aC240f662029504d9f46ace",
  network: {
    name: "Robinhood Chain Testnet",
    chainId: 46630,
    // The site's own relay to https://rpc.testnet.chain.robinhood.com/rpc: that domain is blocked by some
    // ISPs, and wallets need a reachable RPC too.
    rpc: "https://pairlockvault.com/rpc/testnet",
    explorer: "https://explorer.testnet.chain.robinhood.com",
    deployBlock: 162586335,      // block the vault was deployed in (log scanning starts here)
  },

  // Optional token. While `token` is empty the contract-address pill and every buy button are hidden.
  token: "",
  buyLabel: "Buy token",
  buyUrl: "",
  year: 2026,
};
