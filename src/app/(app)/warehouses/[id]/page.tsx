"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardList, Save } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Lozenge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { formatVersionStatus } from "@/lib/display-labels";
import { SectionMessage } from "@/components/ui/section-message";
import {
  ServiceStatusBadge,
  serviceStatusSelectClass,
  serviceStatusSurfaceClass,
} from "@/components/ui/service-status-badge";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { ServiceStatus } from "@/modules/equipment-lists/service";

type Presence = "PRESENT" | "NONE" | "EXCLUDED_PRIVATE" | "NOT_SURVEYED";

interface RegisterLine {
  id: string;
  equipmentTypeId: string;
  typeCode: string;
  typeName: string;
  categoryName: string;
  isLocal: boolean;
  variant: string;
  presence: Presence;
  quantity: number | null;
  notes: string | null;
  rawSourceValue: string | null;
  intervalDays: number | null;
  frequencyLabel: string | null;
  serviceStatus: ServiceStatus;
  nextDueDate: string | null;
  dueBasis: "LAST_SERVICE" | "CONFIGURED_AT" | null;
  lastServicedOn: string | null;
}

interface EquipmentListPayload {
  warehouse: { id: string; code: string; displayName: string };
  frequencies: Array<{ code: string; label: string; days: number }>;
  canEditFrequency: boolean;
  versions: Array<{ id: string; versionNo: number; status: string; effectiveFrom: string; changeReason: string | null }>;
  activeVersion: {
    id: string;
    versionNo: number;
    status: string;
    changeReason: string | null;
    lines: RegisterLine[];
    checklistPreview: RegisterLine[];
  } | null;
}

