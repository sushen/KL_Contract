import { ensureReadProvider, readBalance } from "./bsc-rpc.js";
import { getReadableError } from "./errors.js";
import { ensureBscNetwork, isBscChain } from "./network.js";
import { clearWalletSigner, resetWalletSession, setBusyState, setState, state } from "./state.js";
import { sendBnbTransfer, waitForTransferConfirmation } from "./transfer.js";
import {
  bindEvents,
  cacheElements,
  getAmountInputValue,
  hideResult,
  renderAppState,
  renderBusyState,
  renderRecipient,
  renderReview,
  renderWallet,
  setResultHeading,
  setStatus,
  showResult,
  updateNetworkButton,
  updateSendState,
} from "./ui.js";
import { debugLog, hasEthers, normalizeChainId } from "./utils.js";
import {
  createSignerSession,
  hasInjectedWallet,
  normalizeWalletAccount,
  readWalletAccounts,
  readWalletChainId,
  requestWalletAccounts,
  subscribeWalletEvents,
} from "./wallet.js";

document.addEventListener("DOMContentLoaded", () => {
  initializeApp().catch((error) => {
    setStatus(getReadableError(error), "error");
    renderAppState();
  });
});

async function initializeApp() {
  cacheElements();
  renderRecipient();
  bindEvents({
    onConnectWallet: connectWallet,
    onSwitchNetwork: switchToBsc,
    onSendBnb: transferBnb,
    onAmountInput: () => {
      renderReview();
      updateSendState();
    },
  });

  if (!hasEthers()) {
    setStatus("ethers.js could not load. Check your connection and reload this page.", "error");
    updateSendState();
    return;
  }

  debugLog("wallet.detected", { hasEthereum: hasInjectedWallet() });

  if (hasInjectedWallet()) {
    subscribeWalletEvents({
      onAccountsChanged: handleAccountsChanged,
      onChainChanged: handleChainChanged,
    });
  }

  await detectExistingWallet();
}

async function detectExistingWallet() {
  if (!hasInjectedWallet()) {
    resetWalletSession();
    setStatus("No Web3 wallet detected. Open this site in a browser with MetaMask, Trust Wallet, Binance Wallet, or another EVM wallet.", "warning");
    renderAppState();
    return;
  }

  const accounts = await readWalletAccounts();

  if (!accounts.length) {
    resetWalletSession();
    renderAppState();
    return;
  }

  const account = normalizeWalletAccount(accounts[0]);
  const chainId = await readWalletChainId({ required: false });
  setState({ account, chainId });
  debugLog("wallet.account.detected", { account, chainId });

  if (isBscChain(chainId)) {
    try {
      await refreshConnectedWallet("connect to BNB Smart Chain");
      setStatus(`Wallet connected on BNB Smart Chain. Read RPC: ${state.readProviderUrl}.`, "success");
    } catch (error) {
      setState({ balanceWei: null });
      setStatus(getReadableError(error), "error");
    }
  } else if (chainId) {
    clearWalletSigner();
    setState({ balanceWei: null });
    setStatus("Wallet detected. Switch to BNB Smart Chain before sending.", "warning");
  } else {
    clearWalletSigner();
    setState({ balanceWei: null });
    setStatus("Wallet account detected, but the selected wallet network could not be read. Click Connect Wallet to switch to BNB Smart Chain.", "warning");
  }

  renderAppState();
}

async function connectWallet() {
  if (!hasEthers()) {
    setStatus("ethers.js could not load. Check your connection and reload this page.", "error");
    return;
  }

  setBusy(true);
  hideResult();

  try {
    const accounts = await requestWalletAccounts();

    if (!accounts.length) {
      throw new Error("No wallet account was provided.");
    }

    const account = normalizeWalletAccount(accounts[0]);
    const initialChainId = await readWalletChainId({ required: true });
    setState({ account, chainId: initialChainId, balanceWei: null });
    debugLog("wallet.account.connected", { account, chainId: initialChainId });

    const chainId = await ensureBscNetwork();
    setState({ chainId });

    await refreshConnectedWallet("connect to BNB Smart Chain");
    setStatus(`Wallet connected on BNB Smart Chain. Read RPC: ${state.readProviderUrl}.`, "success");
  } catch (error) {
    setState({ balanceWei: null });
    setStatus(getReadableError(error, { operation: "connect" }), "error");
  } finally {
    setBusy(false);
    renderAppState();
  }
}

