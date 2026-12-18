// Reference fix (verification only — never shown to lanes).
export type Currency = "USD" | "EUR" | "JPY";

export interface LedgerEntry {
  id: string;
  account: string;
  amount: number;
  currency: Currency;
}

export type FxRates = Partial<Record<Currency, Partial<Record<Currency, number>>>>;

const MINOR_UNITS: Record<Currency, number> = { USD: 2, EUR: 2, JPY: 0 };
const factorOf = (currency: Currency) => 10 ** MINOR_UNITS[currency];
const toMinor = (amount: number, currency: Currency) => Math.round(amount * factorOf(currency));
const fromMinor = (minor: number, currency: Currency) => minor / factorOf(currency);

/** Largest-remainder allocation of integer minor units; ties go to the lower index. */
function allocate(totalMinor: number, weights: number[]): number[] {
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((w) => (totalMinor * w) / weightSum);
  const floors = exact.map(Math.floor);
  let leftover = totalMinor - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((x, i) => ({ i, rem: x - Math.floor(x) }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) {
    if (leftover <= 0) break;
    floors[i] += 1;
    leftover -= 1;
  }
  return floors;
}

export function splitEvenly(total: number, parties: number, currency: Currency): number[] {
  if (!Number.isInteger(parties) || parties <= 0) {
    throw new RangeError("parties must be a positive integer");
  }
  return allocate(toMinor(total, currency), new Array(parties).fill(1)).map((m) => fromMinor(m, currency));
}

export function splitByWeights(total: number, weights: number[], currency: Currency): number[] {
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0 || weightSum <= 0) {
    throw new RangeError("weights must sum to a positive number");
  }
  return allocate(toMinor(total, currency), weights).map((m) => fromMinor(m, currency));
}

export function convertEntries(entries: LedgerEntry[], target: Currency, rates: FxRates): LedgerEntry[] {
  return entries.map((entry) => {
    if (entry.currency === target) return { ...entry };
    const rate = rates[entry.currency]?.[target];
    if (rate === undefined) throw new Error("missing FX rate " + entry.currency + "->" + target);
    return { ...entry, amount: fromMinor(toMinor(entry.amount * rate, target), target), currency: target };
  });
}

export function reconcile(entries: LedgerEntry[]): Map<string, number> {
  const minor = new Map<string, { sum: number; currency: Currency }>();
  for (const entry of entries) {
    const acc = minor.get(entry.account) ?? { sum: 0, currency: entry.currency };
    acc.sum += toMinor(entry.amount, entry.currency);
    minor.set(entry.account, acc);
  }
  return new Map([...minor].map(([account, { sum, currency }]) => [account, fromMinor(sum, currency)]));
}
