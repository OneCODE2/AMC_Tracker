"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, FileSpreadsheet, Play, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { Lozenge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { useToast } from "@/components/ui/toast";
import { formatImportStatus } from "@/lib/display-labels";

interface ImportSummary {
  warehouseCount: number;
  scheduleSlotCount: number;
  trueDoneCount: number;
  listedEquipmentTotal: number;
  deduplicatedEquipmentTotal: number;
  acceptedLogCount: number;
  quarantinedLogCount: number;
  extraChargeableLogCount: number;
  coveredLogCount: number;
  missingTechLogCount: number;
  sparePartsPartialCount: number;
  sparePartsEmptyCount: number;
}

interface PreviewResponse {
  mode: "preview";
  filename: string;
  summary: ImportSummary;
}

interface ImportJobRow {
  id: string;
  sourceType: string;
  filename: string;
  status: string;
  appliedAt: string | null;
  createdAt: string;
  summary: ImportSummary | null;
  _count: { errors: number; quarantine: number };
}

export default function ImportsPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setErrorMsg("Please select an .xlsx Excel workbook.");
      return;
    }
    setErrorMsg(null);
    setSelectedFile(file);
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const jobsQuery = useQuery({
    queryKey: ["import-jobs"],
    queryFn: async () => {
      const res = await fetch("/api/v1/imports/oclp");
      if (!res.ok) throw new Error("Could not load import history.");
      return ((await res.json()) as { data: ImportJobRow[] }).data;
    },
  });

  const runImport = useMutation({
    mutationFn: async (mode: "preview" | "apply") => {
      const form = new FormData();
      form.set("mode", mode);
      if (selectedFile) form.set("file", selectedFile);
      const res = await fetch("/api/v1/imports/oclp", { method: "POST", body: form });
      const json = (await res.json()) as { data?: PreviewResponse; error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Import failed.");
      return json.data!;
    },
    onSuccess: (data, mode) => {
      setErrorMsg(null);
      if (mode === "preview") {
        setPreview(data);
        showToast({ kind: "information", title: "Preview ready", description: "Review counts before applying." });
      } else {
        setPreview(null);
        void qc.invalidateQueries({ queryKey: ["import-jobs"] });
        void qc.invalidateQueries({ queryKey: ["warehouses"] });
        void qc.invalidateQueries({ queryKey: ["compare-matrix"] });
        showToast({ kind: "success", title: "Import applied in transaction", description: "Re-importing is idempotent." });
      }
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : "Import failed."),
  });

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Import / Export"
        description="Idempotent workbook import with dry-run preview, quarantine isolation, and downloadable error report."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Import / Export" }]}
      />

      <SectionMessage appearance="warning" title="Exports are NOT backups">
        Excel exports are interchange/reporting files only — they exclude attachments, password hashes, RBAC role
        assignments, and full append-only audit history. Use server-side PostgreSQL + attachments backups for recovery.
      </SectionMessage>

      {errorMsg && <SectionMessage appearance="error">{errorMsg}</SectionMessage>}

      <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-300 space-y-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
        <div className="flex items-start gap-ds-space-150">
          <FileSpreadsheet className="h-5 w-5 text-ds-icon-brand mt-0.5" />
          <div>
            <h2 className="text-ds-font-heading-small text-ds-text">Legacy OCLP Workbook Importer</h2>
            <p className="text-[13px] text-ds-text-subtle">
              Upload an `.xlsx` file or leave blank to read <code>docs/source/AMC_Tracker_OCLP.xlsx</code> directly.
              Undated rows are quarantined and never imported as real work.
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          id="oclp-workbook-file"
          type="file"
          accept=".xlsx"
          onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
          className="sr-only"
        />

        {selectedFile ? (
          <div className="flex flex-wrap items-center justify-between gap-ds-space-150 rounded-ds-border-radius-200 border border-ds-border bg-ds-surface-sunken px-ds-space-200 py-ds-space-150">
            <div className="flex items-center gap-ds-space-150 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ds-border-radius-100 bg-ds-surface border border-ds-border text-ds-icon-brand">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-ds-text">{selectedFile.name}</p>
                <p className="text-[12px] text-ds-text-subtle">{formatFileSize(selectedFile.size)} · Excel Workbook (.xlsx)</p>
              </div>
            </div>
            <div className="flex items-center gap-ds-space-100">
              <Button onClick={() => fileInputRef.current?.click()}>Change File</Button>
              <button
                type="button"
                onClick={clearSelectedFile}
                aria-label="Remove selected file"
                className="inline-flex h-8 w-8 items-center justify-center rounded-ds-border-radius-100 text-ds-text-subtle transition-colors hover:bg-ds-surface hover:text-ds-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFilePick(e.dataTransfer.files?.[0] ?? null);
            }}
            className={`group flex cursor-pointer flex-col items-center justify-center gap-ds-space-100 rounded-ds-border-radius-200 border-2 border-dashed px-ds-space-250 py-ds-space-300 text-center transition-colors ${
              isDragging
                ? "border-ds-border-selected bg-ds-background-selected/40"
                : "border-ds-border bg-ds-surface-sunken/50 hover:border-ds-border-selected hover:bg-ds-surface-sunken"
            }`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-ds-border bg-ds-surface text-ds-icon-brand shadow-xs transition-transform group-hover:scale-105">
              <Upload className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-[13px] font-medium text-ds-text">
                <span className="text-ds-link underline-offset-2 group-hover:underline">Choose a workbook</span> or drag and drop
              </p>
              <p className="text-[12px] text-ds-text-subtle">
                Accepts <code>.xlsx</code> files only · Leave empty to use <code>docs/source/AMC_Tracker_OCLP.xlsx</code>
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-ds-space-100">
          <Button
            iconBefore={<Eye className="h-4 w-4" />}
            isLoading={runImport.isPending && runImport.variables === "preview"}
            onClick={() => runImport.mutate("preview")}
          >
            Validate & Preview
          </Button>
          <Button
            appearance="primary"
            iconBefore={<Play className="h-4 w-4" />}
            isLoading={runImport.isPending && runImport.variables === "apply"}
            onClick={() => runImport.mutate("apply")}
          >
            Apply in Single Transaction
          </Button>
        </div>

        {preview && (
          <div className="border-t border-ds-border pt-ds-space-200 grid grid-cols-2 sm:grid-cols-4 gap-ds-space-150 text-[13px]">
            <Stat label="Warehouses" value={preview.summary.warehouseCount} />
            <Stat label="Schedule Slots" value={`${preview.summary.trueDoneCount} done / ${preview.summary.scheduleSlotCount}`} />
            <Stat label="Equipment (Listed / Dedup)" value={`${preview.summary.listedEquipmentTotal} / ${preview.summary.deduplicatedEquipmentTotal}`} />
            <Stat label="Dated Log Rows (Accepted)" value={preview.summary.acceptedLogCount} />
            <Stat label="Quarantined (Undated)" value={preview.summary.quarantinedLogCount} />
            <Stat label="Extra Chargeable / Covered" value={`${preview.summary.extraChargeableLogCount} / ${preview.summary.coveredLogCount}`} />
            <Stat label="Missing Technician" value={preview.summary.missingTechLogCount} />
            <Stat label="Spare Parts Skipped" value={`${preview.summary.sparePartsPartialCount} partial, ${preview.summary.sparePartsEmptyCount} empty`} />
          </div>
        )}
      </div>

      <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-hidden shadow-[var(--token--ds-shadow-raised)]">
        <div className="px-ds-space-200 py-ds-space-150 border-b border-ds-border font-semibold text-[13px] text-ds-text">
          Import History & Error Reports
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-ds-border bg-ds-surface-sunken text-[12px] font-semibold text-ds-text-subtle">
                <th className="px-ds-space-200 py-ds-space-100">File</th>
                <th className="px-ds-space-200 py-ds-space-100">Applied</th>
                <th className="px-ds-space-200 py-ds-space-100">Warnings</th>
                <th className="px-ds-space-200 py-ds-space-100">Quarantined</th>
                <th className="px-ds-space-200 py-ds-space-100">Status</th>
                <th className="px-ds-space-200 py-ds-space-100">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ds-border">
              {(jobsQuery.data ?? []).map((job) => (
                <tr key={job.id}>
                  <td className="px-ds-space-200 py-ds-space-150 font-medium text-ds-text">{job.filename}</td>
                  <td className="px-ds-space-200 py-ds-space-150 text-ds-text-subtle">
                    {new Date(job.createdAt).toLocaleString()}
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150 tabular-nums">{job._count.errors}</td>
                  <td className="px-ds-space-200 py-ds-space-150 tabular-nums">{job._count.quarantine}</td>
                  <td className="px-ds-space-200 py-ds-space-150">
                    <Lozenge appearance={job.status === "FAILED" ? "removed" : job.status === "APPLIED" ? "success" : "inprogress"}>
                      {formatImportStatus(job.status)}
                    </Lozenge>
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150">
                    <a
                      href={`/api/v1/imports/${job.id}/report`}
                      className="inline-flex items-center gap-1 text-ds-link font-medium hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download .xlsx
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-ds-border-radius-100 bg-ds-surface-sunken p-ds-space-150 flex flex-col gap-1">
      <p className="text-[11px] font-semibold text-ds-text-subtlest">{label}</p>
      <p className="text-[15px] font-bold text-ds-text tabular-nums">{value}</p>
    </div>
  );
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
