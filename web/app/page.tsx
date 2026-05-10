"use client";

export const dynamic = "force-dynamic";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import {
  useAccount,
  useBalance,
  useConnect,
  useDisconnect,
  useReadContract,
  usePublicClient,
} from "wagmi";
import { injected } from "wagmi/connectors";
import { formatUnits, bytesToHex } from "viem";

import {
  CONFIDENTIAL_USDC_ABI,
  CONFIDENTIAL_USDC_ADDRESS,
  PRIVATE_DISPERSE_ABI,
  PRIVATE_DISPERSE_ADDRESS,
  USDC_DECIMALS,
} from "@/lib/contracts";
import { parseRows } from "@/lib/parseRows";
import { getFhevmInstance } from "@/lib/fhevm";
import { downloadSampleCsv } from "@/lib/sampleCsv";
import { decryptConfidentialUsdcBalance, isZeroHandle } from "@/lib/balances";
import { getWalletClientNow } from "@/lib/wallet";

type Status = { kind: "idle" | "busy" | "ok" | "err"; msg?: string };

function EthereumMark() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 256 417"
      width="36"
      height="58"
      style={{ color: "var(--red)", flexShrink: 0 }}
    >
      <path d="M127.961 0l-2.795 9.5v275.668l2.795 2.79 127.962-75.638z" fill="currentColor" opacity=".6" />
      <path d="M127.962 0L0 212.32l127.962 75.639V154.158z" fill="currentColor" />
      <path d="M127.961 312.187l-1.575 1.92v98.199l1.575 4.6L256 236.587z" fill="currentColor" opacity=".6" />
      <path d="M127.962 416.905v-104.72L0 236.585z" fill="currentColor" />
      <path d="M127.961 287.958l127.96-75.637-127.96-58.162z" fill="currentColor" opacity=".3" />
      <path d="M0 212.32l127.96 75.638v-133.8z" fill="currentColor" opacity=".8" />
    </svg>
  );
}

