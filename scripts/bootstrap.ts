/* eslint-disable no-console */
/**
 * One-command setup for a fresh clone:
 *   1. Generate (or reuse) a testnet deployer wallet.
 *   2. Write MNEMONIC + public Sepolia RPC to .env (read by hardhat.config.ts).
 *   3. Print the deployer address and a list of Sepolia faucets.
 *   4. Poll the balance until it clears the minimum deploy threshold.
 *   5. Run `npm run deploy:sepolia`.
 *   6. Read the deployed addresses and write web/.env.local.
 *
 * Mnemonic is stored in .bootstrap-wallet.json (gitignored). TESTNET ONLY.
 * Run: `npm run bootstrap`
 */

import { spawn } from "child_process";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { ethers, Wallet } from "ethers";

const ROOT = join(__dirname, "..");
const ENV_PATH = join(ROOT, ".env");
const WALLET_PATH = join(ROOT, ".bootstrap-wallet.json");
const WEB_ENV_PATH = join(ROOT, "web", ".env.local");
const DEPLOYMENTS_DIR = join(ROOT, "deployments", "sepolia");

const PUBLIC_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const MIN_BALANCE = ethers.parseEther("0.005"); // comfortable headroom for two deploys
const POLL_INTERVAL_MS = 10_000;

const FAUCETS = [
  { name: "pk910 PoW faucet (no signup, ~5-15 min)", url: "https://sepolia-faucet.pk910.de/" },
  { name: "Chainlink (0.1 ETH / day, wallet login)", url: "https://faucets.chain.link/sepolia" },
  { name: "Alchemy (0.5 ETH / day, signup)", url: "https://sepoliafaucet.com" },
  { name: "Infura (signup)", url: "https://www.infura.io/faucet/sepolia" },
];

function loadOrCreateWallet(): { mnemonic: string; address: string; fresh: boolean } {
  if (existsSync(WALLET_PATH)) {
    const data = JSON.parse(readFileSync(WALLET_PATH, "utf8"));
    return { mnemonic: data.mnemonic, address: data.address, fresh: false };
  }
  const wallet = Wallet.createRandom();
  const mnemonic = wallet.mnemonic!.phrase;
  writeFileSync(
    WALLET_PATH,
    JSON.stringify({ mnemonic, address: wallet.address, generated: new Date().toISOString() }, null, 2),
  );
  return { mnemonic, address: wallet.address, fresh: true };
}

function writeDotEnv(mnemonic: string) {
  writeFileSync(ENV_PATH, `MNEMONIC="${mnemonic}"\nSEPOLIA_RPC_URL=${PUBLIC_RPC}\n`);
}

function banner(title: string) {
  const bar = "━".repeat(Math.max(2, 58 - title.length));
  console.log(`\n━━ ${title} ${bar}\n`);
}

async function pollBalance(address: string) {
  const provider = new ethers.JsonRpcProvider(PUBLIC_RPC);
  let shownZero = false;
  while (true) {
    let balance: bigint;
    try {
      balance = await provider.getBalance(address);
    } catch (e) {
      process.stdout.write(`\r  rpc error, retrying... ${(e as Error).message.slice(0, 60)}`);
      await sleep(POLL_INTERVAL_MS);
      continue;
    }
    const eth = ethers.formatEther(balance);
    if (balance >= MIN_BALANCE) {
      process.stdout.write(`\r  balance: ${eth} ETH (funded)                              \n`);
      return balance;
    }
    if (!shownZero || balance > 0n) {
      process.stdout.write(`\r  balance: ${eth} ETH (need >= ${ethers.formatEther(MIN_BALANCE)} ETH) `);
      shownZero = true;
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

function runDeploy(): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", "deploy:sepolia"], { cwd: ROOT, stdio: "inherit" });
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`deploy exited with code ${code}`)),
    );
  });
}

function readDeployment(name: string): { address: string; blockNumber?: number } {
  const p = join(DEPLOYMENTS_DIR, `${name}.json`);
  if (!existsSync(p)) throw new Error(`missing deployment artifact: ${p}`);
  const data = JSON.parse(readFileSync(p, "utf8"));
  return {
    address: data.address,
    blockNumber: data.receipt?.blockNumber,
  };
}

async function main() {
  banner("wallet");
  const { mnemonic, address, fresh } = loadOrCreateWallet();
  writeDotEnv(mnemonic);
  console.log(fresh ? "Generated new testnet wallet." : "Reusing wallet from .bootstrap-wallet.json.");
  console.log(`Address: ${address}`);
  console.log(`Mnemonic saved to: ${WALLET_PATH}  (gitignored, TESTNET ONLY)`);
  console.log(`.env written with public RPC (${PUBLIC_RPC}).`);

  banner("fund this address on sepolia");
  for (const f of FAUCETS) console.log(`  - ${f.name}\n      ${f.url}`);
  console.log(`\nPaste the address above into any faucet and claim. Polling every ${POLL_INTERVAL_MS / 1000}s...\n`);
  await pollBalance(address);

  banner("deploying contracts");
  await runDeploy();

  banner("writing web/.env.local");
  const usdc = readDeployment("ConfidentialUSDC");
  const disperse = readDeployment("PrivateDisperse");
  const lines = [
    `NEXT_PUBLIC_CUSDC=${usdc.address}`,
    `NEXT_PUBLIC_DISPERSE=${disperse.address}`,
    `NEXT_PUBLIC_SEPOLIA_RPC=${PUBLIC_RPC}`,
  ];
  if (usdc.blockNumber !== undefined) {
    lines.push(`NEXT_PUBLIC_CUSDC_DEPLOY_BLOCK=${usdc.blockNumber}`);
  }
  writeFileSync(WEB_ENV_PATH, lines.join("\n") + "\n");
  console.log(`ConfidentialUSDC: ${usdc.address}${usdc.blockNumber !== undefined ? ` (block ${usdc.blockNumber})` : ""}`);
  console.log(`PrivateDisperse:  ${disperse.address}`);
  console.log(`Wrote ${WEB_ENV_PATH}`);

  banner("done");
  console.log("Next:  cd web && npm run dev");
}

main().catch((err) => {
  console.error("\nbootstrap failed:", err);
  process.exit(1);
});
