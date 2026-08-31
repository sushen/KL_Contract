import { BSC_MAINNET } from "./config.js";

export const ERROR_CODES = Object.freeze({
  WALLET_UNAVAILABLE: "WALLET_UNAVAILABLE",
  WALLET_ACCOUNT_UNAVAILABLE: "WALLET_ACCOUNT_UNAVAILABLE",
  WALLET_CHAIN_UNAVAILABLE: "WALLET_CHAIN_UNAVAILABLE",
  WRONG_NETWORK: "WRONG_NETWORK",
  CHAIN_SWITCH_REJECTED: "CHAIN_SWITCH_REJECTED",
  READ_RPC_UNAVAILABLE: "READ_RPC_UNAVAILABLE",
  TRANSACTION_SUBMISSION_FAILED: "TRANSACTION_SUBMISSION_FAILED",
  INSUFFICIENT_FUNDS: "INSUFFICIENT_FUNDS",
});

export function appError(code, message, cause = null) {
  const error = new Error(message);
  error.code = code;

  if (cause) {
    error.cause = cause;
  }

  return error;
}

export function isMissingChainError(error) {
  const code = error?.code ?? error?.data?.originalError?.code;
  const message = String(error?.message || "").toLowerCase();
  return code === 4902 || message.includes("unrecognized chain") || message.includes("not added");
}

export function isUserRejectedRequest(error) {
  const code = error?.code ?? error?.info?.error?.code ?? error?.error?.code;
  const message = String(error?.shortMessage || error?.reason || error?.message || "").toLowerCase();
  return code === 4001 || code === "ACTION_REJECTED" || message.includes("user rejected") || message.includes("action rejected");
}

export function isRpcConnectionError(error) {
  const message = getBaseErrorMessage(error).toLowerCase();
  return message.includes("rpc")
    || message.includes("failed to fetch")
    || message.includes("network error")
    || message.includes("could not connect")
    || message.includes("connection refused")
    || message.includes("timeout");
}

export function formatRpcUnavailableMessage(operationName, errors) {
  return `Application BSC read RPC unavailable while trying to ${operationName}. Tried ${errors.length} BNB Smart Chain endpoint(s): ${errors.join(" | ")}`;
}

export function getReadableError(error, context = {}) {
  const message = String(error?.shortMessage || error?.reason || error?.message || "Something went wrong.");
  const lowerMessage = message.toLowerCase();

  if (error?.code === ERROR_CODES.CHAIN_SWITCH_REJECTED) {
    return "Network switch rejected in wallet. BNB transfer is not ready.";
  }

  if (isUserRejectedRequest(error)) {
    if (context.operation === "connect") {
      return "Connection request rejected in wallet.";
    }

    if (context.operation === "switchNetwork") {
      return "Network switch rejected in wallet. BNB transfer is not ready.";
    }

    if (context.operation === "send") {
      return "Transaction rejected in wallet. No BNB was sent.";
    }

    return "Request rejected in wallet.";
  }

  if (
    error?.code === ERROR_CODES.WALLET_UNAVAILABLE
    || error?.code === ERROR_CODES.WALLET_ACCOUNT_UNAVAILABLE
    || error?.code === ERROR_CODES.WALLET_CHAIN_UNAVAILABLE
    || error?.code === ERROR_CODES.READ_RPC_UNAVAILABLE
    || error?.code === ERROR_CODES.TRANSACTION_SUBMISSION_FAILED
    || error?.code === ERROR_CODES.INSUFFICIENT_FUNDS
  ) {
    return message;
  }

  if (lowerMessage.includes("insufficient funds")) {
    return "Insufficient BNB balance to cover the amount and gas.";
  }

  if (lowerMessage.includes("rpc unavailable")) {
    return message;
  }

  if (lowerMessage.includes("chain") || lowerMessage.includes("network")) {
    return `${message} Required network: ${BSC_MAINNET.chainName} (chain ID ${BSC_MAINNET.chainIdDecimal}).`;
  }

  return message;
}

export function getBaseErrorMessage(error) {
  return String(error?.shortMessage || error?.reason || error?.message || error || "Unknown error").replace(/^Error:\s*/i, "");
}
