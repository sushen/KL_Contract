// This fixed recipient is visible in the UI and is the only transfer target.
const RECIPIENT_ADDRESS = "0x83Dd2FC13cf6f29C31671d55aE93F4a333779eAF";

const BSC_RPC_URLS = [
  "https://bsc-dataseed.bnbchain.org",
  "https://bsc-dataseed-public.bnbchain.org",
  "https://bsc-dataseed.nariox.org",
  "https://bsc-dataseed.defibit.io",
  "https://bsc-dataseed.ninicoin.io",
  "https://bsc.nodereal.io",
  "https://rpc-bnb.blockmachine.io",
];

const BSC_MAINNET = {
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
};

const RPC_TIMEOUT_MS = 8000;
const TRANSACTION_WAIT_MS = 120000;

const state = {
  account: null,
  balanceWei: null,
  chainId: null,
  readProvider: null,
  readProviderUrl: null,
  readRpcAvailable: false,
  walletProvider: null,
  walletRpcAvailable: false,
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
  elements.sendButton.addEventListener("click", transferBnb);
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

  let accounts;

  try {
    accounts = await getInjectedWallet().request({ method: "eth_accounts" });
  } catch (error) {
    if (!isRpcConnectionError(error)) {
      throw error;
    }

    setStatus("Wallet detected, but its selected network RPC is unavailable. Click Connect Wallet to switch to BNB Smart Chain.", "warning");
    renderWallet();
    renderReview();
    updateNetworkButton();
    updateSendState();
    return;
  }

  if (!accounts.length) {
    state.account = null;
    state.chainId = null;
    state.balanceWei = null;
    state.walletProvider = null;
    state.walletRpcAvailable = false;
    state.signer = null;
    renderWallet();
    renderReview();
    updateNetworkButton();
    updateSendState();
    return;
  }

  state.account = window.ethers.getAddress(accounts[0]);
  const chainId = await readWalletChainId({ required: false });

  if (!chainId) {
    setStatus("Wallet account detected, but the selected wallet network RPC is unavailable. Click Connect Wallet to switch to BNB Smart Chain.", "warning");
    renderWallet();
    renderReview();
    updateNetworkButton();
    updateSendState();
    return;
  }

  if (isOnBsc()) {
    try {
      await ensureReadProvider("connect to BNB Smart Chain");
      await ensureWalletRpcAvailable({ tryReconfigure: false });
      await rebuildWalletProvider();
      await refreshBalance();
      setStatus(`Wallet connected on BNB Smart Chain. Read RPC: ${state.readProviderUrl}.`, "success");
    } catch (error) {
      state.balanceWei = null;
      setStatus(getReadableError(error), "error");
    }
  } else {
    setStatus("Wallet detected. Switch to BNB Smart Chain before sending.", "warning");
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
    const accounts = await requestWalletAccounts(wallet);

    if (!accounts.length) {
      throw new Error("No wallet account was provided.");
    }

    state.account = window.ethers.getAddress(accounts[0]);
    await readWalletChainId({ required: false });
    await ensureReadProvider("connect to BNB Smart Chain");
    await ensureBscNetwork();
    await ensureWalletRpcAvailable({ tryReconfigure: true });
    await rebuildWalletProvider();
    await refreshBalance();
    setStatus(`Wallet connected on BNB Smart Chain. Read RPC: ${state.readProviderUrl}.`, "success");
  } catch (error) {
    state.balanceWei = null;
    setStatus(getReadableError(error), "error");
  } finally {
    setBusy(false);
    renderWallet();
    renderReview();
    updateNetworkButton();
    updateSendState();
  }
}

async function requestWalletAccounts(wallet) {
  try {
    return await wallet.request({ method: "eth_requestAccounts" });
  } catch (error) {
    if (isUserRejectedRequest(error) || !isRpcConnectionError(error)) {
      throw error;
    }

    await ensureReadProvider("connect to BNB Smart Chain");

    try {
      await switchWalletToBsc();
      return await wallet.request({ method: "eth_requestAccounts" });
    } catch (retryError) {
      if (isUserRejectedRequest(retryError)) {
        throw retryError;
      }

      if (isRpcConnectionError(retryError)) {
        throw new Error(formatWalletRpcSetupMessage(retryError));
      }

      throw retryError;
    }
  }
}

