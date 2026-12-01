import { incomeShare } from "./income-share";
import { monthLabel } from "./store";
import { buildReport, money, type ReportBlock, type ReportState } from "./report-data";

/** CSV with the same spreadsheet layout as the PDF (Excel pt-BR: ';' separator, BOM). */
export function createFinancialCsv(state: ReportState, month?: string): Blob {
  const { months, blocks, goals } = buildReport(state, month ? { month } : {});
  const head = months.map((m) => `${monthLabel(m).slice(0, 3).toUpperCase()}/${m.slice(0, 4)}`);
  const rows: string[][] = [["PLANILHA FINANCEIRA — MEU DIM DIM"], [`Emitido em ${new Date().toLocaleDateString("pt-BR")}`], [], ["Categoria", "Item", ...head]];
  const appendBlock = (b: ReportBlock) => {
    rows.push([b.title, b.note]);
    for (const r of b.rows) rows.push(["", r.label, ...r.values.map(money)]);
    if (b.total) rows.push(["", "TOTAL", ...b.total.map(money)]);
    for (const e of b.extra) rows.push(["", e.label, ...e.values]);
    rows.push([]);
  };
  const summary = blocks.find((b) => b.title === "RESUMO");
  for (const b of blocks) if (b !== summary) appendBlock(b);
  if (goals.length) { rows.push(["METAS"], ["Meta", "Objetivo", "Guardado", "Progresso"], ...goals, []); }

  const selectedMonth = months[months.length - 1] ?? "";
  const chart = incomeShare(state.transactions, state.categories, selectedMonth);
  rows.push(["RECEITA X CATEGORIAS"], [`${monthLabel(selectedMonth)} · Receita ${money(chart.income)}`], ["Categoria", "Valor", "% da receita"]);
  for (const row of chart.rows) rows.push([row.name, money(row.value), `${row.pct}%`]);
  rows.push(["Total gasto", money(chart.spent), `${chart.spentPct}%`], ["Sobra", money(chart.left)]);

  rows.push([]);
  if (summary) appendBlock(summary);

  const esc = (c: string) => `"${c.replace(/"/g, '""')}"`;
  return new Blob(["\ufeff" + rows.map((r) => r.map(esc).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
}
