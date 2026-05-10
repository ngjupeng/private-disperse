/**
 * Generate a small sample CSV with realistic-looking payroll rows. Addresses
 * are random (not real), so reviewers can paste and see the flow without
 * worrying about sending to a live account.
 */
export function generateSampleCsv(): string {
  const rows = [
    { address: randomAddress(), amount: "1500.00", note: "payroll: alice" },
    { address: randomAddress(), amount: "1200.50", note: "payroll: bob" },
    { address: randomAddress(), amount: "1800.00", note: "payroll: carol" },
    { address: randomAddress(), amount: "650.25", note: "payroll: dan" },
    { address: randomAddress(), amount: "850.00", note: "payroll: eve" },
  ];
  // Total 6000.75 cUSDC, fits comfortably inside the 10,000 mint.
  const lines = [
    "# Private Disperse sample CSV, replace with real recipient addresses",
    "# amounts are in cUSDC (6 decimals), total is 6000.75 (fits the 10,000 mint)",
    "address,amount",
    ...rows.map((r) => `${r.address},${r.amount}  # ${r.note}`),
  ];
  return lines.join("\n") + "\n";
}

function randomAddress(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  let hex = "0x";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");
  return hex;
}

export function downloadSampleCsv() {
  const csv = generateSampleCsv();
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "private-disperse-sample.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
