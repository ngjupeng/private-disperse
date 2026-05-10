"use client";

export const dynamic = "force-dynamic";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount, useConnect, usePublicClient } from "wagmi";
import { injected } from "wagmi/connectors";
import { formatUnits } from "viem";

import { USDC_DECIMALS } from "@/lib/contracts";
import { fetchUserTransfers, type ScanReport, type TransferEvent } from "@/lib/events";
import { decryptConfidentialUsdcHandles } from "@/lib/balances";
import { getWalletClientNow } from "@/lib/wallet";

type Row = TransferEvent & {
  direction: "out" | "in" | "self";
  counterparty: `0x${string}`;
  clear?: bigint;
};

function shortHash(h: string) {
  return `${h.slice(0, 10)}...${h.slice(-6)}`;
}
function shortAddr(a: string) {
  return `${a.slice(0, 6)}...${a.slice(-4)}`;
}

export default function AccountingPage() {
  const { address, isConnected } = useAccount();
  const { connect } = useConnect();
  const publicClient = usePublicClient();

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [decrypting, setDecrypting] = useState(false);
  const [report, setReport] = useState<ScanReport | null>(null);

  const load = useCallback(async () => {
    if (!publicClient || !address) return;
    setLoading(true);
    setError(null);
    try {
      const events = await fetchUserTransfers(publicClient, address, {
        onReport: setReport,
      });
      const toRow = (e: TransferEvent): Row => {
        const direction: Row["direction"] =
          e.from.toLowerCase() === e.to.toLowerCase()
            ? "self"
            : e.from.toLowerCase() === address.toLowerCase()
              ? "out"
              : "in";
        const counterparty = direction === "out" ? e.to : e.from;
        return { ...e, direction, counterparty };
      };
      setRows(events.map(toRow));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [publicClient, address]);

  useEffect(() => {
    void load();
  }, [load]);

  const revealed = rows.filter((r) => r.clear !== undefined);
  const totalIn = useMemo(
    () => revealed.filter((r) => r.direction === "in").reduce((a, b) => a + (b.clear ?? 0n), 0n),
    [revealed],
  );
  const totalOut = useMemo(
    () => revealed.filter((r) => r.direction === "out").reduce((a, b) => a + (b.clear ?? 0n), 0n),
    [revealed],
  );

  async function revealOne(row: Row) {
    if (!address) return;
    setDecrypting(true);
    setError(null);
    try {
      const wc = await getWalletClientNow();
      const out = await decryptConfidentialUsdcHandles({
        handles: [row.encAmount],
        userAddress: address,
        walletClient: wc,
      });
      setRows((prev) =>
        prev.map((r) =>
          r.encAmount === row.encAmount && r.txHash === row.txHash
            ? { ...r, clear: out[row.encAmount] }
            : r,
        ),
      );
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("reveal failed", e);
      setError((e as Error).message);
    } finally {
      setDecrypting(false);
    }
  }

  async function revealAll() {
    if (!address) return;
    const toReveal = rows.filter((r) => r.clear === undefined).map((r) => r.encAmount);
    if (toReveal.length === 0) return;
    setDecrypting(true);
    setError(null);
    try {
      const wc = await getWalletClientNow();
      const out = await decryptConfidentialUsdcHandles({
        handles: toReveal,
        userAddress: address,
        walletClient: wc,
      });
      setRows((prev) =>
        prev.map((r) => (r.clear === undefined && out[r.encAmount] !== undefined ? { ...r, clear: out[r.encAmount] } : r)),
      );
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("reveal all failed", e);
      setError((e as Error).message);
    } finally {
      setDecrypting(false);
    }
  }

  function downloadAuditReport() {
    const header = ["block", "tx_hash", "direction", "from", "to", "amount_cusdc", "enc_handle"];
    const lines = [
      `# Private Disperse audit report for ${address}`,
      `# generated ${new Date().toISOString()}`,
      `# decrypted rows: ${revealed.length} / ${rows.length}`,
      header.join(","),
      ...rows.map((r) =>
        [
          r.blockNumber.toString(),
          r.txHash,
          r.direction,
          r.from,
          r.to,
          r.clear !== undefined ? formatUnits(r.clear, USDC_DECIMALS) : "[encrypted]",
          r.encAmount,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-report-${address?.slice(0, 8)}-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-w-0 max-w-4xl mx-auto px-6 py-12 space-y-8">
      <header className="space-y-2">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="display text-5xl">accounting</h1>
          <Link href="/" className="link-action">
            ← back to disperse
          </Link>
        </div>
        <p className="text-lg">
          <span className="serif-italic">noun</span> a complete record of your confidential cUSDC
          activity. <span className="serif-italic">reveal</span> individual rows for a regulator, or
          export the whole audit trail.
        </p>
      </header>

      <hr className="hairline" />

      {!isConnected ? (
        <section className="space-y-3">
          <h2 className="section-label">connect to wallet</h2>
          <button className="pill" onClick={() => connect({ connector: injected() })}>
            Injected
          </button>
        </section>
      ) : (
        <>
          <section className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm opacity-70">
              {loading
                ? "loading transfers..."
                : `${rows.length} transfer${rows.length === 1 ? "" : "s"} · ${revealed.length} revealed`}
              {revealed.length > 0 && (
                <span>
                  {" · "}
                  <span style={{ color: "#0a7a3b" }}>
                    +{formatUnits(totalIn, USDC_DECIMALS)} in
                  </span>
                  {" / "}
                  <span style={{ color: "var(--red)" }}>
                    -{formatUnits(totalOut, USDC_DECIMALS)} out
                  </span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <button className="pill" onClick={load} disabled={loading}>
                refresh
              </button>
              <button
                className="pill"
                onClick={revealAll}
                disabled={decrypting || loading || rows.every((r) => r.clear !== undefined)}
              >
                {decrypting ? "revealing..." : "reveal all"}
              </button>
              <button className="pill" onClick={downloadAuditReport} disabled={rows.length === 0}>
                download audit csv
              </button>
            </div>
          </section>

          {error && (
            <p className="text-sm" style={{ color: "var(--red)" }}>
              {error}
            </p>
          )}

          {report && (
            <div
              className="text-xs opacity-60 font-mono"
              style={{ borderLeft: "2px solid var(--ink)", paddingLeft: 10 }}
            >
              <div>contract: {report.contract}</div>
              <div>
                scanned blocks {report.fromBlock.toString()} → {report.toBlock.toString()}
              </div>
              <div>
                matched Transfer(address,address,bytes32): {report.matchedCount}
              </div>
              {report.matchedCount === 0 && report.anyLogsAtAddress > 0 && (
                <div className="mt-2" style={{ color: "var(--red)" }}>
                  found {report.anyLogsAtAddress} log(s) at this contract but none match the new
                  Transfer signature. your deployed contract emits an older event shape. redeploy
                  with <code>npm run bootstrap</code> (or <code>npm run deploy:sepolia</code> and
                  update <code>web/.env.local</code>) so the Transfer event carries the encrypted
                  amount.
                </div>
              )}
            </div>
          )}

          <section>
            {rows.length === 0 && !loading ? (
              <p className="serif-italic opacity-70">
                no transfers yet. head to the{" "}
                <Link href="/" className="underline">
                  main page
                </Link>{" "}
                and disperse something.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr
                      className="text-left serif-italic"
                      style={{ borderBottom: "2px solid var(--ink)" }}
                    >
                      <th className="py-2 pr-4">block</th>
                      <th className="py-2 pr-4">tx</th>
                      <th className="py-2 pr-4">direction</th>
                      <th className="py-2 pr-4">counterparty</th>
                      <th className="py-2 pr-4 text-right">amount (cUSDC)</th>
                      <th className="py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const explorerTx = `https://sepolia.etherscan.io/tx/${r.txHash}`;
                      const explorerAddr = `https://sepolia.etherscan.io/address/${r.counterparty}`;
                      return (
                        <tr
                          key={`${r.txHash}-${r.logIndex}`}
                          style={{ borderBottom: "1px solid color-mix(in srgb, var(--ink) 10%, transparent)" }}
                        >
                          <td className="py-2 pr-4 font-mono">{r.blockNumber.toString()}</td>
                          <td className="py-2 pr-4 font-mono">
                            <a className="underline" href={explorerTx} target="_blank" rel="noopener noreferrer">
                              {shortHash(r.txHash)}
                            </a>
                          </td>
                          <td className="py-2 pr-4 serif-italic">
                            {r.direction === "out" ? "sent" : r.direction === "in" ? "received" : "self"}
                          </td>
                          <td className="py-2 pr-4 font-mono">
                            <a className="underline" href={explorerAddr} target="_blank" rel="noopener noreferrer">
                              {shortAddr(r.counterparty)}
                            </a>
                          </td>
                          <td className="py-2 pr-4 text-right font-mono">
                            {r.clear !== undefined ? (
                              <span style={{ color: r.direction === "out" ? "var(--red)" : "#0a7a3b" }}>
                                {r.direction === "out" ? "-" : "+"}
                                {formatUnits(r.clear, USDC_DECIMALS)}
                              </span>
                            ) : (
                              <span className="opacity-50">[encrypted]</span>
                            )}
                          </td>
                          <td className="py-2 text-right">
                            {r.clear === undefined ? (
                              <button
                                type="button"
                                className="link-action"
                                onClick={() => revealOne(r)}
                                disabled={decrypting}
                              >
                                reveal
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <footer className="text-xs opacity-50 pt-6">
        <p className="serif-italic">
          regulator workflow: reveal only the rows under review with one signature per batch, export
          CSV with the cleartext amounts attached to their permanent tx hashes. the chain stays
          private for everyone else.
        </p>
      </footer>
    </main>
  );
}
