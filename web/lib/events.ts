"use client";

import type { PublicClient } from "viem";
import {
  CONFIDENTIAL_USDC_ABI,
  CONFIDENTIAL_USDC_ADDRESS,
  CONFIDENTIAL_USDC_DEPLOY_BLOCK,
} from "./contracts";

/**
 * Safe chunk size for eth_getLogs on most public RPCs (thirdweb caps at 10k,
 * Alchemy/Infura at ~10k to 50k, publicnode is effectively unlimited).
 */
const LOG_CHUNK = 9_000n;

export type ScanReport = {
  contract: `0x${string}`;
  fromBlock: bigint;
  toBlock: bigint;
  matchedCount: number;
  anyLogsAtAddress: number;
};

/**
 * Counts all logs at the contract address in the scanned window, regardless
 * of event topic. If > 0 but no Transfer events match, the deployed contract
 * likely emits an older Transfer signature and needs a redeploy.
 */
export async function countAnyLogsAtContract(
  publicClient: PublicClient,
  fromBlock: bigint,
  toBlock: bigint,
): Promise<number> {
  let total = 0;
  let cursor = fromBlock;
  while (cursor <= toBlock) {
    const end = cursor + LOG_CHUNK - 1n < toBlock ? cursor + LOG_CHUNK - 1n : toBlock;
    const logs = await publicClient.getLogs({
      address: CONFIDENTIAL_USDC_ADDRESS,
      fromBlock: cursor,
      toBlock: end,
    });
    total += logs.length;
    cursor = end + 1n;
  }
  return total;
}

export type TransferEvent = {
  blockNumber: bigint;
  txHash: `0x${string}`;
  from: `0x${string}`;
  to: `0x${string}`;
  encAmount: `0x${string}`;
  logIndex: number;
};

const TRANSFER_ABI = CONFIDENTIAL_USDC_ABI.filter(
  (x) => x.type === "event" && x.name === "Transfer",
)[0];

/**
 * Queries all cUSDC Transfer events touching `user` (as sender or recipient).
 * Uses two separate getLogs calls because indexed topic filters are
 * AND-style within one call.
 */
async function getLogsChunked(
  publicClient: PublicClient,
  args: { from?: `0x${string}`; to?: `0x${string}` },
  fromBlock: bigint,
  toBlock: bigint,
) {
  const results = [];
  let cursor = fromBlock;
  while (cursor <= toBlock) {
    const end = cursor + LOG_CHUNK - 1n < toBlock ? cursor + LOG_CHUNK - 1n : toBlock;
    const logs = await publicClient.getLogs({
      address: CONFIDENTIAL_USDC_ADDRESS,
      event: TRANSFER_ABI,
      args,
      fromBlock: cursor,
      toBlock: end,
    });
    results.push(...logs);
    cursor = end + 1n;
  }
  return results;
}

export async function fetchUserTransfers(
  publicClient: PublicClient,
  user: `0x${string}`,
  opts?: { fromBlock?: bigint; toBlock?: bigint; onReport?: (r: ScanReport) => void },
): Promise<TransferEvent[]> {
  const head = await publicClient.getBlockNumber();
  const toBlock = opts?.toBlock ?? head;
  // Prefer a known deployment block (exact scan). Otherwise walk the last
  // ~90k blocks (~12 days on Sepolia) — plenty for a demo, bounded so we
  // don't melt public RPCs.
  const fromBlock =
    opts?.fromBlock ??
    CONFIDENTIAL_USDC_DEPLOY_BLOCK ??
    (head > 90_000n ? head - 90_000n : 0n);

  const [sent, received] = await Promise.all([
    getLogsChunked(publicClient, { from: user }, fromBlock, toBlock),
    getLogsChunked(publicClient, { to: user }, fromBlock, toBlock),
  ]);

  const seen = new Set<string>();
  const out: TransferEvent[] = [];
  for (const log of [...sent, ...received]) {
    const key = `${log.transactionHash}-${log.logIndex}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { from, to, encAmount } = log.args as {
      from: `0x${string}`;
      to: `0x${string}`;
      encAmount: `0x${string}`;
    };
    out.push({
      blockNumber: log.blockNumber!,
      txHash: log.transactionHash!,
      logIndex: log.logIndex!,
      from,
      to,
      encAmount,
    });
  }

  // Sort newest first.
  out.sort((a, b) => {
    if (a.blockNumber !== b.blockNumber) return a.blockNumber > b.blockNumber ? -1 : 1;
    return b.logIndex - a.logIndex;
  });

  if (opts?.onReport) {
    let anyLogsAtAddress = out.length;
    if (out.length === 0) {
      try {
        anyLogsAtAddress = await countAnyLogsAtContract(publicClient, fromBlock, toBlock);
      } catch {
        // non-fatal: leave as 0
      }
    }
    opts.onReport({
      contract: CONFIDENTIAL_USDC_ADDRESS,
      fromBlock,
      toBlock,
      matchedCount: out.length,
      anyLogsAtAddress,
    });
  }

  return out;
}
