import { describe, expect, it } from "vitest";
import { createFinancialCsv } from "@/lib/financial-csv";
import { buildReport, type ReportState } from "@/lib/report-data";

const state: ReportState = {
  name: "", goals: [], categories: [{ id: "c", name: "Compras", color: "#22c55e" }],
  transactions: [
    { id: "nov-income", type: "income", date: "2026-11-01", description: "Salário de novembro", amount: 4350 },
    { id: "nov-expense", type: "expense", date: "2026-11-17", description: "Mercado de novembro", amount: 290, categoryId: "c" },
    { id: "dec-income", type: "income", date: "2026-12-01", description: "Salário de dezembro", amount: 5000 },
    { id: "dec-expense", type: "expense", date: "2026-12-03", description: "Presente de dezembro", amount: 99, categoryId: "c" },
  ],
};

describe("Exportação de um único mês", () => {
  it("mantém somente novembro no modelo detalhado usado pelo PDF", () => {
    const report = buildReport(state, { individualTransactions: true, month: "2026-11" });
    const labels = report.blocks.flatMap((block) => block.rows.map((row) => row.label));
    expect(report.months).toEqual(["2026-11"]);
    expect(labels).toContain("Mercado de novembro");
    expect(labels).not.toContain("Presente de dezembro");
    expect(labels).not.toContain("Salário de dezembro");
    expect(report.blocks[1]?.total).toEqual([290]);
  });

  it("mantém somente dezembro e sua agregação no CSV", async () => {
    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(createFinancialCsv(state, "2026-12"));
    });
    expect(csv).toContain("DEZ/2026");
    expect(csv).toContain("Presente de dezembro");
    expect(csv).not.toContain("NOV/2026");
    expect(csv).not.toContain("Mercado de novembro");
    expect(csv).not.toContain("Salário de novembro");
  });

  it("encerra o CSV com o resumo após os dados do gráfico e preserva os totais", async () => {
    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(createFinancialCsv(state, "2026-12"));
    });
    const summaryAt = csv.lastIndexOf('"RESUMO"');
    const chartAt = csv.indexOf('"RECEITA X CATEGORIAS"');
    expect(summaryAt).toBeGreaterThan(csv.indexOf("Presente de dezembro"));
    expect(chartAt).toBeGreaterThan(csv.indexOf("Presente de dezembro"));
    expect(summaryAt).toBeGreaterThan(chartAt);
    expect(csv.slice(summaryAt)).not.toContain("Sobra");
    expect(csv).toContain("R$ 4.901,00");
    expect(csv).toContain('"Compras";"R$ 99,00";"2%"');
    expect(csv).toContain('"Total gasto";"R$ 99,00";"2%"');
  });

  it("preserva um mês escolhido mesmo quando ele não tem lançamentos", () => {
    const report = buildReport(state, { month: "2026-10" });
    expect(report.months).toEqual(["2026-10"]);
    expect(report.blocks[0]?.total).toEqual([0]);
    expect(report.blocks[1]?.total).toEqual([0]);
  });
});
