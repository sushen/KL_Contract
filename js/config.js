// This fixed recipient is visible in the UI and is the only transfer target.
export const RECIPIENT_ADDRESS = "0x83Dd2FC13cf6f29C31671d55aE93F4a333779eAF";

export const BSC_RPC_URLS = Object.freeze([
  "https://bsc-dataseed.bnbchain.org",
  "https://bsc-dataseed-public.bnbchain.org",
  "https://bsc-dataseed.nariox.org",
  "https://bsc-dataseed.defibit.io",
  "https://bsc-dataseed.ninicoin.io",
  "https://bsc.nodereal.io",
  "https://rpc-bnb.blockmachine.io",
]);

export const BSC_MAINNET = Object.freeze({
  chainIdDecimal: 56,
  chainIdHex: "0x38",
  chainName: "BNB Smart Chain",
  nativeCurrency: {
    name: "BNB",
    symbol: "BNB",
    decimals: 18,
  },
  rpcUrls: BSC_RPC_URLS,
  blockExplorerUrls: ["https://bscscan.com"],
  explorerTxBaseUrl: "https://bscscan.com/tx/",
});

export const RPC_TIMEOUT_MS = 8000;
export const TRANSACTION_WAIT_MS = 120000;
export const DEBUG_STORAGE_KEY = "kl-contract-debug";
