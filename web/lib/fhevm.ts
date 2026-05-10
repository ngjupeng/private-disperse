"use client";

const SEPOLIA_RPC =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC ?? "https://ethereum-sepolia-rpc.publicnode.com";

let instancePromise: Promise<unknown> | null = null;

/**
 * Zama relayer SDK instance. `network` is the RPC URL string (not the wallet
 * Eip1193Provider), so all reads (eip712Domain calls on the KMS contract,
 * relayer fetches, etc.) hit Sepolia directly and don't depend on the wallet
 * being on the right chain or responding in time.
 *
 * Signing still goes through the user's wallet via `walletClient.signTypedData`
 * — only SDK reads are routed here.
 */
export async function getFhevmInstance() {
  if (!instancePromise) {
    instancePromise = (async () => {
      const sdk = await import("@zama-fhe/relayer-sdk/web");
      await sdk.initSDK();
      return sdk.createInstance({
        ...sdk.SepoliaConfig,
        network: SEPOLIA_RPC,
      } as Parameters<typeof sdk.createInstance>[0]);
    })();
  }
  return instancePromise as Promise<{
    createEncryptedInput: (contract: string, user: string) => {
      add64: (v: bigint) => void;
      encrypt: () => Promise<{ handles: Uint8Array[]; inputProof: Uint8Array }>;
    };
  }>;
}