export default function WarehouseDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [tab, setTab] = useState<"register" | "checklist">("register");
  const [selectedVersion, setSelectedVersion] = useState<string>("");
  const [draftLines, setDraftLines] = useState<RegisterLine[]>([]);
  const [changeReason, setChangeReason] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["warehouse-list", id, selectedVersion],
    queryFn: async () => {
      const qs = selectedVersion ? `?version=${selectedVersion}` : "";
      const res = await fetch(`/api/v1/warehouses/${id}/equipment-list${qs}`);
      if (!res.ok) throw new Error("Warehouse not found or access denied.");
      return ((await res.json()) as { data: EquipmentListPayload }).data;
    },
  });

  useEffect(() => {
    if (query.data?.activeVersion?.lines) {
      setDraftLines(query.data.activeVersion.lines);
    }
  }, [query.data]);

  const saveDraft = useMutation({
    mutationFn: async () => {
      const payload = {
        changeReason: changeReason.trim() || "Updated equipment counts via editor",
        lines: draftLines.map((l) => ({
          equipmentTypeId: l.equipmentTypeId,
          variant: l.variant,
          presence: l.presence,
          quantity:
            l.presence === "PRESENT"
              ? Math.max(1, l.quantity ?? 1)
              : l.presence === "NONE"
                ? 0
                : null,
          notes: l.notes,
        })),
      };
      const res = await fetch(`/api/v1/warehouses/${id}/equipment-list`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to save draft.");
      return json;
    },
    onSuccess: () => {
      setSaveError(null);
      setSelectedVersion("");
      void qc.invalidateQueries({ queryKey: ["warehouse-list", id] });
      showToast({ kind: "success", title: "Draft saved", description: "Publish to make this version active." });
    },
    onError: (err) => setSaveError(err instanceof Error ? err.message : "Save failed."),
  });

  const publishDraft = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/v1/warehouses/${id}/equipment-list/publish`, { method: "POST" });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Publish failed.");
      return json;
    },
    onSuccess: () => {
      setSelectedVersion("");
      void qc.invalidateQueries({ queryKey: ["warehouse-list", id] });
      void qc.invalidateQueries({ queryKey: ["compare-matrix"] });
      showToast({ kind: "success", title: "Version published", description: "Prior version archived safely." });
    },
    onError: (err) => setSaveError(err instanceof Error ? err.message : "Publish failed."),
  });

  const updateFrequency = useMutation({
    mutationFn: async (params: { equipmentTypeId: string; intervalDays: number | null }) => {
      const res = await fetch(`/api/v1/warehouses/${id}/equipment-frequency`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to update frequency.");
      return json;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["warehouse-list", id] });
      void qc.invalidateQueries({ queryKey: ["compare-matrix"] });
      void qc.invalidateQueries({ queryKey: ["warehouses"] });
      showToast({ kind: "success", title: "Service frequency updated" });
    },
    onError: (err) => setSaveError(err instanceof Error ? err.message : "Failed to update frequency."),
  });

  function updateLine(idx: number, patch: Partial<RegisterLine>) {
    setDraftLines((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (patch.presence === "NONE") next.quantity = 0;
        if (patch.presence === "EXCLUDED_PRIVATE" || patch.presence === "NOT_SURVEYED") next.quantity = null;
        if (patch.presence === "PRESENT" && (!next.quantity || next.quantity <= 0)) next.quantity = 1;
        return next;
      }),
    );
  }

  const data = query.data;
  const active = data?.activeVersion;
  const isDraft = active?.status === "DRAFT";

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title={data ? `${data.warehouse.code} — ${data.warehouse.displayName}` : "Warehouse Register"}
        description="Versioned equipment register. Editing this warehouse never affects any other warehouse."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Warehouses", href: "/warehouses" },
          { label: data?.warehouse.code ?? "Detail" },
        ]}
        actions={
          <>
            <Button iconBefore={<Save className="h-4 w-4" />} isLoading={saveDraft.isPending} onClick={() => saveDraft.mutate()}>
              Save Draft
            </Button>
            {isDraft && (
              <Button
                appearance="primary"
                iconBefore={<CheckCircle2 className="h-4 w-4" />}
                isLoading={publishDraft.isPending}
                onClick={() => publishDraft.mutate()}
              >
                Publish v{active.versionNo}
              </Button>
            )}
          </>
        }
      />

      {query.isError && <SectionMessage appearance="error">{query.error.message}</SectionMessage>}
      {saveError && <SectionMessage appearance="error">{saveError}</SectionMessage>}

      {data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-ds-space-150">
            <div className="flex items-center gap-ds-space-100 border-b border-ds-border">
              <button
                type="button"
                onClick={() => setTab("register")}
                className={cn(
                  "px-ds-space-150 py-ds-space-100 text-[13px] font-semibold border-b-2 transition-colors",
                  tab === "register"
                    ? "border-ds-border-selected text-ds-text-selected"
                    : "border-transparent text-ds-text-subtle hover:text-ds-text",
                )}
              >
                Equipment Register ({draftLines.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("checklist")}
                className={cn(
                  "px-ds-space-150 py-ds-space-100 text-[13px] font-semibold border-b-2 transition-colors",
                  tab === "checklist"
                    ? "border-ds-border-selected text-ds-text-selected"
                    : "border-transparent text-ds-text-subtle hover:text-ds-text",
                )}
              >
                Technician Checklist Preview ({active?.checklistPreview.length ?? 0})
              </button>
            </div>

            <div className="flex items-center gap-ds-space-100">
              {active && (
                <Lozenge appearance={active.status === "PUBLISHED" ? "success" : active.status === "DRAFT" ? "moved" : "default"}>
                  {`v${active.versionNo} · ${formatVersionStatus(active.status)}`}
                </Lozenge>
              )}
              <select
                value={selectedVersion}
                onChange={(e) => setSelectedVersion(e.target.value)}
                className="h-8 rounded-ds-border-radius-100 border border-ds-border bg-ds-surface px-ds-space-100 text-[12px] text-ds-text"
              >
                <option value="">Latest version</option>
                {data.versions.map((v) => (
                  <option key={v.id} value={String(v.versionNo)}>
                    v{v.versionNo} ({formatVersionStatus(v.status)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {tab === "register" ? (
            <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-hidden shadow-[var(--token--ds-shadow-raised)]">
              <div className="p-ds-space-150 border-b border-ds-border flex flex-wrap items-center gap-ds-space-150">
                <input
                  type="text"
                  placeholder="Change reason (stored on draft version)..."
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  className="flex-1 min-w-[220px] h-8 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[13px] text-ds-text"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-ds-border bg-ds-surface-sunken text-[12px] font-semibold text-ds-text-subtle">
                      <th className="px-ds-space-200 py-ds-space-100">Equipment Type</th>
                      <th className="px-ds-space-200 py-ds-space-100">Presence Status</th>
                      <th className="px-ds-space-200 py-ds-space-100 w-32">Quantity</th>
                      <th className="px-ds-space-200 py-ds-space-100">Service Frequency</th>
                      <th className="px-ds-space-200 py-ds-space-100">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ds-border">
                    {draftLines.map((line, idx) => (
                      <tr
                        key={`${line.equipmentTypeId}-${line.variant}`}
                        className={cn(
                          line.presence === "PRESENT" ? serviceStatusSurfaceClass(line.serviceStatus) : "",
                        )}
                      >
                        <td className="px-ds-space-200 py-ds-space-100">
                          <div className="flex items-center gap-ds-space-075">
                            <span className="font-medium text-ds-text">{line.typeName}</span>
                            {line.isLocal && <Lozenge appearance="moved">Local</Lozenge>}
                          </div>
                          <span className="text-[11px] text-ds-text-subtlest">{line.categoryName}</span>
                        </td>
                        <td className="px-ds-space-200 py-ds-space-100">
                          <select
                            value={line.presence}
                            onChange={(e) => updateLine(idx, { presence: e.target.value as Presence })}
                            className="h-8 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-075 text-[12px] text-ds-text"
                          >
                            <option value="PRESENT">Present (qty &gt; 0)</option>
                            <option value="NONE">None (qty = 0)</option>
                            <option value="EXCLUDED_PRIVATE">Excluded (Private Individual)</option>
                            <option value="NOT_SURVEYED">Not Surveyed (blank)</option>
                          </select>
                        </td>
                        <td className="px-ds-space-200 py-ds-space-100">
                          <input
                            type="number"
                            min={line.presence === "PRESENT" ? 1 : 0}
                            disabled={line.presence !== "PRESENT"}
                            value={line.quantity === null ? "" : line.quantity}
                            placeholder={line.presence === "PRESENT" ? "1" : "—"}
                            onChange={(e) => updateLine(idx, { quantity: e.target.value === "" ? null : Number(e.target.value) })}
                            className="w-24 h-8 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[13px] tabular-nums disabled:opacity-50"
                          />
                        </td>
                        <td className="px-ds-space-200 py-ds-space-100">
                          {line.presence === "PRESENT" ? (
                            <div className="flex flex-col gap-1 min-w-[140px]">
                              <div className="flex items-center gap-1.5">
                                {data.canEditFrequency ? (
                                  <select
                                    aria-label={`Service frequency for ${line.typeName}`}
                                    value={line.intervalDays === null ? "" : String(line.intervalDays)}
                                    disabled={updateFrequency.isPending}
                                    onChange={(e) =>
                                      updateFrequency.mutate({
                                        equipmentTypeId: line.equipmentTypeId,
                                        intervalDays: e.target.value === "" ? null : Number(e.target.value),
                                      })
                                    }
                                    className={cn(
                                      "h-7 rounded-ds-border-radius-100 border bg-ds-surface px-1.5 text-[11px] font-medium",
                                      serviceStatusSelectClass(line.serviceStatus),
                                    )}
                                  >
                                    <option value="">Not set</option>
                                    {data.frequencies.map((f) => (
                                      <option key={f.code} value={String(f.days)}>
                                        {f.label}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="text-[12px] text-ds-text-subtle">
                                    {line.frequencyLabel ?? "Not set"}
                                  </span>
                                )}
                                {line.serviceStatus !== "NOT_SET" && <ServiceStatusBadge status={line.serviceStatus} />}
                              </div>
                              {line.nextDueDate && (
                                <span
                                  className={cn(
                                    "text-[10px] tabular-nums",
                                    line.serviceStatus === "DUE" ? "text-ds-text-danger font-semibold" : "text-ds-text-subtlest",
                                  )}
                                >
                                  Due {line.nextDueDate}
                                  {line.dueBasis === "CONFIGURED_AT" ? " (from set date)" : ""}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-ds-text-subtlest text-[12px]">—</span>
                          )}
                        </td>
                        <td className="px-ds-space-200 py-ds-space-100">
                          <input
                            type="text"
                            value={line.notes ?? ""}
                            placeholder={line.rawSourceValue ? `Workbook: ${line.rawSourceValue}` : "Optional note"}
                            onChange={(e) => updateLine(idx, { notes: e.target.value || null })}
                            className="w-full min-w-[180px] h-8 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[12px]"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-250 space-y-ds-space-150 shadow-[var(--token--ds-shadow-raised)]">
              <SectionMessage appearance="information">
                Generated automatically from <strong>PRESENT</strong> items only. Items marked{" "}
                <code>EXCLUDED_PRIVATE</code>, <code>NONE</code>, or <code>NOT_SURVEYED</code> are omitted so technicians
                are never prompted to inspect absent or privately owned systems.
              </SectionMessage>
              <ul className="divide-y divide-ds-border">
                {(active?.checklistPreview ?? []).map((item) => (
                  <li
                    key={item.id}
                    className={cn(
                      "py-ds-space-100 px-ds-space-100 flex items-center justify-between gap-2 text-[13px] rounded",
                      serviceStatusSurfaceClass(item.serviceStatus),
                    )}
                  >
                    <span className="flex items-center gap-ds-space-100 text-ds-text font-medium">
                      <ClipboardList className="h-4 w-4 text-ds-icon-brand" />
                      {item.typeName}
                      {item.frequencyLabel && (
                        <span className="text-[11px] text-ds-text-subtle font-normal">
                          · {item.frequencyLabel}
                          {item.nextDueDate ? ` (Due ${item.nextDueDate})` : ""}
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {item.serviceStatus !== "NOT_SET" && <ServiceStatusBadge status={item.serviceStatus} />}
                      <Lozenge appearance="success">{`Qty: ${item.quantity}`}</Lozenge>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
