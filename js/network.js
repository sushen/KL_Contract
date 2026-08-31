import { BSC_MAINNET } from "./config.js";
import { appError, ERROR_CODES, getBaseErrorMessage, isMissingChainError, isUserRejectedRequest } from "./errors.js";
import { debugLog, normalizeChainId } from "./utils.js";
import { getInjectedWallet, readWalletChainId } from "./wallet.js";

export function isBscChain(chainId) {
  return normalizeChainId(chainId) === BSC_MAINNET.chainIdHex;
}

export async function ensureBscNetwork() {
  const currentChainId = await readWalletChainId({ required: true });

  if (isBscChain(currentChainId)) {
    return currentChainId;
  }

  await switchWalletToBsc();

  const updatedChainId = await readWalletChainId({ required: true });

  if (!isBscChain(updatedChainId)) {
    throw appError(
      ERROR_CODES.WRONG_NETWORK,
      `Wrong network. Please switch to ${BSC_MAINNET.chainName} with chain ID ${BSC_MAINNET.chainIdDecimal}.`,
    );
  }

  return updatedChainId;
}

export async function switchWalletToBsc(wallet = getInjectedWallet()) {
  debugLog("wallet.switch.requested", { chainId: BSC_MAINNET.chainIdHex });

  try {
    await wallet.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: BSC_MAINNET.chainIdHex }],
    });
    return;
  } catch (switchError) {
    if (isUserRejectedRequest(switchError)) {
      throw appError(ERROR_CODES.CHAIN_SWITCH_REJECTED, "Network switch rejected in wallet.", switchError);
    }

    if (!isMissingChainError(switchError)) {
      throw appError(
        ERROR_CODES.WRONG_NETWORK,
        `Could not switch to ${BSC_MAINNET.chainName}: ${getBaseErrorMessage(switchError)}`,
        switchError,
      );
    }
  }

  debugLog("wallet.addChain.requested", { chainId: BSC_MAINNET.chainIdHex });

  try {
    await addBscNetwork(wallet);
  } catch (addError) {
    if (isUserRejectedRequest(addError)) {
      throw appError(ERROR_CODES.CHAIN_SWITCH_REJECTED, "Network switch rejected in wallet.", addError);
    }

    throw appError(
      ERROR_CODES.WRONG_NETWORK,
      `Could not add ${BSC_MAINNET.chainName}: ${getBaseErrorMessage(addError)}`,
      addError,
    );
  }
}

export async function addBscNetwork(wallet = getInjectedWallet()) {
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
}
