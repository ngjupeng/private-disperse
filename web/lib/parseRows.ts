import { isAddress, parseUnits } from "viem";
import { USDC_DECIMALS } from "./contracts";

export type Row = { address: `0x${string}`; amountUnits: bigint; display: string };
export type ParseResult = { rows: Row[]; errors: string[]; totalUnits: bigint };

/**
 * Parses the disperse.app-style textarea. Each non-empty line is
 *   `0xAddress<sep>amount`
 * where <sep> is whitespace, comma, semicolon, or tab. Amount is in human units
 * (decimal), converted to token base units using USDC_DECIMALS.
 */
export function parseRows(text: string): ParseResult {
  const rows: Row[] = [];
  const errors: string[] = [];
  let totalUnits = 0n;

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    // Strip inline "# comment" (but not inside an address, which can't contain #).
    const line = lines[i].split("#")[0].trim();
    if (!line) continue;
    // Skip CSV header rows like "address,amount".
    if (/^(address|recipient|wallet)[\s,;\t]+(amount|value|tokens?)/i.test(line)) continue;
    const parts = line.split(/[\s,;\t]+/).filter(Boolean);
    if (parts.length !== 2) {
      errors.push(`line ${i + 1}: expected "address amount", got "${line}"`);
      continue;
    }
    const [addrRaw, amtRaw] = parts;
    if (!isAddress(addrRaw)) {
      errors.push(`line ${i + 1}: invalid address ${addrRaw}`);
      continue;
    }
    let units: bigint;
    try {
      units = parseUnits(amtRaw, USDC_DECIMALS);
    } catch {
      errors.push(`line ${i + 1}: invalid amount ${amtRaw}`);
      continue;
    }
    if (units <= 0n) {
      errors.push(`line ${i + 1}: amount must be > 0`);
      continue;
    }
    rows.push({ address: addrRaw as `0x${string}`, amountUnits: units, display: amtRaw });
    totalUnits += units;
  }

  return { rows, errors, totalUnits };
}
