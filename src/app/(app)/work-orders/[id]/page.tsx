"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Link2, Plus, XCircle } from "lucide-react";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Lozenge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { formatBillingType, formatVisitStatus, formatWorkOrderStatus } from "@/lib/display-labels";

interface WoDetailPayload {
  data: {
    id: string;
    woNumber: string;
    reportedOn: string;
    statusCode: string;
    billingTypeCode: string;
    isUrgent: boolean;
    problemText: string | null;
    actionText: string | null;
    remarks: string | null;
    approvalComment: string | null;
    warehouse: { id: string; code: string; displayName: string };
    createdBy: { fullName: string; email: string };
    approvedBy: { fullName: string } | null;
    lines: Array<{
      id: string;
      description: string;
      quantity: number | null;
      unitPrice: number | null;
      lineTotal: number | null;
      billingTypeCode: string;
      hasPrice: boolean;
    }>;
    visits: Array<{
      visitNote: string | null;
      visit: { id: string; visitDate: string; rawTechnicianName: string | null; statusCode: string };
    }>;
  };
  meta: { canViewPrices: boolean; canApprove: boolean; isCreator: boolean };
}

export default function WorkOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [desc, setDesc] = useState("");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");
  const [comment, setComment] = useState("");
  const [selectedVisitId, setSelectedVisitId] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["work-order", id],
    queryFn: async () => {
      const res = await fetch(`/api/v1/work-orders/${id}`);
      if (!res.ok) throw new Error("Work order not found or access denied.");
      return (await res.json()) as WoDetailPayload;
    },
  });

  const whId = query.data?.data.warehouse.id;
  const visitsQuery = useQuery({
    queryKey: ["warehouse-visits", whId],
    enabled: Boolean(whId),
    queryFn: async () =>
      ((await (await fetch(`/api/v1/visits?warehouseId=${whId}`)).json()) as {
        data: Array<{ id: string; visitDate: string; rawTechnicianName: string | null }>;
      }).data,
  });

  const addLine = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/v1/work-orders/${id}/lines`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: desc,
          quantity: qty ? Number(qty) : null,
          unitPrice: price ? Number(price) : null,
          billingTypeCode: query.data?.data.billingTypeCode ?? "EXTRA_CHARGEABLE",
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Could not add line.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["work-order", id] });
      setDesc("");
      setPrice("");
      setErr(null);
      showToast({ kind: "success", title: "Part line added" });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : "Failed."),
  });

  const linkVisit = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/v1/work-orders/${id}/visits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitId: selectedVisitId }),
      });
      if (!res.ok) throw new Error("Failed to link visit.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["work-order", id] });
      setSelectedVisitId("");
      showToast({ kind: "success", title: "Visit linked" });
    },
  });

  const decide = useMutation({
    mutationFn: async (action: "approve" | "reject") => {
      const res = await fetch(`/api/v1/work-orders/${id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: comment || (action === "reject" ? "Rejected by reviewer" : undefined) }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? `Could not ${action}.`);
    },
    onSuccess: (_d, action) => {
      void qc.invalidateQueries({ queryKey: ["work-order", id] });
      setErr(null);
      showToast({ kind: action === "approve" ? "success" : "warning", title: `Work order ${action}d` });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : "Action rejected."),
  });

  const wo = query.data?.data;
  const meta = query.data?.meta;

  function onAddLine(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    addLine.mutate();
  }

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title={wo ? `${wo.woNumber} — ${wo.warehouse.code}` : "Work Order"}
        description={wo ? `Reported ${wo.reportedOn.slice(0, 10)} by ${wo.createdBy.fullName}` : undefined}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Work Orders", href: "/work-orders" },
          { label: wo?.woNumber ?? "Detail" },
        ]}
      />

      {err && <SectionMessage appearance="error">{err}</SectionMessage>}

      {wo && (
        <>
          <div className="flex flex-wrap gap-ds-space-100">
            <Lozenge appearance={wo.billingTypeCode === "EXTRA_CHARGEABLE" ? "moved" : "success"}>
              {formatBillingType(wo.billingTypeCode)}
            </Lozenge>
            <Lozenge appearance={wo.statusCode === "REJECTED" ? "removed" : "inprogress"}>{formatWorkOrderStatus(wo.statusCode)}</Lozenge>
            {wo.isUrgent && <Lozenge appearance="removed">Urgent</Lozenge>}
            {wo.approvedBy && <Lozenge appearance="success">{`Approved by ${wo.approvedBy.fullName}`}</Lozenge>}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-ds-space-250">
            {/* Part Lines & Pricing */}
            <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-250 space-y-ds-space-200 shadow-[var(--token--ds-shadow-raised)]">
              <h2 className="text-ds-font-heading-small text-ds-text">Part &amp; Service Lines</h2>
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-ds-border text-[12px] text-ds-text-subtle text-left">
                    <th className="py-1.5">Description</th>
                    <th className="py-1.5">Qty</th>
                    {meta?.canViewPrices && <th className="py-1.5 text-right">Unit (INR)</th>}
                    {meta?.canViewPrices && <th className="py-1.5 text-right">Total</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ds-border">
                  {wo.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2">{l.description}</td>
                      <td className="py-2 tabular-nums">{l.quantity ?? "—"}</td>
                      {meta?.canViewPrices && (
                        <td className="py-2 text-right tabular-nums">
                          {l.unitPrice !== null ? l.unitPrice.toFixed(2) : <Lozenge appearance="moved">Price Pending</Lozenge>}
                        </td>
                      )}
                      {meta?.canViewPrices && (
                        <td className="py-2 text-right tabular-nums font-semibold">
                          {l.lineTotal !== null ? l.lineTotal.toFixed(2) : "—"}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>

              <form onSubmit={onAddLine} className="pt-ds-space-150 border-t border-ds-border grid grid-cols-1 sm:grid-cols-3 gap-ds-space-100 items-end">
                <TextField label="Description" isCompact isRequired value={desc} onChange={(e) => setDesc(e.target.value)} />
                <TextField label="Qty" isCompact type="number" value={qty} onChange={(e) => setQty(e.target.value)} />
                <TextField label="Unit Price (INR)" isCompact type="number" placeholder="Optional" value={price} onChange={(e) => setPrice(e.target.value)} />
                <Button type="submit" iconBefore={<Plus className="h-3.5 w-3.5" />} isLoading={addLine.isPending} className="sm:col-span-3">
                  Add Part Line
                </Button>
              </form>
            </div>

            {/* Linked Visits & Approval */}
            <div className="space-y-ds-space-250">
              <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-250 space-y-ds-space-150 shadow-[var(--token--ds-shadow-raised)]">
                <h2 className="text-ds-font-heading-small text-ds-text">Linked Visits ({wo.visits.length})</h2>
                <ul className="divide-y divide-ds-border text-[13px]">
                  {wo.visits.map((v) => (
                    <li key={v.visit.id} className="py-1.5 flex items-center justify-between">
                      <span>{v.visit.visitDate.slice(0, 10)} · {v.visit.rawTechnicianName ?? "Unassigned"}</span>
                      <Lozenge appearance={v.visit.statusCode === "SUBMITTED" ? "success" : "default"}>
                        {formatVisitStatus(v.visit.statusCode)}
                      </Lozenge>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-ds-space-100">
                  <select
                    value={selectedVisitId}
                    onChange={(e) => setSelectedVisitId(e.target.value)}
                    className="flex-1 h-8 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-2 text-[12px]"
                  >
                    <option value="">Link existing visit...</option>
                    {(visitsQuery.data ?? []).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.visitDate.slice(0, 10)} — {v.rawTechnicianName ?? "Tech"}
                      </option>
                    ))}
                  </select>
                  <Button
                    spacing="compact"
                    disabled={!selectedVisitId}
                    iconBefore={<Link2 className="h-3.5 w-3.5" />}
                    onClick={() => linkVisit.mutate()}
                  >
                    Link
                  </Button>
                </div>
              </div>

              {meta?.canApprove && (
                <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-250 space-y-ds-space-150 shadow-[var(--token--ds-shadow-raised)]">
                  <h2 className="text-ds-font-heading-small text-ds-text">Commercial Approval</h2>
                  {meta.isCreator && (
                    <SectionMessage appearance="warning">
                      Separation of duties: you created this work order, so another approver must approve it.
                    </SectionMessage>
                  )}
                  <TextField label="Approval / Rejection Comment" value={comment} onChange={(e) => setComment(e.target.value)} />
                  <div className="flex gap-ds-space-100">
                    <Button
                      appearance="primary"
                      iconBefore={<CheckCircle2 className="h-4 w-4" />}
                      isLoading={decide.isPending && decide.variables === "approve"}
                      onClick={() => decide.mutate("approve")}
                    >
                      Approve Chargeable Work
                    </Button>
                    <Button
                      appearance="danger"
                      iconBefore={<XCircle className="h-4 w-4" />}
                      isLoading={decide.isPending && decide.variables === "reject"}
                      onClick={() => decide.mutate("reject")}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
