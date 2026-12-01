import { monthKey, monthLabel, type Transaction } from "./store";

export function availableReportMonths(transactions: readonly Transaction[], now: Date = new Date()) {
  return [...new Set([monthKey(now), ...transactions.map((t) => monthKey(t.date))])]
    .sort((a, b) => b.localeCompare(a));
}

export function reportMonthSlug(month: string) {
  return monthLabel(month).toLocaleLowerCase("pt-BR").replace(/\s+/g, "-");
}
