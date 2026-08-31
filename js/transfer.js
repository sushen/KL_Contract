import { BSC_MAINNET } from "./config.js";
import { ensureReadProvider, estimateTransferCost, readBalance, waitForConfirmation } from "./bsc-rpc.js";
import { ERROR_CODES, appError } from "./errors.js";
import { ensureBscNetwork } from "./network.js";
import { setState, state } from "./state.js";
import { debugLog, getEthers } from "./utils.js";
import { assertSufficientBalance, getValidRecipientAddress, parseBnbAmount } from "./validation.js";
import { createSignerSession, sendWalletTransaction } from "./wallet.js";

export async function sendBnbTransfer(rawAmount, { onReadyToSign } = {}) {
  const recipient = getValidRecipientAddress();
  const valueWei = parseBnbAmount(rawAmount);

  if (!state.account) {
    throw appError(ERROR_CODES.WALLET_ACCOUNT_UNAVAILABLE, "Connect your wallet before transferring BNB.");
  }

  const chainId = await ensureBscNetwork();
  setState({ chainId });

  const signerSession = await createSignerSession();
  setState(signerSession);

  await ensureReadProvider("prepare BNB transfer");

  const balanceWei = await readBalance(signerSession.account);
  setState({ balanceWei });

  const transferCostWei = await estimateTransferCost(signerSession.account, recipient, valueWei);
  const totalRequiredWei = valueWei + transferCostWei;
  assertSufficientBalance(balanceWei, totalRequiredWei);

  if (onReadyToSign) {
    onReadyToSign({ recipient, valueWei });
  }

  const transaction = await sendWalletTransaction(signerSession.signer, {
    to: recipient,
    value: valueWei,
  });

  debugLog("transaction.submitted", {
    hash: transaction.hash,
    from: signerSession.account,
    to: recipient,
    valueWei: valueWei.toString(),
  });

  return {
    heading: "Transaction submitted",
    hash: transaction.hash,
    from: signerSession.account,
    to: recipient,
    amount: `${getEthers().formatEther(valueWei)} BNB`,
    network: BSC_MAINNET.chainName,
    transaction,
    valueWei,
  };
}

export function waitForTransferConfirmation(transactionHash) {
  return waitForConfirmation(transactionHash);
}
