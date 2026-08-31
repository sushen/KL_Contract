// Replace this zero address with the fixed recipient wallet before deployment.
const RECIPIENT_ADDRESS = "0x0000000000000000000000000000000000000000";

const BSC_MAINNET = {
  chainIdDecimal: 56,
  chainIdHex: "0x38",
  chainName: "BNB Smart Chain",
  nativeCurrency: {
    name: "BNB",
    symbol: "BNB",
    decimals: 18,
  },
  rpcUrls: ["https://bsc-dataseed.bnbchain.org"],
  blockExplorerUrls: ["https://bscscan.com"],
  explorerTxBaseUrl: "https://bscscan.com/tx/",
};

const state = {
  account: null,
  balanceWei: null,
  chainId: null,
  provider: null,
  signer: null,
  busy: false,
};

const elements = {};

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  renderRecipient();
  bindEvents();

  if (!window.ethers) {
    setStatus("ethers.js could not load. Check your connection and reload this page.", "error");
    updateSendState();
    return;
  }

  detectExistingWallet().catch((error) => {
    setStatus(getReadableError(error), "error");
    updateSendState();
  });
});

function cacheElements() {
  elements.connectButton = document.querySelector("#connect-wallet");
  elements.switchNetworkButton = document.querySelector("#switch-network");
  elements.sendButton = document.querySelector("#send-bnb");
  elements.statusMessage = document.querySelector("#status-message");
  elements.walletAddress = document.querySelector("#wallet-address");
  elements.networkName = document.querySelector("#network-name");
  elements.walletBalance = document.querySelector("#wallet-balance");
  elements.recipientAddress = document.querySelector("#recipient-address");
  elements.recipientWarning = document.querySelector("#recipient-warning");
  elements.amountInput = document.querySelector("#amount-input");
  elements.reviewFrom = document.querySelector("#review-from");
  elements.reviewTo = document.querySelector("#review-to");
  elements.reviewAmount = document.querySelector("#review-amount");
  elements.result = document.querySelector("#transaction-result");
  elements.resultHeading = document.querySelector("#result-heading");
  elements.resultHash = document.querySelector("#result-hash");
  elements.resultFrom = document.querySelector("#result-from");
  elements.resultTo = document.querySelector("#result-to");
  elements.resultAmount = document.querySelector("#result-amount");
  elements.resultNetwork = document.querySelector("#result-network");
  elements.bscscanLink = document.querySelector("#bscscan-link");
}

function bindEvents() {
  elements.connectButton.addEventListener("click", connectWallet);
  elements.switchNetworkButton.addEventListener("click", switchToBsc);
  elements.sendButton.addEventListener("click", sendBnb);
  elements.amountInput.addEventListener("input", () => {
    renderReview();
    updateSendState();
  });

  if (window.ethereum?.on) {
    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);
  }
}

async function detectExistingWallet() {
  if (!window.ethereum) {
    setStatus("No Web3 wallet detected. Open this site in a browser with MetaMask, Trust Wallet, Binance Wallet, or another EVM wallet.", "warning");
    renderWallet();
    return;
  }

  const accounts = await window.ethereum.request({ method: "eth_accounts" });
  const chainId = await window.ethereum.request({ method: "eth_chainId" });
  state.chainId = normalizeChainId(chainId);

  if (accounts.length > 0) {
    state.account = window.ethers.getAddress(accounts[0]);
    await rebuildEthersProvider();
    await refreshBalance();
    setStatus(isOnBsc() ? "Wallet connected on BNB Smart Chain." : "Wallet connected. Switch to BNB Smart Chain before sending.", isOnBsc() ? "success" : "warning");
  }

  renderWallet();
  renderReview();
  updateNetworkButton();
  updateSendState();
}

async function connectWallet() {
  if (!window.ethers) {
    setStatus("ethers.js could not load. Check your connection and reload this page.", "error");
    return;
  }

  setBusy(true);
  hideResult();

  try {
    const wallet = getInjectedWallet();
    const accounts = await wallet.request({ method: "eth_requestAccounts" });

    if (!accounts.length) {
      throw new Error("No wallet account was provided.");
    }

    state.account = window.ethers.getAddress(accounts[0]);
    await ensureBscNetwork();
    await rebuildEthersProvider();
    await refreshBalance();
    setStatus("Wallet connected on BNB Smart Chain.", "success");
  } catch (error) {
    setStatus(getReadableError(error), "error");
  } finally {
    setBusy(false);
    renderWallet();
    renderReview();
    updateNetworkButton();
    updateSendState();
  }
}

