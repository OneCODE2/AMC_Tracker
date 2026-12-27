"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCheck } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Lozenge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { formatVisitStatus } from "@/lib/display-labels";

interface VisitRow {
  id: string;
  visitDate: string;
  rawTechnicianName: string | null;
  statusCode: string;
  summary: string | null;
  warehouse: { code: string; displayName: string };
  scheduleSlot: { monthNo: number; statusCode: string } | null;
}

interface WarehouseOption {
  id: string;
  code: string;
  displayName: string;
}

function VisitsInner() {
  const sp = useSearchParams();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [warehouseId, setWarehouseId] = useState(sp.get("warehouseId") ?? "");
  const [slotId] = useState(sp.get("slotId") ?? "");
  const [visitDate, setVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [technicianName, setTechnicianName] = useState("");
  const [summary, setSummary] = useState("");
  const [signedByName, setSignedByName] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const whQuery = useQuery({
    queryKey: ["warehouses"],
    queryFn: async () => ((await (await fetch("/api/v1/warehouses")).json()) as { data: WarehouseOption[] }).data ?? [],
  });

  const visitsQuery = useQuery({
    queryKey: ["visits"],
    queryFn: async () => ((await (await fetch("/api/v1/visits")).json()) as { data: VisitRow[] }).data ?? [],
  });

  const createVisit = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warehouseId: warehouseId || whQuery.data?.[0]?.id,
          scheduleSlotId: slotId || null,
          visitDate,
          technicianName,
          summary: summary || undefined,
          signedByName: signedByName || undefined,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to record visit.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["visits"] });
      setTechnicianName("");
      setSummary("");
      setSignedByName("");
      setErr(null);
      showToast({ kind: "success", title: "Draft visit saved", description: "Submit the visit to mark the schedule slot DONE." });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : "Failed."),
  });

  const submitVisit = useMutation({
    mutationFn: async (visitId: string) => {
      const res = await fetch(`/api/v1/visits/${visitId}/submit`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to submit visit.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["visits"] });
      void qc.invalidateQueries({ queryKey: ["schedule-board"] });
      showToast({ kind: "success", title: "Visit submitted", description: "Linked schedule slot marked DONE (Verified)." });
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    createVisit.mutate();
  }

  return (
    <div className="space-y-ds-space-300">
      <PageHeader
        title="Visits (Mobile-First Entry)"
        description="Warehouse, date, and technician are mandatory. Submitting a visit marks its schedule slot DONE."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Visits" }]}
      />

      <form
        onSubmit={onSubmit}
        className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-250 space-y-ds-space-200 max-w-2xl shadow-[var(--token--ds-shadow-raised)]"
      >
        <div className="flex items-center gap-ds-space-100 text-ds-font-heading-small text-ds-text">
          <ClipboardCheck className="h-5 w-5 text-ds-icon-brand" />
          <span>Record New Visit</span>
        </div>

        {err && <SectionMessage appearance="error">{err}</SectionMessage>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-ds-space-150">
          <div className="flex flex-col gap-ds-space-050">
            <label className="text-[12px] font-semibold text-ds-text-subtle">Warehouse *</label>
            <select
              value={warehouseId || whQuery.data?.[0]?.id || ""}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="h-11 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[14px]"
            >
              {(whQuery.data ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {w.displayName}
                </option>
              ))}
            </select>
          </div>
          <TextField label="Visit Date" type="date" isRequired value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
        </div>

        <TextField
          label="Technician Full Name"
          isRequired
          placeholder="e.g. Jitendra Meshram"
          value={technicianName}
          onChange={(e) => setTechnicianName(e.target.value)}
        />
        <TextField label="Summary / Inspection Notes" placeholder="Work carried out on site..." value={summary} onChange={(e) => setSummary(e.target.value)} />
        <TextField label="Signed By (Occupant / Rep)" placeholder="Optional name for sign-off" value={signedByName} onChange={(e) => setSignedByName(e.target.value)} />

        <Button type="submit" appearance="primary" isLoading={createVisit.isPending} className="h-10 px-6">
          Save Draft Visit
        </Button>
      </form>

      <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-x-auto shadow-[var(--token--ds-shadow-raised)]">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-ds-border bg-ds-surface-sunken text-[12px] font-semibold text-ds-text-subtle">
              <th className="px-ds-space-200 py-ds-space-100">Date</th>
              <th className="px-ds-space-200 py-ds-space-100">Warehouse</th>
              <th className="px-ds-space-200 py-ds-space-100">Technician</th>
              <th className="px-ds-space-200 py-ds-space-100">Slot</th>
              <th className="px-ds-space-200 py-ds-space-100">Status</th>
              <th className="px-ds-space-200 py-ds-space-100">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ds-border">
            {(visitsQuery.data ?? []).map((v) => (
              <tr key={v.id}>
                <td className="px-ds-space-200 py-ds-space-150 tabular-nums">{v.visitDate.slice(0, 10)}</td>
                <td className="px-ds-space-200 py-ds-space-150 font-mono font-semibold">{v.warehouse.code}</td>
                <td className="px-ds-space-200 py-ds-space-150">{v.rawTechnicianName ?? "—"}</td>
                <td className="px-ds-space-200 py-ds-space-150">{v.scheduleSlot ? `M${v.scheduleSlot.monthNo}` : "Ad-hoc"}</td>
                <td className="px-ds-space-200 py-ds-space-150">
                  <Lozenge appearance={v.statusCode === "SUBMITTED" ? "success" : "moved"}>{formatVisitStatus(v.statusCode)}</Lozenge>
                </td>
                <td className="px-ds-space-200 py-ds-space-150">
                  {v.statusCode === "DRAFT" && (
                    <Button
                      spacing="compact"
                      appearance="primary"
                      iconBefore={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => submitVisit.mutate(v.id)}
                    >
                      Submit
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function VisitsPage() {
  return (
    <Suspense fallback={<div className="p-4 text-ds-text-subtle">Loading visits...</div>}>
      <VisitsInner />
    </Suspense>
  );
}
