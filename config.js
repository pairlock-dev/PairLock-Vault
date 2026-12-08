// Everything brand-, network- and release-related lives here. The landing page (index.html), the
// dashboard (app/) and the deploy page (deploy/) read this object.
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

  // What exists on GitHub Releases. Download buttons only link when the matching flag is true.
  releases: { cli: true, desktop: true },

  // Audit status shown in the footer and FAQ. Keep it truthful.
  audit: "Not audited yet",

  // Every EVM chain with the Cancun upgrade can run the vault. deploy/ deploys it through the standard
  // CREATE2 deployer, so it lands at the same address on every chain (create2 below). A network is live
  // once `vault` and `deployBlock` are filled in; the dashboard lists live networks only.
  // For local development: { key: "anvil", name: "Local anvil", chainId: 31337, rpc: "http://127.0.0.1:8545",
  //   vault: "0x5FbDB2315678afecb367f032d93F642f64180aa3", deployBlock: 0, testnet: true }.
  create2: "0xC986EF25fD5aadB27ff554Ea92c1706429DB3912",
  networks: [
    // testnets
    { key: "robinhood-testnet", name: "Robinhood Chain Testnet", chainId: 46630, testnet: true,
      // the site's relay: the robinhood.com RPC domain is blocked by some ISPs, and wallets need a reachable RPC
      rpc: "https://pairlockvault.com/rpc/testnet", explorer: "https://explorer.testnet.chain.robinhood.com",
      faucet: "https://faucet.testnet.chain.robinhood.com",
      vault: "0x046A31c6cC26c1207aC240f662029504d9f46ace", deployBlock: 162586335 }, // first deployment (CREATE)
    { key: "sepolia", name: "Sepolia", chainId: 11155111, testnet: true,
      rpc: "https://ethereum-sepolia-rpc.publicnode.com", explorer: "https://sepolia.etherscan.io", vault: "", deployBlock: 0 },
    { key: "base-sepolia", name: "Base Sepolia", chainId: 84532, testnet: true,
      rpc: "https://base-sepolia-rpc.publicnode.com", explorer: "https://sepolia.basescan.org", vault: "", deployBlock: 0 },
    { key: "arbitrum-sepolia", name: "Arbitrum Sepolia", chainId: 421614, testnet: true,
      rpc: "https://arbitrum-sepolia-rpc.publicnode.com", explorer: "https://sepolia.arbiscan.io", vault: "", deployBlock: 0 },
    { key: "op-sepolia", name: "OP Sepolia", chainId: 11155420, testnet: true,
      rpc: "https://optimism-sepolia-rpc.publicnode.com", explorer: "https://sepolia-optimism.etherscan.io", vault: "", deployBlock: 0 },
    // mainnets (real funds; the contract is not audited)
    { key: "ethereum", name: "Ethereum", chainId: 1,
      rpc: "https://ethereum-rpc.publicnode.com", explorer: "https://etherscan.io", vault: "", deployBlock: 0 },
    { key: "base", name: "Base", chainId: 8453,
      rpc: "https://base-rpc.publicnode.com", explorer: "https://basescan.org", vault: "", deployBlock: 0 },
    { key: "arbitrum", name: "Arbitrum One", chainId: 42161,
      rpc: "https://arbitrum-one-rpc.publicnode.com", explorer: "https://arbiscan.io", vault: "", deployBlock: 0 },
    { key: "optimism", name: "OP Mainnet", chainId: 10,
      rpc: "https://optimism-rpc.publicnode.com", explorer: "https://optimistic.etherscan.io", vault: "", deployBlock: 0 },
    { key: "polygon", name: "Polygon", chainId: 137,
      rpc: "https://polygon-bor-rpc.publicnode.com", explorer: "https://polygonscan.com", vault: "", deployBlock: 0, symbol: "POL" },
    { key: "bnb", name: "BNB Chain", chainId: 56,
      rpc: "https://bsc-rpc.publicnode.com", explorer: "https://bscscan.com", vault: "", deployBlock: 0, symbol: "BNB" },
    { key: "robinhood", name: "Robinhood Chain", chainId: 4663,
      rpc: "https://robinhood-rpc.publicnode.com", explorer: "https://robinhoodchain.blockscout.com", vault: "", deployBlock: 0 },
  ],

  // Optional token. While `token` is empty the contract-address pill and every buy button are hidden.
  token: "",
  buyLabel: "Buy token",
  buyUrl: "",
  year: 2026,
};

// Pick the active network: ?chain=<key>, then the last choice, then the first live network.
// Sets SITE.network / SITE.vault (used by the dashboard) and the landing page's summary fields.
(() => {
  const S = window.SITE;
  S.live = S.networks.filter((n) => n.vault && n.deployBlock);
  let want = null;
  try { want = new URLSearchParams(location.search).get("chain") || localStorage.getItem("pairlock.chain"); } catch {}
  const net = S.live.find((n) => n.key === want) || S.live[0] || S.networks[0];
  S.network = net;
  S.vault = net.vault || S.create2;
  S.deployed = S.live.length > 0;
  S.chainName = S.live.length === 1 ? S.live[0].name : S.live.length ? `${S.live.length} networks` : "any EVM chain";
  S.chainId = net.chainId;
  S.explorer = net.explorer ? net.explorer + "/address/" : "";
})();