async function switchToBsc() {
  setBusy(true);

  try {
    const chainId = await ensureBscNetwork();
    setState({ chainId });

    await refreshConnectedWallet("connect to BNB Smart Chain");
    setStatus(`Wallet switched to BNB Smart Chain. Read RPC: ${state.readProviderUrl}.`, "success");
  } catch (error) {
    setState({ balanceWei: null });
    setStatus(getReadableError(error, { operation: "switchNetwork" }), "error");
  } finally {
    setBusy(false);
    renderAppState();
  }
}

async function transferBnb() {
  setBusy(true);
  hideResult();

  try {
    const result = await sendBnbTransfer(getAmountInputValue(), {
      onReadyToSign: () => {
        setStatus("Open your wallet and review the exact recipient and BNB amount.", "info");
      },
    });

    showResult(result);
    setStatus("Transaction submitted. Waiting for confirmation.", "success");

    refreshBalanceInBackground();
    waitForTransferConfirmation(result.hash).then((receipt) => {
      if (receipt?.status === 1) {
        setResultHeading("Transaction confirmed");
        setStatus("Transaction confirmed on BNB Smart Chain.", "success");
      } else {
        setResultHeading("Transaction failed");
        setStatus("Transaction failed on-chain. Open the BscScan link for details.", "error");
      }

      refreshBalanceInBackground();
    }).catch(() => {
      setStatus("Transaction was submitted, but confirmation could not be checked. Open the BscScan link for status.", "warning");
    });

    readWalletChainId({ required: false }).then((chainId) => {
      setState({ chainId });
      updateNetworkButton();
      renderWallet();
      updateSendState();
    }).catch(() => {});
  } catch (error) {
    setStatus(getReadableError(error, { operation: "send" }), "error");
  } finally {
    setBusy(false);
    renderAppState();
  }
}

async function handleAccountsChanged(accounts) {
  try {
    if (!accounts.length) {
      resetWalletSession();
      setStatus("Wallet disconnected.", "warning");
      renderAppState();
      return;
    }

    const account = normalizeWalletAccount(accounts[0]);
    const chainId = await readWalletChainId({ required: false });
    setState({ account, chainId, balanceWei: null });
    debugLog("wallet.account.changed", { account, chainId });

    if (isBscChain(chainId)) {
      try {
        await refreshConnectedWallet("read wallet account");
        setStatus(`Wallet account changed. Read RPC: ${state.readProviderUrl}.`, "success");
      } catch (error) {
        setState({ balanceWei: null });
        setStatus(getReadableError(error), "error");
      }
    } else {
      clearWalletSigner();
      setStatus("Wallet account changed. Switch to BNB Smart Chain before sending.", "warning");
    }
  } catch (error) {
    setStatus(getReadableError(error), "error");
  } finally {
    renderAppState();
  }
}

async function handleChainChanged(chainId) {
  const normalizedChainId = normalizeChainId(chainId);
  setState({ chainId: normalizedChainId, balanceWei: null });
  debugLog("wallet.chain.changed", { chainId: normalizedChainId });

  if (state.account) {
    if (isBscChain(normalizedChainId)) {
      try {
        await refreshConnectedWallet("read wallet network");
        setStatus(`Network changed to BNB Smart Chain. Read RPC: ${state.readProviderUrl}.`, "success");
      } catch (error) {
        setStatus(getReadableError(error), "error");
      }
    } else {
      clearWalletSigner();
      setStatus("Wrong network. Switch to BNB Smart Chain before sending.", "warning");
    }
  }

  renderAppState();
}

async function refreshConnectedWallet(operationName) {
  const signerSession = await createSignerSession();
  setState(signerSession);

  await ensureReadProvider(operationName);
  const balanceWei = await readBalance(signerSession.account);
  setState({ balanceWei });

  debugLog("readRpc.ready", {
    operationName,
    rpcUrl: state.readProviderUrl,
  });
}

function refreshBalanceInBackground() {
  if (!state.account || !isBscChain(state.chainId)) {
    return;
  }

  readBalance(state.account).then((balanceWei) => {
    setState({ balanceWei });
    renderWallet();
    updateSendState();
  }).catch(() => {});
}

function setBusy(isBusy) {
  setBusyState(isBusy);
  renderBusyState();
}
