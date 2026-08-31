import { RPC_TIMEOUT_MS } from "./config.js";
import { appError, ERROR_CODES, getBaseErrorMessage, isUserRejectedRequest } from "./errors.js";
import { debugLog, getEthers, normalizeChainId, withTimeout } from "./utils.js";

export function hasInjectedWallet() {
  return Boolean(window.ethereum);
}

export function getInjectedWallet() {
  if (!window.ethereum) {
    throw appError(
      ERROR_CODES.WALLET_UNAVAILABLE,
      "No Web3 wallet detected. Open this site in a browser with MetaMask, Trust Wallet, Binance Wallet, or another EVM wallet.",
    );
  }

  return window.ethereum;
}

export async function readWalletAccounts(wallet = getInjectedWallet()) {
  const accounts = await wallet.request({ method: "eth_accounts" });
  return Array.isArray(accounts) ? accounts : [];
}

export async function requestWalletAccounts(wallet = getInjectedWallet()) {
  const accounts = await wallet.request({ method: "eth_requestAccounts" });
  return Array.isArray(accounts) ? accounts : [];
}

export async function readWalletChainId({ required = true, wallet = getInjectedWallet(), timeoutMs = RPC_TIMEOUT_MS } = {}) {
  try {
    const chainId = await withTimeout(
      wallet.request({ method: "eth_chainId" }),
      timeoutMs,
      "read selected wallet chain",
    );
    return normalizeChainId(chainId);
  } catch (error) {
    if (!required) {
      return null;
    }

    throw appError(
      ERROR_CODES.WALLET_CHAIN_UNAVAILABLE,
      `Wallet network check failed: ${getBaseErrorMessage(error)}`,
      error,
    );
  }
}

export function normalizeWalletAccount(account) {
  return getEthers().getAddress(account);
}

export function createBrowserProvider(wallet = getInjectedWallet()) {
  return new (getEthers().BrowserProvider)(wallet);
}

export async function getWalletSigner(walletProvider) {
  try {
    return await walletProvider.getSigner();
  } catch (error) {
    throw appError(
      ERROR_CODES.WALLET_ACCOUNT_UNAVAILABLE,
      `Wallet signer unavailable: ${getBaseErrorMessage(error)}`,
      error,
    );
  }
}

export async function createSignerSession(wallet = getInjectedWallet()) {
  const walletProvider = createBrowserProvider(wallet);
  const signer = await getWalletSigner(walletProvider);
  const account = normalizeWalletAccount(await signer.getAddress());

  debugLog("wallet.signer.ready", { account });

  return {
    account,
    walletProvider,
    signer,
  };
}

export async function sendWalletTransaction(signer, transactionRequest) {
  try {
    return await signer.sendTransaction(transactionRequest);
  } catch (error) {
    if (isUserRejectedRequest(error)) {
      throw error;
    }

    throw appError(
      ERROR_CODES.TRANSACTION_SUBMISSION_FAILED,
      `Transaction submission failed: ${getBaseErrorMessage(error)}`,
      error,
    );
  }
}

export function subscribeWalletEvents({ onAccountsChanged, onChainChanged }) {
  if (!hasInjectedWallet()) {
    return () => {};
  }

  const wallet = getInjectedWallet();
  const subscriptions = [];

  if (wallet.on && onAccountsChanged) {
    wallet.on("accountsChanged", onAccountsChanged);
    subscriptions.push(["accountsChanged", onAccountsChanged]);
  }

  if (wallet.on && onChainChanged) {
    wallet.on("chainChanged", onChainChanged);
    subscriptions.push(["chainChanged", onChainChanged]);
  }

  return () => {
    for (const [eventName, handler] of subscriptions) {
      if (wallet.removeListener) {
        wallet.removeListener(eventName, handler);
      } else if (wallet.off) {
        wallet.off(eventName, handler);
      }
    }
  };
}