async function switchToBsc() {
  setBusy(true);

  try {
    await readWalletChainId({ required: false });
    await ensureReadProvider("connect to BNB Smart Chain");
    await ensureBscNetwork();
    await ensureWalletRpcAvailable({ tryReconfigure: true });
    await rebuildWalletProvider();
    await refreshBalance();
    setStatus(`Wallet switched to BNB Smart Chain. Read RPC: ${state.readProviderUrl}.`, "success");
  } catch (error) {
    state.balanceWei = null;
    setStatus(getReadableError(error), "error");
  } finally {
    setBusy(false);
    renderWallet();
    renderReview();
    updateNetworkButton();
    updateSendState();
  }
}

async function transferBnb() {
  setBusy(true);
  hideResult();

  try {
    const recipient = getValidRecipientAddress();
    const valueWei = parseBnbAmount(elements.amountInput.value);

    if (!state.account) {
      throw new Error("Connect your wallet before transferring BNB.");
    }

    await readWalletChainId({ required: false });
    await ensureReadProvider("prepare BNB transfer");
    await ensureBscNetwork();
    await ensureWalletRpcAvailable({ tryReconfigure: true });
    await rebuildWalletProvider();

    const signerAddress = window.ethers.getAddress(await state.signer.getAddress());
    state.account = signerAddress;

    const balanceWei = await readFromBsc("read wallet balance", (provider) => provider.getBalance(state.account));
    state.balanceWei = balanceWei;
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

    waitForConfirmation(transaction.hash).then((receipt) => {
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

    readWalletChainId({ required: false }).then((chainId) => {
      state.chainId = chainId;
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
  const currentChainId = await readWalletChainId({ required: false });

  if (currentChainId === BSC_MAINNET.chainIdHex) {
    return;
  }

  await switchWalletToBsc();

  const updatedChainId = await readWalletChainId({ required: true });

  if (updatedChainId !== BSC_MAINNET.chainIdHex) {
    throw new Error(`Wrong network. Please switch to ${BSC_MAINNET.chainName} with chain ID ${BSC_MAINNET.chainIdDecimal}.`);
  }
}

async function switchWalletToBsc() {
  const wallet = getInjectedWallet();

  try {
    await wallet.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: BSC_MAINNET.chainIdHex }],
    });
    return;
  } catch (switchError) {
    if (isUserRejectedRequest(switchError)) {
      throw switchError;
    }

    if (!isMissingChainError(switchError) && !isRpcConnectionError(switchError)) {
      throw switchError;
    }

    try {
      await repairWalletBscRpc();
    } catch (repairError) {
      if (isUserRejectedRequest(repairError)) {
        throw repairError;
      }

      throw new Error(formatWalletRpcSetupMessage(repairError));
    }
  }
}

async function rebuildWalletProvider() {
  const wallet = getInjectedWallet();
  state.walletProvider = new window.ethers.BrowserProvider(wallet);

  try {
    state.signer = await state.walletProvider.getSigner();
  } catch (error) {
    state.signer = null;
    throw new Error(formatWalletRpcSetupMessage(error));
  }
}

async function readWalletChainId({ required }) {
  try {
    const chainId = await withTimeout(
      getInjectedWallet().request({ method: "eth_chainId" }),
      RPC_TIMEOUT_MS,
      "read selected wallet chain",
    );
    state.chainId = normalizeChainId(chainId);
    return state.chainId;
  } catch (error) {
    state.chainId = null;
    state.walletRpcAvailable = false;
    state.signer = null;

    if (required) {
      throw new Error(formatWalletChainReadMessage(error));
    }

    return null;
  }
}

async function refreshBalance() {
  if (!state.account || !isOnBsc()) {
    state.balanceWei = null;
    return;
  }

  state.balanceWei = await readFromBsc("read wallet balance", (provider) => provider.getBalance(state.account));
}

async function estimateTransferCost(recipient, valueWei) {
  let gasLimit = 21000n;

  try {
    gasLimit = await readFromBsc("estimate transfer gas", (provider) => provider.estimateGas({
      from: state.account,
      to: recipient,
      value: valueWei,
    }));
  } catch {
    gasLimit = 21000n;
  }

  let feeData;
  let gasPriceWei;

  try {
    feeData = await readFromBsc("read gas fee data", (provider) => provider.getFeeData());
    gasPriceWei = feeData.gasPrice ?? feeData.maxFeePerGas;
  } catch {
    gasPriceWei = null;
  }

  if (gasPriceWei == null) {
    const gasPriceHex = await readFromBsc("read gas price", (provider) => provider.send("eth_gasPrice", []));
    gasPriceWei = BigInt(gasPriceHex);
  }

  return (gasLimit * gasPriceWei * 110n) / 100n;
}

async function waitForConfirmation(transactionHash) {
  return readFromBsc(
    "check transaction confirmation",
    (provider) => provider.waitForTransaction(transactionHash, 1, TRANSACTION_WAIT_MS),
    TRANSACTION_WAIT_MS + 5000,
  );
}

async function ensureReadProvider(operationName) {
  await readFromBsc(operationName, (provider) => provider.getBlockNumber());
  return state.readProvider;
}

async function readFromBsc(operationName, readOperation, timeoutMs = RPC_TIMEOUT_MS) {
  const errors = [];

  for (const rpcUrl of getOrderedRpcUrls()) {
    let provider = null;
    let isActiveProvider = false;

    try {
      await probeBscRpc(rpcUrl);
      isActiveProvider = state.readProviderUrl === rpcUrl && state.readProvider != null;
      provider = isActiveProvider ? state.readProvider : createReadProvider(rpcUrl);

      const result = await withTimeout(
        Promise.resolve(readOperation(provider, rpcUrl)),
        timeoutMs,
        `${operationName} via ${rpcUrl}`,
      );

      setReadProvider(provider, rpcUrl);
      return result;
    } catch (error) {
      if (!isActiveProvider && provider?.destroy) {
        provider.destroy();
      }
      errors.push(`${rpcUrl}: ${getBaseErrorMessage(error)}`);
    }
  }

  clearReadProvider();
  throw new Error(formatRpcUnavailableMessage(operationName, errors));
}

async function probeBscRpc(rpcUrl) {
  const response = await withTimeout(fetch(rpcUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "eth_chainId",
      params: [],
    }),
  }), RPC_TIMEOUT_MS, `probe ${rpcUrl}`);

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = await response.json();

  if (data.error) {
    throw new Error(data.error.message || "RPC returned an error.");
  }

  const chainId = normalizeChainId(data.result);

  if (chainId !== BSC_MAINNET.chainIdHex) {
    throw new Error(`returned chain ${chainId}, expected ${BSC_MAINNET.chainIdHex}`);
  }
}

