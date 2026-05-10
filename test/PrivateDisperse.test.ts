import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import type { Signer } from "ethers";

import type { ConfidentialUSDC, PrivateDisperse } from "../types";

describe("PrivateDisperse", function () {
  let deployer: Signer;
  let alice: Signer; // sender
  let bob: Signer; // recipient 1
  let carol: Signer; // recipient 2
  let dave: Signer; // recipient 3

  let usdc: ConfidentialUSDC;
  let disperse: PrivateDisperse;

  const MINT = 1_000_000n; // 1 cUSDC = 1e6 units

  before(async function () {
    [deployer, alice, bob, carol, dave] = await ethers.getSigners();

    const UsdcFactory = await ethers.getContractFactory("ConfidentialUSDC");
    usdc = (await UsdcFactory.connect(deployer).deploy()) as unknown as ConfidentialUSDC;
    await usdc.waitForDeployment();

    const DisperseFactory = await ethers.getContractFactory("PrivateDisperse");
    disperse = (await DisperseFactory.connect(deployer).deploy()) as unknown as PrivateDisperse;
    await disperse.waitForDeployment();

    await fhevm.initializeCLIApi();
  });

  it("mints cUSDC to alice", async function () {
    await (await usdc.connect(deployer).mint(await alice.getAddress(), MINT)).wait();

    const handle = await usdc.balanceOf(await alice.getAddress());
    const clear = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      handle,
      await usdc.getAddress(),
      alice as unknown as never,
    );
    expect(clear).to.equal(MINT);
  });

  it("disperses encrypted amounts to multiple recipients", async function () {
    // Alice authorizes PrivateDisperse as operator for 1 hour.
    const until = Math.floor(Date.now() / 1000) + 3600;
    await (await usdc.connect(alice).setOperator(await disperse.getAddress(), until)).wait();

    const recipients = [await bob.getAddress(), await carol.getAddress(), await dave.getAddress()];
    const amounts = [100_000n, 250_000n, 50_000n];

    // Encrypt all three amounts into a single packed input with one proof.
    const input = fhevm.createEncryptedInput(await disperse.getAddress(), await alice.getAddress());
    for (const a of amounts) input.add64(a);
    const enc = await input.encrypt();

    const tx = await disperse
      .connect(alice)
      .disperse(await usdc.getAddress(), recipients, enc.handles, enc.inputProof);
    await tx.wait();

    // Each recipient can decrypt their own balance.
    for (let i = 0; i < recipients.length; i++) {
      const h = await usdc.balanceOf(recipients[i]);
      const signer = [bob, carol, dave][i];
      const clear = await fhevm.userDecryptEuint(
        FhevmType.euint64,
        h,
        await usdc.getAddress(),
        signer as unknown as never,
      );
      expect(clear).to.equal(amounts[i]);
    }

    // Alice's balance is reduced by the sum.
    const aliceHandle = await usdc.balanceOf(await alice.getAddress());
    const aliceClear = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      aliceHandle,
      await usdc.getAddress(),
      alice as unknown as never,
    );
    const sum = amounts.reduce((a, b) => a + b, 0n);
    expect(aliceClear).to.equal(MINT - sum);
  });

  it("reverts on length mismatch", async function () {
    const input = fhevm.createEncryptedInput(await disperse.getAddress(), await alice.getAddress());
    input.add64(1n);
    const enc = await input.encrypt();

    await expect(
      disperse
        .connect(alice)
        .disperse(
          await usdc.getAddress(),
          [await bob.getAddress(), await carol.getAddress()],
          enc.handles,
          enc.inputProof,
        ),
    ).to.be.revertedWithCustomError(disperse, "LengthMismatch");
  });

  it("reverts on empty recipients", async function () {
    const input = fhevm.createEncryptedInput(await disperse.getAddress(), await alice.getAddress());
    const enc = await input.encrypt();

    await expect(
      disperse.connect(alice).disperse(await usdc.getAddress(), [], enc.handles, enc.inputProof),
    ).to.be.revertedWithCustomError(disperse, "EmptyRecipients");
  });
});

// FhevmType enum from @fhevm/hardhat-plugin
import { FhevmType } from "@fhevm/hardhat-plugin";
