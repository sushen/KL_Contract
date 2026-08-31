import { BSC_MAINNET } from "./config.js";
import { isBscChain } from "./network.js";
import { isTransferConnectionReady, state } from "./state.js";
import { formatBnb, hasEthers } from "./utils.js";
import { getRecipientState, parseBnbAmount } from "./validation.js";

const elements = {};

export function cacheElements() {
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

export function bindEvents({ onConnectWallet, onSwitchNetwork, onSendBnb, onAmountInput }) {
  elements.connectButton.addEventListener("click", onConnectWallet);
  elements.switchNetworkButton.addEventListener("click", onSwitchNetwork);
  elements.sendButton.addEventListener("click", onSendBnb);
  elements.amountInput.addEventListener("input", onAmountInput);
}

export function getAmountInputValue() {
  return elements.amountInput.value;
}

export function renderAppState() {
  renderWallet();
  renderReview();
  updateNetworkButton();
  updateSendState();
}

export function renderRecipient() {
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

export function renderWallet() {
  const fullyConnected = isTransferConnectionReady();

  elements.walletAddress.textContent = state.account || "Not connected";
  elements.networkName.textContent = getNetworkLabel();
  elements.walletBalance.textContent = getBalanceLabel();
  elements.connectButton.textContent = fullyConnected ? "Wallet Connected" : state.account ? "Reconnect Wallet" : "Connect Wallet";
}

export function renderReview() {
  const recipient = getRecipientState();
  const amount = getReviewAmountText();

  elements.reviewFrom.textContent = state.account || "Not connected";
  elements.reviewTo.textContent = recipient.display;
  elements.reviewAmount.textContent = amount;
}

export function showResult(details) {
  elements.resultHeading.textContent = details.heading;
  elements.resultHash.textContent = details.hash;
  elements.resultFrom.textContent = details.from;
  elements.resultTo.textContent = details.to;
  elements.resultAmount.textContent = details.amount;
  elements.resultNetwork.textContent = details.network;
  elements.bscscanLink.href = `${BSC_MAINNET.explorerTxBaseUrl}${details.hash}`;
  elements.result.classList.remove("hidden");
}

export function hideResult() {
  elements.result.classList.add("hidden");
  elements.resultHash.textContent = "";
  elements.resultFrom.textContent = "";
  elements.resultTo.textContent = "";
  elements.resultAmount.textContent = "";
  elements.resultNetwork.textContent = "";
  elements.bscscanLink.href = "#";
}

export function renderBusyState() {
  elements.connectButton.disabled = state.busy;
  elements.switchNetworkButton.disabled = state.busy;
  updateSendState();
}

export function updateSendState() {
  const recipient = getRecipientState();
  let validAmount = false;

  if (hasEthers()) {
    try {
      parseBnbAmount(elements.amountInput.value);
      validAmount = true;
    } catch {
      validAmount = false;
    }
  }

  elements.sendButton.disabled = state.busy || !isTransferConnectionReady() || !recipient.valid || !validAmount;
}

export function updateNetworkButton() {
  if (state.account && !isBscChain(state.chainId)) {
    elements.switchNetworkButton.classList.remove("hidden");
  } else {
    elements.switchNetworkButton.classList.add("hidden");
  }
}

export function setStatus(message, type) {
  elements.statusMessage.textContent = message;
  elements.statusMessage.className = `status ${type}`;
}

export function setResultHeading(heading) {
  elements.resultHeading.textContent = heading;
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

function getNetworkLabel() {
  if (!state.chainId) {
    if (state.account) {
      return "Wallet network unavailable";
    }

    return "Not connected";
  }

  if (isBscChain(state.chainId)) {
    if (!state.readRpcAvailable) {
      return `${BSC_MAINNET.chainName} (${BSC_MAINNET.chainIdDecimal}) - read RPC unavailable`;
    }

    return `${BSC_MAINNET.chainName} (${BSC_MAINNET.chainIdDecimal})`;
  }

  return `Wrong network (${state.chainId})`;
}

function getBalanceLabel() {
  if (state.balanceWei != null) {
    return `${formatBnb(state.balanceWei)} BNB`;
  }

  if (state.account && isBscChain(state.chainId) && !state.readRpcAvailable) {
    return "Read RPC unavailable";
  }

  return "-";
}