async function switchToBsc() {
  setBusy(true);

  try {
    await ensureBscNetwork();
    await rebuildEthersProvider();
    await refreshBalance();
    setStatus("Wallet switched to BNB Smart Chain.", "success");
  } catch (error) {
    setStatus(getReadableError(error), "error");
  } finally {
    setBusy(false);
    renderWallet();
    renderReview();
    updateNetworkButton();
    updateSendState();
  }
}

async function sendBnb() {
  setBusy(true);
  hideResult();

  try {
    const wallet = getInjectedWallet();
    const recipient = getValidRecipientAddress();
    await ensureBscNetwork();
    await rebuildEthersProvider();

    const signerAddress = window.ethers.getAddress(await state.signer.getAddress());
    state.account = signerAddress;

    const valueWei = parseBnbAmount(elements.amountInput.value);
    const balanceWei = await state.provider.getBalance(state.account);
    const transferCostWei = await estimateTransferCost(recipient, valueWei);
    const totalRequiredWei = valueWei + transferCostWei;

    if (balanceWei < totalRequiredWei) {
      throw new Error(`Insufficient BNB balance. Available: ${formatBnb(balanceWei)} BNB. Required with estimated gas: ${formatBnb(totalRequiredWei)} BNB.`);
    }

    setStatus("Open your wallet and review the exact recipient and BNB amount.", "info");

    const transaction = await state.signer.sendTransaction({
      to: recipient,
      value: valueWei,
    });

    const amountBnb = window.ethers.formatEther(valueWei);
    showResult({
      heading: "Transaction submitted",
      hash: transaction.hash,
      from: state.account,
      to: recipient,
      amount: `${amountBnb} BNB`,
      network: BSC_MAINNET.chainName,
    });
    setStatus("Transaction submitted. Waiting for confirmation.", "success");
    refreshBalance().then(renderWallet).catch(() => {});

    transaction.wait().then((receipt) => {
      if (receipt?.status === 1) {
        elements.resultHeading.textContent = "Transaction confirmed";
        setStatus("Transaction confirmed on BNB Smart Chain.", "success");
      } else {
        elements.resultHeading.textContent = "Transaction failed";
        setStatus("Transaction failed on-chain. Open the BscScan link for details.", "error");
      }
      refreshBalance().then(renderWallet).catch(() => {});
    }).catch(() => {
      setStatus("Transaction was submitted, but confirmation could not be checked. Open the BscScan link for status.", "warning");
    });

    wallet.request({ method: "eth_chainId" }).then((chainId) => {
      state.chainId = normalizeChainId(chainId);
      updateNetworkButton();
    }).catch(() => {});
  } catch (error) {
    setStatus(getReadableError(error), "error");
  } finally {
    setBusy(false);
    renderWallet();
    renderReview();
    updateNetworkButton();
    updateSendState();
  }
}

async function ensureBscNetwork() {
  const wallet = getInjectedWallet();
  const currentChainId = normalizeChainId(await wallet.request({ method: "eth_chainId" }));
  state.chainId = currentChainId;

  if (currentChainId === BSC_MAINNET.chainIdHex) {
    return;
  }

  try {
    await wallet.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: BSC_MAINNET.chainIdHex }],
    });
  } catch (error) {
    if (isMissingChainError(error)) {
      await wallet.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: BSC_MAINNET.chainIdHex,
          chainName: BSC_MAINNET.chainName,
          nativeCurrency: BSC_MAINNET.nativeCurrency,
          rpcUrls: BSC_MAINNET.rpcUrls,
          blockExplorerUrls: BSC_MAINNET.blockExplorerUrls,
        }],
      });
    } else {
      throw error;
    }
  }

  const updatedChainId = normalizeChainId(await wallet.request({ method: "eth_chainId" }));
  state.chainId = updatedChainId;

  if (updatedChainId !== BSC_MAINNET.chainIdHex) {
    throw new Error(`Wrong network. Please switch to ${BSC_MAINNET.chainName} with chain ID ${BSC_MAINNET.chainIdDecimal}.`);
  }
}

async function rebuildEthersProvider() {
  const wallet = getInjectedWallet();
  state.provider = new window.ethers.BrowserProvider(wallet);
  state.signer = await state.provider.getSigner();
}

async function refreshBalance() {
  if (!state.provider || !state.account || !isOnBsc()) {
    state.balanceWei = null;
    return;
  }

  state.balanceWei = await state.provider.getBalance(state.account);
}

