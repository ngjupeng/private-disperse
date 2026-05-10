"use client";

import type { WalletClient } from "viem";
import { getFhevmInstance } from "./fhevm";
import { CONFIDENTIAL_USDC_ADDRESS } from "./contracts";

type FhevmShape = {
  generateKeypair: () => { publicKey: string; privateKey: string };
  createEIP712: (
    publicKey: string,
    contractAddresses: string[],
    startTimestamp: number,
    durationDays: number,
  ) => {
    domain: { name: string; version: string; chainId: bigint; verifyingContract: `0x${string}` };
    types: Record<string, readonly { name: string; type: string }[]>;
    primaryType: "UserDecryptRequestVerification";
    message: Record<string, unknown>;
  };
  userDecrypt: (
    handles: { handle: string; contractAddress: string }[],
    privateKey: string,
    publicKey: string,
    signature: string,
    contractAddresses: string[],
    userAddress: string,
    startTimestamp: number,
    durationDays: number,
  ) => Promise<Record<string, bigint | string>>;
};

/**
 * Runs the Zama user-decryption flow for one or more ciphertext handles held
 * by the connected user. Prompts a single wallet signature covering all the
 * handles, then returns a map from `handle -> cleartext bigint`.
 */
export async function decryptConfidentialUsdcHandles(args: {
  handles: `0x${string}`[];
  userAddress: `0x${string}`;
  walletClient: WalletClient;
}): Promise<Record<string, bigint>> {
  const { handles, userAddress, walletClient } = args;
  if (handles.length === 0) return {};

  const instance = (await getFhevmInstance()) as unknown as FhevmShape;

  const keypair = instance.generateKeypair();
  const contractAddresses = [CONFIDENTIAL_USDC_ADDRESS];
  const startTimestamp = Math.floor(Date.now() / 1000);
  const durationDays = 1;

  const eip712 = instance.createEIP712(
    keypair.publicKey,
    contractAddresses,
    startTimestamp,
    durationDays,
  );

  const signature = await walletClient.signTypedData({
    account: userAddress,
    domain: {
      ...eip712.domain,
      chainId: Number(eip712.domain.chainId),
    },
    types: {
      UserDecryptRequestVerification: eip712.types
        .UserDecryptRequestVerification as unknown as { name: string; type: string }[],
    },
    primaryType: "UserDecryptRequestVerification",
    message: eip712.message as Record<string, unknown>,
  });

  const result = await instance.userDecrypt(
    handles.map((h) => ({ handle: h, contractAddress: CONFIDENTIAL_USDC_ADDRESS })),
    keypair.privateKey,
    keypair.publicKey,
    signature.replace(/^0x/, ""),
    contractAddresses,
    userAddress,
    startTimestamp,
    durationDays,
  );

  const out: Record<string, bigint> = {};
  for (const h of handles) {
    const v = result[h];
    if (v === undefined) continue;
    out[h] = typeof v === "bigint" ? v : BigInt(v as string);
  }
  return out;
}

export async function decryptConfidentialUsdcBalance(args: {
  handle: `0x${string}`;
  userAddress: `0x${string}`;
  walletClient: WalletClient;
}): Promise<bigint> {
  const out = await decryptConfidentialUsdcHandles({
    handles: [args.handle],
    userAddress: args.userAddress,
    walletClient: args.walletClient,
  });
  return out[args.handle] ?? 0n;
}

export function isZeroHandle(h?: `0x${string}` | null): boolean {
  if (!h) return true;
  return /^0x0+$/i.test(h);
}
