import { inr } from "@/lib/api";

// User's rule (Jun 2026): CREDIT = paisa AAYA · DEBIT = paisa GAYA — poore software me.
//   Party ledger (Tally jaisa) : Credit = party NE diya (paisa aaya)  · Debit = party KO diya / udhaar / sale bill (paisa gaya)
//                                Balance > 0 → "Dr" (party se LENA) · Balance < 0 → "Cr" (party ko DENA)
//   Cash / Bank (passbook)     : Credit = paisa AAYA (receipt) · Debit = paisa GAYA (payment)
//                                Balance > 0 → "Cr" (paisa HAI) · Balance < 0 → "Dr" (overdraft)
// Internal numbers are unchanged: +ve = party owes us / cash in hand. Trial Balance / Balance Sheet / Opening Balance stay standard.
export const drcr = (n, isCash = false) => (n > 0 ? (isCash ? "Cr" : "Dr") : n < 0 ? (isCash ? "Dr" : "Cr") : "");
export const fmtBal = (n, rupee = true, isCash = false) => `${rupee ? "₹ " : ""}${inr(Math.abs(n || 0))} ${drcr(n, isCash)}`.trim();
export const LEGEND_PARTY = "CR = PARTY NE DIYA (paisa aaya) · DR = PARTY KO DIYA (paisa gaya) · BAKI DR = LENA · CR = DENA";
export const LEGEND_CASH = "CR = PAISA AAYA / ACCOUNT ME BAKI · DR = PAISA GAYA / OVERDRAFT";

// Column headings: cash/bank ledger → gaya/aaya; party ledger → party ko diya / party ne diya
export const COL_DEBIT = (isCash) => (isCash ? "Debit (Gaya)" : "Debit (Party ko diya)");
export const COL_CREDIT = (isCash) => (isCash ? "Credit (Aaya)" : "Credit (Party ne diya)");

// Ledger rows are built with debit = "balance badhta" (party ko diya / cash aaya). For cash/bank ledgers swap the two
// columns for display so Credit = aaya, Debit = gaya (balance numbers untouched).
export const passbookRows = (rows, isCash) => (!isCash ? rows : rows.map((r) => ({
  ...r, debit: r.credit, credit: r.debit,
  memo: r.memo ? { ...r.memo, side: r.memo.side === "credit" ? "debit" : "credit" } : r.memo,
})));