async function estimateTransferCost(recipient, valueWei) {
  let gasLimit = 21000n;

  try {
    gasLimit = await state.provider.estimateGas({
      from: state.account,
      to: recipient,
      value: valueWei,
    });
  } catch {
    gasLimit = 21000n;
  }

  let feeData;
  let gasPriceWei;

  try {
    feeData = await state.provider.getFeeData();
    gasPriceWei = feeData.gasPrice ?? feeData.maxFeePerGas;
  } catch {
    gasPriceWei = null;
  }

  if (gasPriceWei == null) {
    const gasPriceHex = await state.provider.send("eth_gasPrice", []);
    gasPriceWei = BigInt(gasPriceHex);
  }

  return (gasLimit * gasPriceWei * 110n) / 100n;
}

function getInjectedWallet() {
  if (!window.ethereum) {
    throw new Error("No Web3 wallet detected. Open this site in a browser with MetaMask, Trust Wallet, Binance Wallet, or another EVM wallet.");
  }

  return window.ethereum;
}

function getRecipientState() {
  const rawAddress = RECIPIENT_ADDRESS.trim();

  if (!window.ethers) {
    return {
      valid: false,
      display: rawAddress || "Not configured",
      error: "ethers.js is required to validate the recipient address.",
    };
  }

  if (!rawAddress) {
    return {
      valid: false,
      display: "Not configured",
      error: "Set RECIPIENT_ADDRESS in app.js before sending.",
    };
  }

  if (!window.ethers.isAddress(rawAddress)) {
    return {
      valid: false,
      display: rawAddress,
      error: "The configured recipient address is not a valid EVM address.",
    };
  }

  const normalizedAddress = window.ethers.getAddress(rawAddress);

  if (normalizedAddress === window.ethers.ZeroAddress) {
    return {
      valid: false,
      display: normalizedAddress,
      error: "Set RECIPIENT_ADDRESS in app.js to the fixed recipient wallet before sending.",
    };
  }

  return {
    valid: true,
    display: normalizedAddress,
    address: normalizedAddress,
    error: "",
  };
}

function getValidRecipientAddress() {
  const recipient = getRecipientState();

  if (!recipient.valid) {
    throw new Error(recipient.error);
  }

  return recipient.address;
}

function parseBnbAmount(rawAmount) {
  const amount = rawAmount.trim();

  if (!amount) {
    throw new Error("Enter a BNB amount.");
  }

  if (!/^(?:\d+|\d+\.\d+|\.\d+)$/.test(amount)) {
    throw new Error("Enter a valid BNB amount using numbers and a decimal point only.");
  }

  const normalizedAmount = amount.startsWith(".") ? `0${amount}` : amount;
  const valueWei = window.ethers.parseEther(normalizedAmount);

  if (valueWei <= 0n) {
    throw new Error("Amount must be greater than 0 BNB.");
  }

  return valueWei;
}

function renderRecipient() {
  const recipient = getRecipientState();
  elements.recipientAddress.textContent = recipient.display;
  elements.reviewTo.textContent = recipient.display;

  if (recipient.valid) {
    elements.recipientWarning.classList.add("hidden");
    elements.recipientWarning.textContent = "";
  } else {
    elements.recipientWarning.classList.remove("hidden");
    elements.recipientWarning.textContent = recipient.error;
  }
}

function renderWallet() {
  elements.walletAddress.textContent = state.account || "Not connected";
  elements.networkName.textContent = getNetworkLabel();
  elements.walletBalance.textContent = state.balanceWei == null ? "-" : `${formatBnb(state.balanceWei)} BNB`;
  elements.connectButton.textContent = state.account ? "Wallet Connected" : "Connect Wallet";
}

function renderReview() {
  const recipient = getRecipientState();
  const amount = getReviewAmountText();

  elements.reviewFrom.textContent = state.account || "Not connected";
  elements.reviewTo.textContent = recipient.display;
  elements.reviewAmount.textContent = amount;
}

function getReviewAmountText() {
  const rawAmount = elements.amountInput.value.trim();

  if (!rawAmount) {
    return "0 BNB";
  }

  try {
    const valueWei = parseBnbAmount(rawAmount);
    return `${window.ethers.formatEther(valueWei)} BNB`;
  } catch {
    return `${rawAmount} BNB`;
  }
}

function showResult(details) {
  elements.resultHeading.textContent = details.heading;
  elements.resultHash.textContent = details.hash;
  elements.resultFrom.textContent = details.from;
  elements.resultTo.textContent = details.to;
  elements.resultAmount.textContent = details.amount;
  elements.resultNetwork.textContent = details.network;
  elements.bscscanLink.href = `${BSC_MAINNET.explorerTxBaseUrl}${details.hash}`;
  elements.result.classList.remove("hidden");
}

