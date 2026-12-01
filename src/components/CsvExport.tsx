import { useState } from "react";
import { Download, FileSpreadsheet, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCloudSync } from "./CloudSync";
import { ReportMonthSelect } from "./ReportMonthSelect";
import { getState, monthKey } from "@/lib/store";
import { createFinancialCsv } from "@/lib/financial-csv";
import { deliverFile } from "@/lib/download";
import { reportMonthSlug } from "@/lib/report-month";

export function CsvExport({ className = "w-full justify-start gap-3" }: { className?: string }) {
  const { status, session } = useCloudSync();
  const [open, setOpen] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [month, setMonth] = useState(monthKey(new Date()));
  const [filename, setFilename] = useState("");
  const ready = status === "saved" && !!session;

  const prepare = () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      const { name, transactions, categories, goals } = getState();
      const file = createFinancialCsv({ name, transactions: [...transactions], categories: [...categories], goals: [...goals] }, month);
      setBlob(file);
      setFilename(`meu-dim-dim-${reportMonthSlug(month)}.csv`);
    } catch {
      toast.error("Não foi possível preparar o CSV. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  const download = () => {
    if (!blob) return;
    void deliverFile(blob, filename)
      .then(() => setBlob(null))
      .catch(() => toast.error("Não foi possível baixar o CSV."));
  };

  return <>
    <Button type="button" variant="outline" className={className} disabled={!ready || busy}
      onClick={() => { setBlob(null); setOpen(true); }}
      title={ready ? "Exportar relatório de um mês em CSV" : "Aguarde seus dados serem salvos na nuvem"}>
      <FileSpreadsheet className="h-4 w-4" />Exportar CSV
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="glass-card max-h-[90dvh] overflow-y-auto border-border" aria-describedby={undefined}>
        <DialogHeader><DialogTitle>Relatório financeiro em CSV</DialogTitle></DialogHeader>
        <ReportMonthSelect id="csv-report-month" value={month} onChange={(value) => { setMonth(value); setBlob(null); }} />
        {busy ? <div role="status" className="flex items-center gap-2 py-2 text-muted-foreground"><LoaderCircle className="h-5 w-5 animate-spin motion-reduce:animate-none" />Preparando CSV…</div>
          : blob ? <Button className="w-full" onClick={download}><Download className="h-4 w-4" />Baixar CSV</Button>
          : <Button className="w-full" variant="secondary" onClick={prepare}><FileSpreadsheet className="h-4 w-4" />Gerar CSV</Button>}
      </DialogContent>
    </Dialog>
  </>;
}