export default function Home() {
  const { address, isConnected } = useAccount();
  const { connect } = useConnect();
  const { disconnect } = useDisconnect();
  const publicClient = usePublicClient();

  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [dragHover, setDragHover] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parseRows(text), [text]);
  const busy = status.kind === "busy";

  // Public balance: native ETH for gas.
  const { data: ethBal } = useBalance({ address, query: { enabled: !!address } });

  // Encrypted balance: bytes32 handle (zero when unminted).
  const { data: cusdcHandle, refetch: refetchCusdcHandle } = useReadContract({
    address: CONFIDENTIAL_USDC_ADDRESS,
    abi: CONFIDENTIAL_USDC_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });

  const [cusdcClear, setCusdcClear] = useState<bigint | null>(null);
  const [cusdcBusy, setCusdcBusy] = useState(false);
  const [cusdcError, setCusdcError] = useState<string | null>(null);
  const cusdcEncrypted = !isZeroHandle(cusdcHandle as `0x${string}` | undefined);

  async function handleDecryptBalance() {
    setCusdcError(null);
    if (!address) {
      setCusdcError("connect a wallet first");
      return;
    }
    if (!cusdcHandle || isZeroHandle(cusdcHandle as `0x${string}`)) {
      setCusdcError("no balance to decrypt yet, mint some cUSDC first");
      return;
    }
    setCusdcBusy(true);
    try {
      const wc = await getWalletClientNow();
      const clear = await decryptConfidentialUsdcBalance({
        handle: cusdcHandle as `0x${string}`,
        userAddress: address,
        walletClient: wc,
      });
      setCusdcClear(clear);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("decrypt failed", e);
      setCusdcError((e as Error).message || String(e));
    } finally {
      setCusdcBusy(false);
    }
  }

  async function loadFile(file: File) {
    const content = await file.text();
    setText(content);
    setStatus({ kind: "ok", msg: `loaded ${file.name}` });
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await loadFile(file);
    e.target.value = "";
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragHover(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name) && !file.type.startsWith("text/")) {
      setStatus({ kind: "err", msg: `expected csv or txt, got ${file.name}` });
      return;
    }
    await loadFile(file);
  }

  async function handleMint() {
    if (!address) return;
    setStatus({ kind: "busy", msg: "minting 10,000 cUSDC to you..." });
    try {
      const wc = await getWalletClientNow();
      const hash = await wc.writeContract({
        address: CONFIDENTIAL_USDC_ADDRESS,
        abi: CONFIDENTIAL_USDC_ABI,
        functionName: "mint",
        args: [address, 10_000n * 10n ** BigInt(USDC_DECIMALS)],
      });
      await publicClient!.waitForTransactionReceipt({ hash });
      setCusdcClear(null);
      await refetchCusdcHandle();
      setStatus({ kind: "ok", msg: `minted. tx: ${hash}` });
    } catch (e) {
      setStatus({ kind: "err", msg: (e as Error).message });
    }
  }

  async function handleApprove() {
    setStatus({ kind: "busy", msg: "authorizing disperse as operator..." });
    try {
      const wc = await getWalletClientNow();
      const until = Math.floor(Date.now() / 1000) + 3600;
      const hash = await wc.writeContract({
        address: CONFIDENTIAL_USDC_ADDRESS,
        abi: CONFIDENTIAL_USDC_ABI,
        functionName: "setOperator",
        args: [PRIVATE_DISPERSE_ADDRESS, until],
      });
      await publicClient!.waitForTransactionReceipt({ hash });
      setStatus({ kind: "ok", msg: `operator authorized for 1 hour. tx: ${hash}` });
    } catch (e) {
      setStatus({ kind: "err", msg: (e as Error).message });
    }
  }

  async function handleDisperse() {
    if (!address) return;
    if (parsed.rows.length === 0) {
      setStatus({ kind: "err", msg: "no valid rows" });
      return;
    }
    if (parsed.errors.length > 0) {
      setStatus({ kind: "err", msg: `fix errors first: ${parsed.errors.join("; ")}` });
      return;
    }
    setStatus({ kind: "busy", msg: "encrypting amounts with FHE..." });
    try {
      const wc = await getWalletClientNow();
      const instance = await getFhevmInstance();
      const input = instance.createEncryptedInput(PRIVATE_DISPERSE_ADDRESS, address);
      for (const row of parsed.rows) input.add64(row.amountUnits);
      const enc = await input.encrypt();

      setStatus({ kind: "busy", msg: "sending disperse transaction..." });
      const hash = await wc.writeContract({
        address: PRIVATE_DISPERSE_ADDRESS,
        abi: PRIVATE_DISPERSE_ABI,
        functionName: "disperse",
        args: [
          CONFIDENTIAL_USDC_ADDRESS,
          parsed.rows.map((r) => r.address),
          enc.handles.map((h: Uint8Array) => bytesToHex(h)),
          bytesToHex(enc.inputProof as Uint8Array),
        ],
      });
      await publicClient!.waitForTransactionReceipt({ hash });
      setCusdcClear(null);
      await refetchCusdcHandle();
      setStatus({
        kind: "ok",
        msg: `dispersed privately to ${parsed.rows.length} recipients. tx: ${hash}`,
      });
    } catch (e) {
      setStatus({ kind: "err", msg: (e as Error).message });
    }
  }

  const total = formatUnits(parsed.totalUnits, USDC_DECIMALS);
  const short = (a: string) => `${a.slice(0, 6)}...${a.slice(-4)}`;
  const formatEth = (wei: bigint) => {
    const eth = Number(wei) / 1e18;
    if (eth === 0) return "0";
    if (eth < 0.0001) return "<0.0001";
    return eth.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  };

  return (
    <main className="min-w-0 max-w-2xl mx-auto px-6 py-12 space-y-10">
      <header className="space-y-2">
        <div className="flex items-center gap-4">
          <EthereumMark />
          <h1 className="display text-6xl">private disperse</h1>
          <Link href="/accounting" className="link-action ml-auto">
            accounting →
          </Link>
        </div>
        <p className="text-lg pl-0">
          <span className="serif-italic">verb</span> distribute tokens to multiple addresses,
          privately.
        </p>
      </header>

      <hr className="hairline" />

      {/* 1. wallet */}
      <section className="space-y-3">
        <h2 className="section-label">connect to wallet</h2>
        {isConnected ? (
          <>
            <div className="flex items-center gap-4">
              <span>
                connected as{" "}
                <code className="font-mono">{address && short(address)}</code>
              </span>
              <button className="pill" onClick={() => disconnect()}>
                disconnect
              </button>
            </div>
            <p className="serif-italic text-sm opacity-80">
              you have{" "}
              <span className="font-mono not-italic">{formatEth(ethBal?.value ?? 0n)}</span> sepolia
              ether
              {(ethBal?.value ?? 0n) === 0n && (
                <span style={{ color: "var(--red)" }}> (add funds to your wallet for gas)</span>
              )}
              {" · "}
              {cusdcClear !== null ? (
                <>
                  <span className="font-mono not-italic">
                    {formatUnits(cusdcClear, USDC_DECIMALS)}
                  </span>{" "}
                  cUSDC
                </>
              ) : cusdcEncrypted ? (
                <>
                  <span className="font-mono not-italic">[encrypted]</span> cUSDC{" "}
                  <button
                    type="button"
                    className="link-action"
                    onClick={handleDecryptBalance}
                    disabled={cusdcBusy}
                  >
                    {cusdcBusy ? "decrypting..." : "reveal"}
                  </button>
                </>
              ) : (
                <>
                  <span className="font-mono not-italic">0</span> cUSDC
                </>
              )}
            </p>
            {cusdcError && (
              <p className="text-sm break-all" style={{ color: "var(--red)" }}>
                reveal failed: {cusdcError}
              </p>
            )}
          </>
        ) : (
          <button className="pill" onClick={() => connect({ connector: injected() })}>
            Injected
          </button>
        )}
      </section>

      <hr className="hairline" />

      {/* 2. setup */}
      <section className="space-y-3">
        <h2 className="section-label">prepare your confidential balance</h2>
        <p className="text-sm opacity-70">
          mint test cUSDC to yourself, then authorize the disperse contract as an operator for one
          hour.
        </p>
        <div className="flex flex-wrap gap-3">
          <button className="pill" onClick={handleMint} disabled={!isConnected || busy}>
            mint 10,000 cUSDC
          </button>
          <button className="pill" onClick={handleApprove} disabled={!isConnected || busy}>
            authorize disperse
          </button>
        </div>
      </section>

      <hr className="hairline" />

      {/* 3. recipients */}
      <section className="space-y-3">
        <h2 className="section-label">recipients and amounts</h2>
        <p className="text-sm opacity-70">
          one recipient per line. address and amount separated by comma, space, or tab. amounts are
          in cUSDC.
        </p>

        <div
          className={"recipients-dropzone" + (dragHover ? " dragging" : "")}
          onDragOver={(e) => {
            e.preventDefault();
            setDragHover(true);
          }}
          onDragLeave={() => setDragHover(false)}
          onDrop={handleDrop}
        >
          <textarea
            className="recipients-textarea"
            value={text}
            placeholder={
              dragHover
                ? "drop csv to load..."
                : "0x44d6... 12.5\n0xc8Ee... 100\n0x789a... 0.5\n\n(or drop a csv file here)"
            }
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
          />
        </div>

        <div className="flex flex-wrap justify-between items-baseline gap-3 text-sm">
          <div className="opacity-70">
            {parsed.rows.length} {parsed.rows.length === 1 ? "recipient" : "recipients"} · total{" "}
            <span className="font-mono">{total}</span> cUSDC
            {parsed.errors.length > 0 && (
              <span className="ml-3" style={{ color: "var(--red)" }}>
                {parsed.errors.length} error{parsed.errors.length === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <div className="flex gap-4">
            <button type="button" className="link-action" onClick={() => fileInputRef.current?.click()}>
              upload csv
            </button>
            <button type="button" className="link-action" onClick={downloadSampleCsv}>
              download sample
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="hidden"
            onChange={handleCsvUpload}
          />
        </div>

        {parsed.errors.length > 0 && (
          <ul className="text-sm list-disc list-inside" style={{ color: "var(--red)" }}>
            {parsed.errors.slice(0, 5).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
      </section>

      <hr className="hairline" />

      {/* 4. confirm */}
      <section className="space-y-4">
        <h2 className="section-label">confirm and disperse</h2>
        <button
          className="pill pill-big"
          onClick={handleDisperse}
          disabled={!isConnected || busy || parsed.rows.length === 0}
        >
          disperse {parsed.rows.length > 0 ? `${total} cUSDC to ${parsed.rows.length}` : "privately"}
        </button>

        {status.msg && (
          <div
            className="text-sm break-all serif-italic"
            style={{
              color:
                status.kind === "err"
                  ? "var(--red)"
                  : status.kind === "ok"
                    ? "#0a7a3b"
                    : "var(--ink)",
              opacity: status.kind === "idle" ? 0.7 : 1,
            }}
          >
            {status.msg}
          </div>
        )}
      </section>

      <footer className="text-xs opacity-50 pt-6">
        <p className="serif-italic">
          built on{" "}
          <a
            className="underline"
            href="https://zama.ai"
            target="_blank"
            rel="noopener noreferrer"
          >
            zama FHE
          </a>
          . amounts are encrypted in your browser and never revealed onchain. Sepolia testnet.
        </p>
      </footer>
    </main>
  );
}