function hideResult() {
  elements.result.classList.add("hidden");
  elements.resultHash.textContent = "";
  elements.resultFrom.textContent = "";
  elements.resultTo.textContent = "";
  elements.resultAmount.textContent = "";
  elements.resultNetwork.textContent = "";
  elements.bscscanLink.href = "#";
}

function setBusy(isBusy) {
  state.busy = isBusy;
  elements.connectButton.disabled = isBusy;
  elements.switchNetworkButton.disabled = isBusy;
  updateSendState();
}

function updateSendState() {
  const recipient = getRecipientState();
  let validAmount = false;

  if (window.ethers) {
    try {
      parseBnbAmount(elements.amountInput.value);
      validAmount = true;
    } catch {
      validAmount = false;
    }
  }

  elements.sendButton.disabled = state.busy || !state.account || !isOnBsc() || !recipient.valid || !validAmount;
}

function updateNetworkButton() {
  if (state.account && !isOnBsc()) {
    elements.switchNetworkButton.classList.remove("hidden");
  } else {
    elements.switchNetworkButton.classList.add("hidden");
  }
}

function setStatus(message, type) {
  elements.statusMessage.textContent = message;
  elements.statusMessage.className = `status ${type}`;
}

async function handleAccountsChanged(accounts) {
  if (!accounts.length) {
    state.account = null;
    state.balanceWei = null;
    state.provider = null;
    state.signer = null;
    setStatus("Wallet disconnected.", "warning");
  } else {
    state.account = window.ethers.getAddress(accounts[0]);
    await rebuildEthersProvider().catch(() => {});
    await refreshBalance().catch(() => {});
    setStatus(isOnBsc() ? "Wallet account changed." : "Wallet account changed. Switch to BNB Smart Chain before sending.", isOnBsc() ? "success" : "warning");
  }

  renderWallet();
  renderReview();
  updateNetworkButton();
  updateSendState();
}

async function handleChainChanged(chainId) {
  state.chainId = normalizeChainId(chainId);
  await rebuildEthersProvider().catch(() => {});
  await refreshBalance().catch(() => {});

  if (state.account) {
    setStatus(isOnBsc() ? "Network changed to BNB Smart Chain." : "Wrong network. Switch to BNB Smart Chain before sending.", isOnBsc() ? "success" : "warning");
  }

  renderWallet();
  renderReview();
  updateNetworkButton();
  updateSendState();
}

function normalizeChainId(chainId) {
  if (typeof chainId === "number") {
    return `0x${chainId.toString(16)}`;
  }

  return String(chainId).toLowerCase();
}

function isOnBsc() {
  return state.chainId === BSC_MAINNET.chainIdHex;
}

function getNetworkLabel() {
  if (!state.chainId) {
    return "Not connected";
  }

  if (isOnBsc()) {
    return `${BSC_MAINNET.chainName} (${BSC_MAINNET.chainIdDecimal})`;
  }

  return `Wrong network (${state.chainId})`;
}

function formatBnb(valueWei) {
  const formatted = window.ethers.formatEther(valueWei);
  const [whole, fractional = ""] = formatted.split(".");
  const compactFraction = fractional.slice(0, 6).replace(/0+$/, "");
  return compactFraction ? `${whole}.${compactFraction}` : whole;
}

function isMissingChainError(error) {
  const code = error?.code ?? error?.data?.originalError?.code;
  const message = String(error?.message || "").toLowerCase();
  return code === 4902 || message.includes("unrecognized chain") || message.includes("not added");
}

function getReadableError(error) {
  const code = error?.code ?? error?.info?.error?.code ?? error?.error?.code;
  const message = String(error?.shortMessage || error?.reason || error?.message || "Something went wrong.");
  const lowerMessage = message.toLowerCase();

  if (code === 4001 || code === "ACTION_REJECTED" || lowerMessage.includes("user rejected") || lowerMessage.includes("action rejected")) {
    return "Request rejected in wallet. No BNB was sent.";
  }

  if (lowerMessage.includes("insufficient funds")) {
    return "Insufficient BNB balance to cover the amount and gas.";
  }

  if (lowerMessage.includes("chain") || lowerMessage.includes("network")) {
    return `${message} Required network: ${BSC_MAINNET.chainName} (chain ID ${BSC_MAINNET.chainIdDecimal}).`;
  }

  return message;
}
