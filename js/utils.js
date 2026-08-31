import { DEBUG_STORAGE_KEY } from "./config.js";

export function withTimeout(promise, timeoutMs, label) {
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

export function normalizeChainId(chainId) {
  if (chainId == null) {
    return null;
  }

  if (typeof chainId === "number" || typeof chainId === "bigint") {
    return `0x${chainId.toString(16)}`;
  }

  const value = String(chainId).trim().toLowerCase();

  if (/^\d+$/.test(value)) {
    return `0x${Number(value).toString(16)}`;
  }

  return value;
}

export function hasEthers() {
  return Boolean(window.ethers);
}

export function getEthers() {
  if (!window.ethers) {
    throw new Error("ethers.js could not load. Check your connection and reload this page.");
  }

  return window.ethers;
}

export function formatBnb(valueWei) {
  const formatted = getEthers().formatEther(valueWei);
  const [whole, fractional = ""] = formatted.split(".");
  const compactFraction = fractional.slice(0, 6).replace(/0+$/, "");
  return compactFraction ? `${whole}.${compactFraction}` : whole;
}

export function debugLog(eventName, details = {}) {
  try {
    if (window.localStorage?.getItem(DEBUG_STORAGE_KEY) !== "1") {
      return;
    }

    console.debug(`[KL Contract] ${eventName}`, details);
  } catch {
    // Debug logging must never affect wallet or transfer behavior.
  }
}
