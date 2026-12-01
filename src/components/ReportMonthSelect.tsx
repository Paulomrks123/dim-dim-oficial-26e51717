import { useMemo } from "react";
import { Label } from "@/components/ui/label";
import { availableReportMonths } from "@/lib/report-month";
import { monthLabel, useStore } from "@/lib/store";

export function ReportMonthSelect({ id, value, onChange }: { id: string; value: string; onChange: (month: string) => void }) {
  const { transactions } = useStore();
  const months = useMemo(() => availableReportMonths(transactions), [transactions]);

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Mês do relatório</Label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground">
        {months.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
      </select>
      <p className="text-xs text-muted-foreground">O arquivo incluirá somente os lançamentos e totais deste mês.</p>
    </div>
  );
}
