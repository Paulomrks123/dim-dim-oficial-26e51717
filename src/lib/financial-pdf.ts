import { jsPDF } from "jspdf";
import { monthLabel } from "./store";
import { buildReport, money, reportItemDate, type ReportBlock, type ReportState } from "./report-data";

import { defaultPdfOptions, type PdfOptions } from "./pdf-options";
import { incomeShare } from "./income-share";
export { defaultPdfOptions, type PdfOptions } from "./pdf-options";
const SCALE = { normal: 1.365, large: 1.82, xlarge: 2.275 } as const; // +30% em toda a escala do PDF
const THEMES = {
  high: { ink: "#000000", muted: "#111827", grid: "#000000", head: "#000000", band: "#062f42", bandText: "#ffffff", brand: "#6ee7b7", fill: 0.78, line: 1 },
  standard: { ink: "#111827", muted: "#4b5563", grid: "#6b7280", head: "#1f2937", band: "#bfdbfe", bandText: "#0f172a", brand: "#0f766e", fill: 0.88, line: 0.65 },
} as const;
const DARK = {
  background: "#070b1d", panel: "#11182e", grid: "#455574", text: "#f8fafc", muted: "#c4cee0",
  cyan: "#45e6f2", income: "#43e6a4", expense: "#ff9877", danger: "#ff2020", track: "#19243d",
} as const;

const hexRgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const toHex = (c: number[]) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
const tint = (hex: string, k: number) => toHex(hexRgb(hex).map((v) => Math.round(v + (255 - v) * k)));
const shade = (hex: string, max: number) => {
  let c = hexRgb(hex);
  const lum = () => c.reduce((a, v, i) => a + ([0.2126, 0.7152, 0.0722][i] ?? 0) * ((v / 255) <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), 0);
  while (lum() > max) c = c.map((v) => Math.round(v * 0.9));
  return toHex(c);
};
async function font(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("Font unavailable");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

export async function createFinancialPdf(state: ReportState, options: PdfOptions & { month?: string } = defaultPdfOptions): Promise<Blob> {
  const [regular, bold] = await Promise.all([font("/fonts/report-regular.ttf"), font("/fonts/report-bold.ttf")]);
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: options.orientation, compress: true });
  pdf.addFileToVFS("Report.ttf", regular); pdf.addFont("Report.ttf", "Report", "normal");
  pdf.addFileToVFS("ReportBold.ttf", bold); pdf.addFont("ReportBold.ttf", "Report", "bold");
  pdf.setProperties({ title: "Meu Dim Dim — Planilha financeira", author: "Meu Dim Dim", subject: "Gastos por categoria, receitas, limites e metas" });
  const T = THEMES[options.contrast], k = SCALE[options.textSize];
  const { months, blocks, goals } = buildReport(state, { individualTransactions: true, ...(options.month ? { month: options.month } : {}) });
  const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
  const M = Math.round(24 * k), rowH = Math.round(32 * k), pad = Math.round(8 * k);
  const labelW = Math.round((W - M * 2) * (months.length === 1 ? 0.62 : 0.46));
  const tableX = M, colX = tableX + labelW, colW = (W - M - colX) / months.length;
  const fs = (n: number) => n * k, base = rowH / 2 + fs(15) * 0.35;
  let y = 0;
  type W8 = "normal" | "bold";
  const txt = (v: string, x: number, top: number, size: number, tone: string = T.ink, w: W8 = "normal", align: "left" | "right" | "center" = "left") => {
    pdf.setFont("Report", w); pdf.setFontSize(size); pdf.setTextColor(tone); pdf.text(v, x, top, { align });
  };
  const sizeFor = (v: string, max: number, size: number, w: W8) => { // shrink until it fits the cell
    pdf.setFont("Report", w); let s = size;
    while (s > 5) { pdf.setFontSize(s); if (pdf.getTextWidth(v) <= max) break; s -= 0.5; }
    return s;
  };
  const fit = (v: string, max: number, size: number, w: W8 = "normal") => {
    pdf.setFont("Report", w); pdf.setFontSize(size);
    let s = v; while (s.length > 1 && pdf.getTextWidth(s) > max) s = s.slice(0, -1);
    return s === v ? v : s.slice(0, -1) + "…";
  };
  const value = (v: string, x: number, top: number, w: W8, align: "right" | "center", tone: string = T.ink, height = rowH) => {
    const size = sizeFor(v, colW - pad * 2, fs(15), w);
    txt(v, align === "right" ? x + colW - pad : x + colW / 2, top + height / 2 + size * 0.35, size, tone, w, align);
  };
  const page = (first = false) => {
    if (!first) { pdf.addPage(); y = M; return; }
    const bandH = Math.round(52 * Math.max(k, 0.85));
    pdf.setFillColor(T.band); pdf.rect(M, 20, W - M * 2, bandH, "F");
    txt("PLANILHA FINANCEIRA", W - M - 12, 20 + bandH / 2 + fs(28) * 0.35, sizeFor("PLANILHA FINANCEIRA", W * 0.55, fs(28), "bold"), T.bandText, "bold", "right");
    txt("MEU DIM DIM", M + 12, 20 + bandH / 2 + fs(16) * 0.35, fs(16), T.brand, "bold");
    y = 20 + bandH + 12 * k;
    pdf.setFillColor(T.head); pdf.rect(colX, y, colW * months.length, rowH, "F");
    months.forEach((m, i) => value(`${monthLabel(m).slice(0, 3).toUpperCase()}/${m.slice(0, 4)}`, colX + colW * i, y, "bold", "center", "#ffffff"));
    y += rowH + 8 * k;
  };
  const cell = (x: number, top: number, w: number, fill?: string, height = rowH) => {
    if (fill) { pdf.setFillColor(fill); pdf.rect(x, top, w, height, "F"); }
    pdf.setDrawColor(T.grid); pdf.setLineWidth(T.line); pdf.rect(x, top, w, height);
  };
  const footerRoom = 40 * k;
  const drawBlock = (b: ReportBlock) => {
    pdf.setFont("Report", "bold"); pdf.setFontSize(fs(18));
    const headingLines: string[] = pdf.splitTextToSize(b.title, W - M * 2 - pad * 2);
    const headingHeight = headingLines.length * fs(18) * 1.2 + fs(14) * 1.4 + pad;
    pdf.setFont("Report", "normal"); pdf.setFontSize(fs(15));
    const rows = b.rows.map((r) => {
      const description = r.date ? `${reportItemDate(r.date)} · ${r.label}` : r.label;
      const lines: string[] = pdf.splitTextToSize(description, labelW - pad * 2);
      return { ...r, lines, height: Math.max(rowH, lines.length * fs(15) * 1.2 + pad * 2) };
    });
    const blockHeight = headingHeight + 10 * k + rows.reduce((sum, r) => sum + r.height, 0) + ((b.total ? 1 : 0) + b.extra.length) * rowH + 12 * k;
    if (y + Math.min(blockHeight, headingHeight + 10 * k + (rows[0]?.height ?? rowH)) > H - footerRoom || (blockHeight <= H - M - footerRoom && y + blockHeight > H - footerRoom)) page();
    const side = shade(b.tone, options.contrast === "high" ? 0.12 : 0.2), fill = tint(b.tone, T.fill);
    // Categoria em texto independente, acima da tabela (fora do bloco).
    headingLines.forEach((line, i) => txt(line, M + pad, y + fs(18) + i * fs(18) * 1.2, fs(18), side, "bold"));
    txt(b.note, W - M - pad, y + headingLines.length * fs(18) * 1.2 + fs(14), sizeFor(b.note, W - M * 2 - pad * 2, fs(14), "normal"), T.muted, "normal", "right");
    y += headingHeight;
    pdf.setFillColor(options.contrast === "high" ? side : tint(b.tone, 0.45));
    pdf.rect(M, y, W - M * 2, 10 * k, "F");
    y += 10 * k;
    for (const r of rows) {
      if (y + r.height > H - footerRoom) page();
      cell(tableX, y, labelW, undefined, r.height);
      const textTop = y + (r.height - r.lines.length * fs(15) * 1.2) / 2 + fs(15);
      r.lines.forEach((line, i) => txt(line, tableX + pad, textTop + i * fs(15) * 1.2, fs(15)));
      r.values.forEach((v, i) => { cell(colX + colW * i, y, colW, undefined, r.height); value(money(v), colX + colW * i, y, "normal", "right", v ? T.ink : T.muted, r.height); });
      y += r.height;
    }
    const strong = (label: string, values: string[], align: "right" | "center") => {
      if (y + rowH > H - footerRoom) page();
      cell(tableX, y, labelW, fill); txt(label, tableX + labelW - pad, y + base, sizeFor(label, labelW - pad * 2, fs(15), "bold"), T.ink, "bold", "right");
      values.forEach((v, i) => { cell(colX + colW * i, y, colW, fill); value(v, colX + colW * i, y, "bold", align); });
      y += rowH;
    };
    if (b.total) strong("TOTAL", b.total.map(money), "right");
    for (const e of b.extra) strong(e.label, e.values, "center");
    y += 12 * k;
  };
  const darkPages = new Set<number>();
  const startDarkPage = () => {
    page();
    pdf.setFillColor(DARK.background); pdf.rect(0, 0, W, H, "F");
    darkPages.add(pdf.getNumberOfPages());
    y = M;
  };
  const darkCell = (x: number, top: number, w: number, fill: string = DARK.panel, height = rowH) => {
    pdf.setFillColor(fill); pdf.rect(x, top, w, height, "F");
    pdf.setDrawColor(DARK.grid); pdf.setLineWidth(Math.max(T.line, 0.65)); pdf.rect(x, top, w, height);
  };

  page(true);
  const summary = blocks.find((b) => b.title === "RESUMO");
  blocks.filter((b) => b !== summary).forEach(drawBlock);
  if (goals.length) {
    if (y + fs(28) + rowH * 2 > H - footerRoom) page();
    txt("METAS", M, y + fs(16), fs(20), T.ink, "bold"); y += fs(28);
    const total = W - M * 2, cols = [M, M + total * 0.38, M + total * 0.58, M + total * 0.78, W - M];
    const span = (i: number) => (cols[i + 1] ?? 0) - (cols[i] ?? 0);
    const header = () => { ["Meta", "Objetivo", "Guardado", "Progresso"].forEach((h, i) => { pdf.setFillColor(T.head); pdf.rect(cols[i] ?? 0, y, span(i), rowH, "F"); txt(h, (cols[i] ?? 0) + pad, y + base, sizeFor(h, span(i) - pad * 2, fs(15), "bold"), "#ffffff", "bold"); }); y += rowH; };
    header();
    for (const g of goals) {
      if (y + rowH > H - footerRoom) { page(); header(); }
      g.forEach((v, i) => { cell(cols[i] ?? 0, y, span(i)); txt(i ? v : fit(v, span(i) - pad * 2, fs(15)), (cols[i] ?? 0) + pad, y + base, i ? sizeFor(v, span(i) - pad * 2, fs(15), "normal") : fs(15)); });
      y += rowH;
    }
  }

  // O gráfico precede o resumo, que encerra o documento em uma página escura.
  if (summary) {
    startDarkPage();
    const mk = months[months.length - 1] ?? "";
    const d = incomeShare(state.transactions, state.categories, mk);
    const barH = 12 * k, gap = 8 * k, lineH = fs(15) * 1.2;
    y += 18 * k;
    if (y + fs(70) > H - footerRoom) startDarkPage();
    txt("RECEITA X CATEGORIAS", M, y + fs(20), sizeFor("RECEITA X CATEGORIAS", W - M * 2, fs(23), "bold"), DARK.text, "bold");
    y += fs(32);
    const head = `${monthLabel(mk)} · Receita ${money(d.income)}`;
    txt(head, M, y + fs(15), sizeFor(head, W - M * 2, fs(16), "bold"), DARK.cyan, "bold");
    y += fs(16) * 1.4 + 6 * k;
    const full = W - M * 2;
    for (const r of d.rows) {
      const right = `${money(r.value)} · ${r.pct}%`;
      const color = tint(r.color, 0.32);
      pdf.setFont("Report", "bold"); pdf.setFontSize(fs(15));
      const rw = pdf.getTextWidth(right) + pad;
      const stacked = full - rw - pad < fs(15) * 10;
      const lines: string[] = pdf.splitTextToSize(r.name.toUpperCase(), stacked ? full : full - rw - pad);
      const textLines = lines.length + (stacked ? 1 : 0);
      const h = textLines * lineH + 4 * k + barH + gap;
      if (y + h > H - footerRoom) startDarkPage();
      lines.forEach((l, i) => txt(l, M, y + fs(15) + i * lineH, fs(15), color, "bold"));
      txt(right, W - M, y + fs(15) + (stacked ? lines.length * lineH : 0), sizeFor(right, stacked ? full : full * 0.52, fs(15), "bold"), color, "bold", "right");
      y += textLines * lineH + 4 * k;
      pdf.setFillColor(DARK.track); pdf.rect(M, y, full, barH, "F");
      pdf.setFillColor(color); pdf.rect(M, y, full * Math.min(100, r.pct) / 100, barH, "F");
      pdf.setDrawColor(DARK.grid); pdf.setLineWidth(Math.max(T.line, 0.65)); pdf.rect(M, y, full, barH);
      y += barH + gap;
    }
    if (!d.rows.length) { txt("Sem despesas no mês.", M, y + fs(15), fs(15), DARK.muted); y += lineH + gap; }
    const sum = (label: string, v: string, tone: string, negative = false) => {
      if (y + rowH > H - footerRoom) startDarkPage();
      darkCell(M, y, full);
      if (negative) { pdf.setFillColor(DARK.danger); pdf.rect(colX, y, W - M - colX, rowH, "F"); }
      txt(label, M + pad, y + base, fs(15), DARK.text, "bold");
      txt(v, W - M - pad, y + base, sizeFor(v, W - M - colX - pad * 2, fs(15), "bold"), negative ? DARK.text : tone, "bold", "right");
      y += rowH;
    };
    sum("Total gasto", `${money(d.spent)} · ${d.spentPct}%`, d.spentPct > 100 ? DARK.expense : DARK.text);
    sum("Sobra", money(d.left), d.left < 0 ? DARK.text : DARK.income, d.left < 0);

    startDarkPage();
    const summaryTitleSize = sizeFor("RESUMO", W - M * 2, fs(24), "bold");
    pdf.setFont("Report", "bold"); pdf.setFontSize(summaryTitleSize);
    const noteRoom = W - M * 2 - pdf.getTextWidth("RESUMO") - 20 * k;
    const stackedNote = noteRoom < fs(15) * 10;
    txt("RESUMO", M, y + fs(22), summaryTitleSize, DARK.cyan, "bold");
    if (stackedNote) {
      txt(summary.note, M, y + fs(22) + fs(24), sizeFor(summary.note, W - M * 2, fs(16), "normal"), DARK.muted);
      y += fs(58) + 8 * k;
    } else {
      txt(summary.note, W - M, y + fs(20), sizeFor(summary.note, noteRoom, fs(16), "normal"), DARK.muted, "normal", "right");
      y += fs(34) + 8 * k;
    }
    pdf.setFillColor(DARK.cyan); pdf.rect(M, y, W - M * 2, Math.max(2, 2 * k), "F");
    y += 10 * k;
    const income = summary.rows.find((r) => r.label === "Receitas")?.values ?? months.map(() => 0);
    const expense = summary.rows.find((r) => r.label === "Despesas")?.values ?? months.map(() => 0);
    const balance = summary.extra.find((e) => e.label === "SALDO")?.values ?? months.map(() => money(0));
    const spentPct = summary.extra.find((e) => e.label === "% Gasto da Receita")?.values ?? months.map(() => "0%");
    const summaryRow = (label: string, values: string[], tone: string, negative: boolean[] = []) => {
      if (y + rowH > H - footerRoom) startDarkPage();
      darkCell(tableX, y, labelW);
      const align = label === "SALDO" ? "right" : "left";
      txt(label, align === "right" ? tableX + labelW - pad : tableX + pad, y + base, sizeFor(label, labelW - pad * 2, fs(15), "bold"), DARK.text, "bold", align);
      months.forEach((_, i) => {
        const isNegative = negative[i] ?? false;
        darkCell(colX + colW * i, y, colW, isNegative ? DARK.danger : DARK.panel);
        value(values[i] ?? "", colX + colW * i, y, "bold", "right", isNegative ? DARK.text : tone);
      });
      y += rowH;
    };
    summaryRow("Receitas", income.map(money), DARK.income);
    summaryRow("Despesas", expense.map(money), DARK.expense);
    summaryRow("SALDO", balance, DARK.income, months.map((_, i) => (income[i] ?? 0) - (expense[i] ?? 0) < 0));
    summaryRow("% Gasto da Receita", spentPct, DARK.expense);
  }
  const n = pdf.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    pdf.setPage(i);
    const footerTone = darkPages.has(i) ? DARK.muted : T.muted;
    const footerY = H - 14 * k, pageLabel = `${i} / ${n}`;
    pdf.setFont("Report", "normal"); pdf.setFontSize(fs(13));
    const pageLabelWidth = pdf.getTextWidth(pageLabel);
    const footerText = `Meu Dim Dim · Emitido em ${new Date().toLocaleDateString("pt-BR")}${state.name ? " · " + state.name : ""}`;
    txt(fit(footerText, W - M * 2 - pageLabelWidth - 16 * k, fs(13)), M, footerY, fs(13), footerTone);
    txt(pageLabel, W - M, footerY, fs(13), footerTone, "normal", "right");
  }
  return pdf.output("blob");
}
