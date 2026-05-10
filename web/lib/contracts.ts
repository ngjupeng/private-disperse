// Deployed addresses on Sepolia. Filled in after `npm run deploy:sepolia`.
export const CONFIDENTIAL_USDC_ADDRESS =
  (process.env.NEXT_PUBLIC_CUSDC as `0x${string}` | undefined) ?? "0x0000000000000000000000000000000000000000";

export const PRIVATE_DISPERSE_ADDRESS =
  (process.env.NEXT_PUBLIC_DISPERSE as `0x${string}` | undefined) ?? "0x0000000000000000000000000000000000000000";

/**
 * Block the ConfidentialUSDC contract was deployed at. Used as the lower bound
 * when scanning Transfer events so we don't ask RPCs to walk the whole chain.
 */
export const CONFIDENTIAL_USDC_DEPLOY_BLOCK = process.env.NEXT_PUBLIC_CUSDC_DEPLOY_BLOCK
  ? BigInt(process.env.NEXT_PUBLIC_CUSDC_DEPLOY_BLOCK)
  : undefined;

export const USDC_DECIMALS = 6;

export const CONFIDENTIAL_USDC_ABI = [
  {
    type: "function",
    name: "mint",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint64" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "setOperator",
    stateMutability: "nonpayable",
    inputs: [
      { name: "operator", type: "address" },
      { name: "until", type: "uint48" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ type: "bytes32" }],
  },
  {
    type: "function",
    name: "isOperator",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "operator", type: "address" },
    ],
    outputs: [{ type: "bool" }],
  },
  {
    type: "event",
    name: "Transfer",
    inputs: [
      { name: "from", type: "address", indexed: true },
      { name: "to", type: "address", indexed: true },
      { name: "encAmount", type: "bytes32", indexed: false },
    ],
    anonymous: false,
  },
] as const;

export const PRIVATE_DISPERSE_ABI = [
  {
    type: "function",
    name: "disperse",
    stateMutability: "nonpayable",
    inputs: [
      { name: "token", type: "address" },
      { name: "recipients", type: "address[]" },
      { name: "encAmounts", type: "bytes32[]" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [],
  },
] as const;
