import { BSC_MAINNET } from "./config.js";

export const state = {
  account: null,
  chainId: null,
  balanceWei: null,
  readProvider: null,
  readProviderUrl: null,
  readRpcAvailable: false,
  walletProvider: null,
  signer: null,
  busy: false,
};

export function setState(patch) {
  Object.assign(state, patch);
  return state;
}

export function setBusyState(isBusy) {
  state.busy = Boolean(isBusy);
}

export function resetWalletSession({ clearChainId = true } = {}) {
  state.account = null;
  state.balanceWei = null;
  state.walletProvider = null;
  state.signer = null;

  if (clearChainId) {
    state.chainId = null;
  }
}

export function clearWalletSigner() {
  state.walletProvider = null;
  state.signer = null;
}

export function isTransferConnectionReady() {
  return Boolean(
    state.account
    && state.chainId === BSC_MAINNET.chainIdHex
    && state.signer
    && state.readRpcAvailable
    && state.balanceWei != null,
  );
}
