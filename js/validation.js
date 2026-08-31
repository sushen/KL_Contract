import { RECIPIENT_ADDRESS } from "./config.js";
import { appError, ERROR_CODES } from "./errors.js";
import { formatBnb, getEthers, hasEthers } from "./utils.js";

export function getRecipientState() {
  const rawAddress = RECIPIENT_ADDRESS.trim();

  if (!hasEthers()) {
    return {
      valid: false,
      display: rawAddress || "Not configured",
      error: "ethers.js is required to validate the recipient address.",
    };
  }

  const ethers = getEthers();

  if (!rawAddress) {
    return {
      valid: false,
      display: "Not configured",
      error: "Set RECIPIENT_ADDRESS in config.js before sending.",
    };
  }

  if (!ethers.isAddress(rawAddress)) {
    return {
      valid: false,
      display: rawAddress,
      error: "The configured recipient address is not a valid EVM address.",
    };
  }

  const normalizedAddress = ethers.getAddress(rawAddress);

  if (BigInt(normalizedAddress) === 0n) {
    return {
      valid: false,
      display: normalizedAddress,
      error: "Set RECIPIENT_ADDRESS in config.js to the fixed recipient wallet before sending.",
    };
  }

  return {
    valid: true,
    display: normalizedAddress,
    address: normalizedAddress,
    error: "",
  };
}

export function getValidRecipientAddress() {
  const recipient = getRecipientState();

  if (!recipient.valid) {
    throw new Error(recipient.error);
  }

  return recipient.address;
}

export function parseBnbAmount(rawAmount) {
  const amount = rawAmount.trim();

  if (!amount) {
    throw new Error("Enter a BNB amount.");
  }

  if (!/^(?:\d+|\d+\.\d+|\.\d+)$/.test(amount)) {
    throw new Error("Enter a valid BNB amount using numbers and a decimal point only.");
  }

  const normalizedAmount = amount.startsWith(".") ? `0${amount}` : amount;
  const valueWei = getEthers().parseEther(normalizedAmount);

  if (valueWei <= 0n) {
    throw new Error("Amount must be greater than 0 BNB.");
  }

  return valueWei;
}

export function assertSufficientBalance(balanceWei, totalRequiredWei) {
  if (balanceWei >= totalRequiredWei) {
    return;
  }

  throw appError(
    ERROR_CODES.INSUFFICIENT_FUNDS,
    `Insufficient BNB balance. Available: ${formatBnb(balanceWei)} BNB. Required with estimated gas: ${formatBnb(totalRequiredWei)} BNB.`,
  );
}