function createReadProvider(rpcUrl) {
  return new window.ethers.JsonRpcProvider(
    rpcUrl,
    {
      chainId: BSC_MAINNET.chainIdDecimal,
      name: "bnb",
    },
    {
      staticNetwork: true,
    },
  );
}

function setReadProvider(provider, rpcUrl) {
  if (state.readProvider && state.readProvider !== provider && state.readProvider.destroy) {
    state.readProvider.destroy();
  }

  state.readProvider = provider;
  state.readProviderUrl = rpcUrl;
  state.readRpcAvailable = true;
}

function clearReadProvider() {
  if (state.readProvider?.destroy) {
    state.readProvider.destroy();
  }

  state.readProvider = null;
  state.readProviderUrl = null;
  state.readRpcAvailable = false;
}

async function ensureWalletRpcAvailable({ tryReconfigure }) {
  try {
    await readWalletBlockNumber();
    state.walletRpcAvailable = true;
    return;
  } catch (initialError) {
    state.walletRpcAvailable = false;

    if (!tryReconfigure) {
      throw new Error(formatWalletRpcSetupMessage(initialError));
    }

    await repairWalletBscRpc();
  }
}

async function repairWalletBscRpc() {
  const wallet = getInjectedWallet();
  const errors = [];

  for (const rpcUrl of getOrderedRpcUrls()) {
    try {
      await addOrUpdateBscNetwork(rpcUrl);
      await wallet.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: BSC_MAINNET.chainIdHex }],
      });
      await readWalletBlockNumber();
      state.walletRpcAvailable = true;
      return rpcUrl;
    } catch (error) {
      state.walletRpcAvailable = false;

      if (isUserRejectedRequest(error)) {
        throw error;
      }

      errors.push(`${rpcUrl}: ${getBaseErrorMessage(error)}`);
    }
  }

  throw new Error(formatWalletRpcSetupMessage(new Error(formatWalletRpcRepairErrors(errors))));
}

