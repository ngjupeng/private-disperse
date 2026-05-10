# Private Disperse

Batch confidential token transfers. Same UX as [disperse.app](https://disperse.app), but every amount is encrypted end-to-end with [Zama Protocol](https://zama.ai) FHE and never revealed onchain.

**Live demo:** https://private-disperse.vercel.app

Built for the [Zama Confidential Onchain Finance bounty](https://openbuild.xyz/learn/challenges/2095330503).

![Private Disperse UI](./screenshot.png)

## Why this exists

Disperse is iconic for one reason: airdrops, payroll, team distributions, and investor payouts all collapse to "send token X to N addresses." The problem is that disperse.app leaks every single amount in plaintext. For a company paying salaries or a fund returning pro-rata capital, that leak is disqualifying.

Private Disperse preserves the disperse UX, paste a list of `address amount` rows, but the amounts are encrypted in the browser with Zama's relayer SDK, sent onchain as ciphertexts, and transferred through a confidential ERC20. Only the sender and each recipient can ever decrypt their own row.

## Live deployment (Sepolia)

| | Address |
|---|---|
| `ConfidentialUSDC` | [`0x0eD92999E170FeF6100008E172e4359d9755b0b6`](https://sepolia.etherscan.io/address/0x0eD92999E170FeF6100008E172e4359d9755b0b6) |
| `PrivateDisperse` | [`0x75cB123dC1d73bBeDdD3A4d94AB293E89C2B20Ff`](https://sepolia.etherscan.io/address/0x75cB123dC1d73bBeDdD3A4d94AB293E89C2B20Ff) |
| Frontend | https://private-disperse.vercel.app |

## What's in this repo

```
contracts/
  ConfidentialUSDC.sol   # minimal confidential ERC20 (ERC-7984 style) for the demo
  PrivateDisperse.sol    # batch confidential transfer contract
test/
  PrivateDisperse.test.ts
deploy/
  deploy.ts              # hardhat-deploy script
scripts/
  bootstrap.ts           # one-shot testnet wallet + faucet wait + deploy + wire frontend
web/
  app/ lib/              # Next.js 14 frontend (wagmi + @zama-fhe/relayer-sdk)
```

## Contracts

### `PrivateDisperse.disperse(token, recipients, encAmounts, inputProof)`

One transaction, N confidential transfers. The sender encrypts all amounts client-side into a single packed input, the contract pulls from the sender via operator authorization, and each amount is transferred as an encrypted `euint64` handle.

### `ConfidentialUSDC`

Minimal confidential fungible token used for the demo. Balances are stored as `euint64`. Standard operator pattern lets `PrivateDisperse` transfer on behalf of the sender within a one-hour window. A public `mint` is exposed so reviewers can faucet themselves.

## Running locally

```bash
# install
npm install

# compile + run tests (uses the fhEVM hardhat mock)
npm run compile
npm test
```

Tests cover: mint, batch dispersal across 3 recipients with per-recipient decryption verification, length mismatch revert, empty recipients revert.

## Deploying to Sepolia

One command handles everything, generate a testnet deployer wallet, wait for you to fund it from a faucet, deploy both contracts, and wire the addresses into the frontend:

```bash
npm run bootstrap
```

What it does:

1. Creates `.bootstrap-wallet.json` (gitignored) with a fresh mnemonic. TESTNET ONLY.
2. Writes `.env` with `MNEMONIC` and a public Sepolia RPC (`ethereum-sepolia-rpc.publicnode.com`).
3. Prints the deployer address and a list of Sepolia faucets. Paste the address into any of them:
   - https://sepolia-faucet.pk910.de/ (no signup, PoW, 5 to 15 min)
   - https://faucets.chain.link/sepolia
   - https://sepoliafaucet.com
   - https://www.infura.io/faucet/sepolia
4. Polls the balance every 10s until it exceeds 0.005 ETH.
5. Runs `hardhat deploy --network sepolia`.
6. Writes `web/.env.local` with the two deployed addresses.

Optional, verify on Etherscan after deploy (set `ETHERSCAN_API_KEY` first via `npx hardhat vars set`):

```bash
npx hardhat verify --network sepolia <CONFIDENTIAL_USDC_ADDRESS>
npx hardhat verify --network sepolia <PRIVATE_DISPERSE_ADDRESS>
```

### Manual deploy (if you already have a funded wallet)

Skip bootstrap and set vars directly:

```bash
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY
npm run deploy:sepolia
```

Then put the printed addresses into `web/.env.local`:

```
NEXT_PUBLIC_CUSDC=0x...
NEXT_PUBLIC_DISPERSE=0x...
NEXT_PUBLIC_SEPOLIA_RPC=https://ethereum-sepolia-rpc.publicnode.com
NEXT_PUBLIC_CUSDC_DEPLOY_BLOCK=10670467
```

## Running the frontend

```bash
cd web
npm install
npm run dev   # http://localhost:3000
```

Flow:

1. **Connect wallet** (MetaMask on Sepolia)
2. **Mint test cUSDC** (10,000 tokens to yourself)
3. **Authorize Disperse** as operator (one-hour window)
4. **Paste recipients** as `address amount` lines (whitespace, comma, semicolon, or tab separated)
5. **Disperse privately**, amounts are encrypted in the browser, sent as ciphertext, and transferred confidentially

## How privacy works end-to-end

1. **Browser**: `@zama-fhe/relayer-sdk` packs all amounts into one encrypted input bundle (`handles[]` + `inputProof`).
2. **Calldata**: only ciphertext handles and a single zero-knowledge proof go onchain. The cleartext amounts never leave the browser.
3. **Contract**: `FHE.fromExternal` lifts each handle into an `euint64`. `PrivateDisperse` calls `ConfidentialUSDC.confidentialTransferFrom` with the encrypted amount. Arithmetic (`FHE.sub`, `FHE.add`, `FHE.le`, `FHE.select`) runs on ciphertexts.
4. **ACL**: `FHE.allow` grants sender and recipient permission to decrypt their own post-transfer balances. Nobody else can.
5. **Safety**: if a row's amount exceeds the sender's balance, the transfer silently collapses to zero rather than reverting, which would otherwise leak balance bounds.

## Real-world use cases

- **Payroll**: a company pays 30 employees and nobody onchain learns individual salaries.
- **Investor distributions**: a fund returns pro-rata capital without leaking the cap table.
- **DAO treasury payouts**: grants and contributor rewards without public amount disclosure.
- **Airdrop tier reveal**: tiered drops where amounts stay encrypted until claim or decryption.

## Trade-offs and notes

- Gas scales linearly in recipient count. An `euint64` transfer is materially more expensive than a plaintext one. For an MVP this is acceptable, batching amortizes the proof overhead.
- `ConfidentialUSDC` is intentionally minimal (no owner-gated mint, no allowance list beyond the operator pattern). It exists to make the demo self-contained. Production would swap in a real confidential stablecoin.
- The operator authorization is time-bounded (`uint48 until`) to bound the pull-window, matching the pattern used by ERC-7984 and Zama reference implementations.

## Tech stack

- Solidity 0.8.27, [`@fhevm/solidity`](https://www.npmjs.com/package/@fhevm/solidity)
- Hardhat with `hardhat-deploy` and the fhEVM mock for tests
- Next.js 14, wagmi v2, viem, `@zama-fhe/relayer-sdk` v0.4
- Sepolia (Zama relayer for ciphertext handling and decryption ACL)

## License

MIT
