import { BSC_MAINNET, BSC_RPC_URLS, RPC_TIMEOUT_MS, TRANSACTION_WAIT_MS } from "./config.js";
import { appError, ERROR_CODES, formatRpcUnavailableMessage, getBaseErrorMessage } from "./errors.js";
import { state } from "./state.js";
import { debugLog, getEthers, normalizeChainId, withTimeout } from "./utils.js";

export async function ensureReadProvider(operationName) {
  await readFromBsc(operationName, (provider) => provider.getBlockNumber());
  return state.readProvider;
}

export async function readBalance(account) {
  return readFromBsc("read wallet balance", (provider) => provider.getBalance(account));
}

export async function estimateTransferCost(account, recipient, valueWei) {
  let gasLimit = 21000n;

  try {
    gasLimit = await readFromBsc("estimate transfer gas", (provider) => provider.estimateGas({
      from: account,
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

export async function waitForConfirmation(transactionHash) {
  return readFromBsc(
    "check transaction confirmation",
    (provider) => provider.waitForTransaction(transactionHash, 1, TRANSACTION_WAIT_MS),
    TRANSACTION_WAIT_MS + 5000,
  );
}

export async function readFromBsc(operationName, readOperation, timeoutMs = RPC_TIMEOUT_MS) {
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
      debugLog("readRpc.active", { operationName, rpcUrl });
      return result;
    } catch (error) {
      if (!isActiveProvider && provider?.destroy) {
        provider.destroy();
      }

      errors.push(`${rpcUrl}: ${getBaseErrorMessage(error)}`);
    }
  }

  clearReadProvider();
  const error = appError(
    ERROR_CODES.READ_RPC_UNAVAILABLE,
    formatRpcUnavailableMessage(operationName, errors),
  );
  error.details = { operationName, errors };
  throw error;
}

export async function probeBscRpc(rpcUrl) {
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

export function createReadProvider(rpcUrl) {
  return new (getEthers().JsonRpcProvider)(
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

export function clearReadProvider() {
  if (state.readProvider?.destroy) {
    state.readProvider.destroy();
  }

  state.readProvider = null;
  state.readProviderUrl = null;
  state.readRpcAvailable = false;
}

function setReadProvider(provider, rpcUrl) {
  if (state.readProvider && state.readProvider !== provider && state.readProvider.destroy) {
    state.readProvider.destroy();
  }

  state.readProvider = provider;
  state.readProviderUrl = rpcUrl;
  state.readRpcAvailable = true;
}

function getOrderedRpcUrls(preferredRpcUrl = state.readProviderUrl) {
  const rpcUrls = [preferredRpcUrl, ...BSC_RPC_URLS].filter(Boolean);
  return [...new Set(rpcUrls)];
}