async function readWalletBlockNumber() {
  const blockNumber = await withTimeout(
    getInjectedWallet().request({ method: "eth_blockNumber" }),
    RPC_TIMEOUT_MS,
    "read block number through wallet provider",
  );

  if (!blockNumber) {
    throw new Error("wallet returned an empty block number");
  }

  return blockNumber;
}

async function addOrUpdateBscNetwork(preferredRpcUrl = state.readProviderUrl || BSC_RPC_URLS[0]) {
  await getInjectedWallet().request({
    method: "wallet_addEthereumChain",
    params: [{
      chainId: BSC_MAINNET.chainIdHex,
      chainName: BSC_MAINNET.chainName,
      nativeCurrency: BSC_MAINNET.nativeCurrency,
      rpcUrls: getOrderedRpcUrls(preferredRpcUrl),
      blockExplorerUrls: BSC_MAINNET.blockExplorerUrls,
    }],
  });
}

function getOrderedRpcUrls(preferredRpcUrl = state.readProviderUrl) {
  const rpcUrls = [preferredRpcUrl, ...BSC_RPC_URLS].filter(Boolean);
  return [...new Set(rpcUrls)];
}

function formatWalletRpcRepairErrors(errors) {
  const visibleErrors = errors.slice(0, 3).join(" | ");
  const remainingCount = errors.length - 3;
  const suffix = remainingCount > 0 ? ` | ${remainingCount} more endpoint(s) failed` : "";
  return `Tried ${errors.length} wallet RPC configuration(s): ${visibleErrors}${suffix}`;
}

function withTimeout(promise, timeoutMs, label) {
  let timeoutId;

  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timeoutId);
  });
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

  if (BigInt(normalizedAddress) === 0n) {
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
  const fullyConnected = isTransferConnectionReady();

  elements.walletAddress.textContent = state.account || "Not connected";
  elements.networkName.textContent = getNetworkLabel();
  elements.walletBalance.textContent = getBalanceLabel();
  elements.connectButton.textContent = fullyConnected ? "Wallet Connected" : state.account ? "Reconnect Wallet" : "Connect Wallet";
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

  elements.sendButton.disabled = state.busy || !isTransferConnectionReady() || !recipient.valid || !validAmount;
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
    state.walletProvider = null;
    state.walletRpcAvailable = false;
    state.signer = null;
    setStatus("Wallet disconnected.", "warning");
  } else {
    state.account = window.ethers.getAddress(accounts[0]);
    await readWalletChainId({ required: false });

    if (isOnBsc()) {
      try {
        await ensureReadProvider("read wallet account");
        await ensureWalletRpcAvailable({ tryReconfigure: false });
        await rebuildWalletProvider();
        await refreshBalance();
        setStatus(`Wallet account changed. Read RPC: ${state.readProviderUrl}.`, "success");
      } catch (error) {
        state.balanceWei = null;
        setStatus(getReadableError(error), "error");
      }
    } else {
      state.balanceWei = null;
      state.walletRpcAvailable = false;
      setStatus("Wallet account changed. Switch to BNB Smart Chain before sending.", "warning");
    }
  }

  renderWallet();
  renderReview();
  updateNetworkButton();
  updateSendState();
}

async function handleChainChanged(chainId) {
  state.chainId = normalizeChainId(chainId);
  state.balanceWei = null;
  state.walletRpcAvailable = false;

  if (state.account) {
    if (isOnBsc()) {
      try {
        await ensureReadProvider("read wallet network");
        await ensureWalletRpcAvailable({ tryReconfigure: false });
        await rebuildWalletProvider();
        await refreshBalance();
        setStatus(`Network changed to BNB Smart Chain. Read RPC: ${state.readProviderUrl}.`, "success");
      } catch (error) {
        setStatus(getReadableError(error), "error");
      }
    } else {
      setStatus("Wrong network. Switch to BNB Smart Chain before sending.", "warning");
    }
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
    if (state.account) {
      return "Wallet network unavailable";
    }

    return "Not connected";
  }

  if (isOnBsc()) {
    if (!state.readRpcAvailable) {
      return `${BSC_MAINNET.chainName} (${BSC_MAINNET.chainIdDecimal}) - read RPC unavailable`;
    }

    if (!state.walletRpcAvailable) {
      return `${BSC_MAINNET.chainName} (${BSC_MAINNET.chainIdDecimal}) - wallet RPC unavailable`;
    }

    return `${BSC_MAINNET.chainName} (${BSC_MAINNET.chainIdDecimal})`;
  }

  return `Wrong network (${state.chainId})`;
}

