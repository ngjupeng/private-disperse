# 2-minute video script

Bounty requires: real person on camera, no AI voices, no synthetic avatars. Record with phone or webcam; keep it tight.

## Shot list (≈120s total)

### 0:00 to 0:15 — The problem
On camera, plain background.

> "Hi, I'm Ju Peng. I build privacy-first fintech. Every time a company pays salaries onchain, or a DAO returns capital to investors, the amounts leak publicly. Disperse.app has 300k users and the entire cap table is visible to anyone with Etherscan. That's the problem."

### 0:15 to 0:35 — The pitch
Cut to screen recording of the Private Disperse UI.

> "Private Disperse is disperse.app for confidential payments. Same one-page UX. Paste a list of addresses and amounts, hit send. But the amounts are encrypted in the browser before they ever hit a transaction. Only the sender and each recipient can decrypt their own row. Nobody else. Built entirely on Zama's FHE protocol."

### 0:35 to 1:20 — Live demo (screen record)
Record:
1. Connect wallet on Sepolia.
2. Mint 10,000 cUSDC to self.
3. Paste three recipient rows with different amounts.
4. Hit authorize, then disperse.
5. Open Etherscan on the tx. Zoom in on calldata: show that the amounts are opaque bytes, not numbers.
6. Flip to one recipient's MetaMask, decrypt their balance, show it matches their row.

Voiceover while demoing:

> "I'm minting test cUSDC, authorizing the disperse contract as an operator for one hour, and pasting three recipients. Under the hood the amounts are packed into a single encrypted input with one zero-knowledge proof. Here's the transaction on Etherscan — notice the calldata is opaque. This recipient decrypts their own balance, which matches their row. The other two rows stay hidden from everyone except the intended recipient."

### 1:20 to 1:45 — Why it matters

> "Three practical uses: payroll without leaking salaries, investor distributions without leaking the cap table, DAO payouts without public amount disclosure. All three exist today, none are private. Private Disperse is the shortest bridge between a UX pattern 300k people already understand and Zama's FHE primitives."

### 1:45 to 2:00 — Close

> "Contracts are verified on Sepolia, code's on GitHub, tests pass, and the whole thing runs in a browser with MetaMask. Thanks for watching."

## Tips

- Record in 1080p landscape, good lighting, clear audio.
- The calldata-on-Etherscan moment is the single most persuasive shot. Don't skip it.
- Don't read the script word-for-word. Hit the beats.
- Target exactly 2:00; judges will cut you off at 2:00 regardless.
