"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Lozenge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { TableSkeleton } from "@/components/ui/skeleton";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { ZeroState } from "@/components/ui/zero-state";
import { useWarehousesQuery, useWorkOrdersQuery } from "@/hooks/use-module-queries";
import { apiFetch } from "@/lib/api-client";
import { formatBillingType, formatWorkOrderStatus } from "@/lib/display-labels";

export default function WorkOrdersPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [warehouseId, setWarehouseId] = useState("");
  const [reportedOn, setReportedOn] = useState(new Date().toISOString().slice(0, 10));
  const [billingTypeCode, setBillingTypeCode] = useState<"COVERED_AMC" | "EXTRA_CHARGEABLE">("EXTRA_CHARGEABLE");
  const [problemText, setProblemText] = useState("");
  const [partDesc, setPartDesc] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const listQuery = useWorkOrdersQuery();
  const whQuery = useWarehousesQuery();

  const createWo = useMutation({
    mutationFn: () =>
      apiFetch("/api/v1/work-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warehouseId: warehouseId || whQuery.data?.[0]?.id,
          reportedOn,
          billingTypeCode,
          problemText,
          isUrgent,
          ...(partDesc.trim()
            ? { initialLine: { description: partDesc.trim(), quantity: null, unitPrice: null } }
            : {}),
        }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["work-orders"] });
      void qc.invalidateQueries({ queryKey: ["approvals-inbox"] });
      setOpen(false);
      setProblemText("");
      setPartDesc("");
      setIsUrgent(false);
      setErr(null);
      showToast({ kind: "success", title: "Fault logged", description: "Price may be added later before approval." });
    },
    onError: (e) => {
      const msg = e instanceof Error ? e.message : "Failed to create work order.";
      setErr(msg);
      showToast({ kind: "error", title: "Could not log fault", description: msg });
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    createWo.mutate();
  }

  const rows = listQuery.data?.data ?? [];

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Work Orders & Issues"
        description="Faults can be logged without a price. Multi-day jobs link multiple visits to one work order."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Work Orders" }]}
        actions={
          <Button appearance="primary" iconBefore={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
            Report Fault
          </Button>
        }
      />

      {listQuery.isLoading ? (
        <TableSkeleton rows={6} columns={7} />
      ) : listQuery.isError ? (
        <ErrorState
          title="Could not load work orders"
          message={listQuery.error instanceof Error ? listQuery.error.message : "Failed to load work orders."}
          onRetry={() => void listQuery.refetch()}
        />
      ) : rows.length === 0 ? (
        <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface">
          <ZeroState
            title="No work orders logged"
            description="Report a fault to create your first work order."
            action={
              <Button appearance="primary" onClick={() => setOpen(true)}>
                Report Fault
              </Button>
            }
          />
        </div>
      ) : (
        <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-x-auto shadow-[var(--token--ds-shadow-raised)]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-ds-border bg-ds-surface-sunken text-[12px] font-semibold text-ds-text-subtle">
                <th className="px-ds-space-200 py-ds-space-100">WO #</th>
                <th className="px-ds-space-200 py-ds-space-100">Date</th>
                <th className="px-ds-space-200 py-ds-space-100">WH</th>
                <th className="px-ds-space-200 py-ds-space-100">Equipment / Problem</th>
                <th className="px-ds-space-200 py-ds-space-100">Billing</th>
                <th className="px-ds-space-200 py-ds-space-100">Status</th>
                <th className="px-ds-space-200 py-ds-space-100">Visits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ds-border">
              {rows.map((wo) => (
                <tr key={wo.id} className="hover:bg-ds-surface-hovered">
                  <td className="px-ds-space-200 py-ds-space-150 font-mono font-semibold whitespace-nowrap">
                    <Link href={`/work-orders/${wo.id}`} className="text-ds-link hover:underline">
                      {wo.woNumber}
                    </Link>
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150 tabular-nums whitespace-nowrap">
                    {wo.reportedOn.slice(0, 10)}
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150 font-mono">{wo.warehouse.code}</td>
                  <td className="px-ds-space-200 py-ds-space-150">
                    <div className="font-medium text-ds-text flex flex-wrap items-center gap-1">
                      <span>{wo.equipmentType?.name ?? "Unspecified"}</span>
                      {wo.unregisteredOrExcluded && <Lozenge appearance="moved">Needs Review</Lozenge>}
                      {wo.isUrgent && <Lozenge appearance="removed">Urgent</Lozenge>}
                    </div>
                    <div className="text-[12px] text-ds-text-subtle">{wo.problemText ?? wo.actionText ?? "—"}</div>
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150">
                    <Lozenge appearance={wo.billingTypeCode === "EXTRA_CHARGEABLE" ? "moved" : "success"}>
                      {formatBillingType(wo.billingTypeCode)}
                    </Lozenge>
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150">
                    <Lozenge appearance={wo.statusCode === "VERIFIED" || wo.statusCode === "DONE" ? "success" : wo.statusCode === "REJECTED" ? "removed" : "inprogress"}>
                      {formatWorkOrderStatus(wo.statusCode)}
                    </Lozenge>
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150 tabular-nums">{wo.visits.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Report Fault / Create Work Order" size="md">
        <form onSubmit={onSubmit} className="space-y-ds-space-200">
          {err && <SectionMessage appearance="error">{err}</SectionMessage>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-ds-space-150">
            <div className="flex flex-col gap-ds-space-050">
              <label className="text-[12px] font-semibold text-ds-text-subtle">Warehouse *</label>
              <select
                value={warehouseId || whQuery.data?.[0]?.id || ""}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="h-10 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[13px]"
              >
                {(whQuery.data ?? []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.displayName}
                  </option>
                ))}
              </select>
            </div>
            <TextField label="Reported Date" type="date" isRequired value={reportedOn} onChange={(e) => setReportedOn(e.target.value)} />
          </div>
          <div className="flex flex-col gap-ds-space-050">
            <label className="text-[12px] font-semibold text-ds-text-subtle">Billing Type</label>
            <select
              value={billingTypeCode}
              onChange={(e) => setBillingTypeCode(e.target.value as "COVERED_AMC" | "EXTRA_CHARGEABLE")}
              className="h-10 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[13px]"
            >
              <option value="COVERED_AMC">Covered in AMC (free)</option>
              <option value="EXTRA_CHARGEABLE">Extra Chargeable</option>
            </select>
          </div>
          <TextField label="Problem Found" isRequired placeholder="e.g. Suction pipe leakage" value={problemText} onChange={(e) => setProblemText(e.target.value)} />
          <TextField
            label="Initial Part / Service (price optional at logging)"
            placeholder="e.g. Foot valve"
            value={partDesc}
            onChange={(e) => setPartDesc(e.target.value)}
          />
          <label className="inline-flex items-center gap-2 text-[13px] text-ds-text">
            <input type="checkbox" checked={isUrgent} onChange={(e) => setIsUrgent(e.target.checked)} />
            Urgent safety fault (allows repair before approval)
          </label>
          <div className="flex justify-end gap-ds-space-100">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" appearance="primary" isLoading={createWo.isPending}>
              Create Work Order
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