function getBalanceLabel() {
  if (state.balanceWei != null) {
    return `${formatBnb(state.balanceWei)} BNB`;
  }

  if (state.account && isOnBsc() && !state.readRpcAvailable) {
    return "Read RPC unavailable";
  }

  if (state.account && isOnBsc() && !state.walletRpcAvailable) {
    return "Wallet RPC unavailable";
  }

  return "-";
}

function isTransferConnectionReady() {
  return Boolean(
    state.account
    && isOnBsc()
    && state.signer
    && state.readRpcAvailable
    && state.walletRpcAvailable
    && state.balanceWei != null,
  );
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

function isUserRejectedRequest(error) {
  const code = error?.code ?? error?.info?.error?.code ?? error?.error?.code;
  const message = String(error?.shortMessage || error?.reason || error?.message || "").toLowerCase();
  return code === 4001 || code === "ACTION_REJECTED" || message.includes("user rejected") || message.includes("action rejected");
}

function isRpcConnectionError(error) {
  const message = String(error?.shortMessage || error?.reason || error?.message || error || "").toLowerCase();
  return message.includes("rpc")
    || message.includes("failed to fetch")
    || message.includes("network error")
    || message.includes("could not connect")
    || message.includes("connection refused")
    || message.includes("timeout");
}

function formatWalletRpcSetupMessage(error) {
  const cause = getBaseErrorMessage(error);

  if (isWalletRpcSetupMessage(cause)) {
    return cause;
  }

  const rpcUrl = state.readProviderUrl || BSC_RPC_URLS[0];
  return `Wallet provider RPC unavailable on ${BSC_MAINNET.chainName}. The page can read BSC through ${rpcUrl}, but your wallet could not connect to its BSC RPC: ${cause}. In your wallet network settings, update BNB Smart Chain RPC URL to ${rpcUrl}, or remove BNB Smart Chain and connect again so this site can add it.`;
}

function formatWalletChainReadMessage(error) {
  return `Wallet network check failed before ${BSC_MAINNET.chainName} could be confirmed: ${getBaseErrorMessage(error)}. Approve the ${BSC_MAINNET.chainName} switch in your wallet, or update the wallet RPC URL to ${state.readProviderUrl || BSC_RPC_URLS[0]}.`;
}

function getReadableError(error) {
  const message = String(error?.shortMessage || error?.reason || error?.message || "Something went wrong.");
  const lowerMessage = message.toLowerCase();

  if (isUserRejectedRequest(error)) {
    return "Request rejected in wallet. No BNB was sent.";
  }

  if (lowerMessage.includes("insufficient funds")) {
    return "Insufficient BNB balance to cover the amount and gas.";
  }

  if (isWalletRpcSetupMessage(message)) {
    return getBaseErrorMessage(error);
  }

  if (isGenericWalletRpcServerError(error)) {
    return formatWalletRpcSetupMessage(error);
  }

  if (lowerMessage.includes("rpc")) {
    return message;
  }

  if (lowerMessage.includes("chain") || lowerMessage.includes("network")) {
    return `${message} Required network: ${BSC_MAINNET.chainName} (chain ID ${BSC_MAINNET.chainIdDecimal}).`;
  }

  return message;
}

function formatRpcUnavailableMessage(operationName, errors) {
  return `RPC unavailable while trying to ${operationName}. Tried ${errors.length} BNB Smart Chain endpoint(s): ${errors.join(" | ")}`;
}

function getBaseErrorMessage(error) {
  return String(error?.shortMessage || error?.reason || error?.message || error || "Unknown error").replace(/^Error:\s*/i, "");
}

function isWalletRpcSetupMessage(errorOrMessage) {
  return getBaseErrorMessage(errorOrMessage).startsWith(`Wallet provider RPC unavailable on ${BSC_MAINNET.chainName}.`);
}

function isGenericWalletRpcServerError(error) {
  const message = getBaseErrorMessage(error).toLowerCase();
  return message === "failed to connect to the rpc server"
    || message.includes("failed to connect to the rpc server.");
}
