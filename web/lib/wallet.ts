"use client";

import { getConnectorClient, switchChain } from "@wagmi/core";
import {
  type Account,
  type Client,
  type Transport,
  type Chain,
  createWalletClient,
  custom,
} from "viem";
import { sepolia } from "viem/chains";
import { wagmiConfig } from "@/app/providers";

const TARGET_CHAIN_ID = sepolia.id; // 11155111

/**
 * Imperatively fetch a viem wallet client for the active connector, ensuring
 * the wallet is on Sepolia. If it isn't, prompts the user to switch chains
 * before returning. Use inside click handlers so we don't race against
 * `useWalletClient`'s React state update.
 */
export async function getWalletClientNow() {
  let connectorClient = (await getConnectorClient(wagmiConfig)) as unknown as Client<
    Transport,
    Chain,
    Account
  >;

  if (connectorClient.chain?.id !== TARGET_CHAIN_ID) {
    await switchChain(wagmiConfig, { chainId: TARGET_CHAIN_ID });
    connectorClient = (await getConnectorClient(wagmiConfig)) as unknown as Client<
      Transport,
      Chain,
      Account
    >;
  }

  return createWalletClient({
    account: connectorClient.account,
    chain: connectorClient.chain,
    transport: custom(
      connectorClient.transport as unknown as { request: (a: unknown) => Promise<unknown> },
    ),
  });
}
