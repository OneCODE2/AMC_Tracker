"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CheckCircle2, Plus, Upload } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Lozenge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { formatComplianceStatus } from "@/lib/display-labels";

interface ComplianceRule {
  id: string;
  code: string;
  name: string;
  monthsOfYear: number[];
  reminderOffsetsDays: number[];
  legalApplicabilityStatus: string;
}

interface ComplianceItemRow {
  id: string;
  title: string;
  complianceTypeCode: string;
  dueDate: string;
  filedOn: string | null;
  statusCode: string;
  verificationStatus: string;
  daysUntilDue: number;
  derivedStatus: "FILED" | "OVERDUE" | "DUE_SOON" | "UPCOMING";
  warehouse: { code: string } | null;
}

export default function CompliancePage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [typeCode, setTypeCode] = useState("EXTINGUISHER_REFILL");
  const [dueDate, setDueDate] = useState("2027-01-31");
  const [err, setErr] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["compliance"],
    queryFn: async () => {
      const res = await fetch("/api/v1/compliance");
      if (!res.ok) throw new Error("Failed to load compliance calendar.");
      return ((await res.json()) as { data: { rules: ComplianceRule[]; items: ComplianceItemRow[]; reminderOffsetsDays: number[] } }).data;
    },
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/compliance/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: 2027 }),
      });
      if (!res.ok) throw new Error("Could not generate due items.");
      return ((await res.json()) as { data: { createdCount: number } }).data;
    },
    onSuccess: (d) => {
      void qc.invalidateQueries({ queryKey: ["compliance"] });
      showToast({ kind: "success", title: "Compliance dates generated", description: `${d.createdCount} new item(s) added for 2027.` });
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/compliance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, complianceTypeCode: typeCode, dueDate }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to create item.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["compliance"] });
      setOpen(false);
      setTitle("");
      setErr(null);
      showToast({ kind: "success", title: "Compliance item added" });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : "Failed."),
  });

  const markFiled = useMutation({
    mutationFn: async (id: string) => {
      const today = new Date().toISOString().slice(0, 10);
      const res = await fetch(`/api/v1/compliance/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filedOn: today }),
      });
      if (!res.ok) throw new Error("Could not update compliance item.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["compliance"] });
      showToast({ kind: "success", title: "Marked as filed" });
    },
  });

  async function uploadEvidence(itemId: string, file: File) {
    const form = new FormData();
    form.set("file", file);
    form.set("entityType", "compliance_item");
    form.set("entityId", itemId);
    const res = await fetch("/api/v1/attachments", { method: "POST", body: form });
    if (res.ok) {
      showToast({ kind: "success", title: "Certificate uploaded", description: file.name });
    } else {
      showToast({ kind: "error", title: "Upload failed" });
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    addMutation.mutate();
  }

  const data = query.data;

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Compliance Calendar"
        description="Certificates, extinguisher refills, hydro-tests, and configurable reminder dates."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Compliance" }]}
        actions={
          <>
            <Button
              iconBefore={<CalendarPlus className="h-4 w-4" />}
              isLoading={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
            >
              Generate 2027 Jan/Jul Dates
            </Button>
            <Button appearance="primary" iconBefore={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
              Add Compliance Item
            </Button>
          </>
        }
      />

      <SectionMessage appearance="warning" title="Legal applicability UNCONFIRMED (OQ-12)">
        The semi-annual January / July licensed fire maintenance certificate rule (Maharashtra Fire Act, section 3) is
        seeded as a configurable rule marked <strong>UNCONFIRMED</strong>. Confirm applicability and owner with your safety
        officer or legal team.
      </SectionMessage>

      <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-x-auto shadow-[var(--token--ds-shadow-raised)]">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-ds-border bg-ds-surface-sunken text-[12px] font-semibold text-ds-text-subtle">
              <th className="px-ds-space-200 py-ds-space-100">Title</th>
              <th className="px-ds-space-200 py-ds-space-100">Type</th>
              <th className="px-ds-space-200 py-ds-space-100">Scope</th>
              <th className="px-ds-space-200 py-ds-space-100">Due Date</th>
              <th className="px-ds-space-200 py-ds-space-100">Status</th>
              <th className="px-ds-space-200 py-ds-space-100">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ds-border">
            {(data?.items ?? []).length === 0 ? (
              <tr>
                <td colSpan={6} className="px-ds-space-200 py-ds-space-300 text-center text-ds-text-subtle">
                  No compliance items scheduled yet. Click &quot;Generate 2027 Jan/Jul Dates&quot; or add an item.
                </td>
              </tr>
            ) : (
              (data?.items ?? []).map((item) => (
                <tr key={item.id} className="hover:bg-ds-surface-hovered">
                  <td className="px-ds-space-200 py-ds-space-150 font-medium text-ds-text">
                    <div>{item.title}</div>
                    {item.verificationStatus === "UNCONFIRMED" && (
                      <Lozenge appearance="moved" className="mt-1">Unconfirmed</Lozenge>
                    )}
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150 text-[12px]">{item.complianceTypeCode}</td>
                  <td className="px-ds-space-200 py-ds-space-150 font-mono text-[12px]">
                    {item.warehouse?.code ?? "Site-Wide"}
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150 tabular-nums">
                    {item.dueDate.slice(0, 10)}
                    <div className="text-[11px] text-ds-text-subtlest">
                      {item.filedOn ? `Filed ${item.filedOn.slice(0, 10)}` : `${item.daysUntilDue}d remaining`}
                    </div>
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150">
                    <Lozenge
                      appearance={
                        item.derivedStatus === "FILED"
                          ? "success"
                          : item.derivedStatus === "OVERDUE"
                            ? "removed"
                            : item.derivedStatus === "DUE_SOON"
                              ? "moved"
                              : "default"
                      }
                    >
                      {formatComplianceStatus(item.derivedStatus)}
                    </Lozenge>
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150">
                    <div className="flex flex-wrap items-center gap-ds-space-075">
                      {!item.filedOn && (
                        <Button
                          spacing="compact"
                          iconBefore={<CheckCircle2 className="h-3.5 w-3.5" />}
                          onClick={() => markFiled.mutate(item.id)}
                        >
                          Mark Filed
                        </Button>
                      )}
                      <label className="inline-flex items-center gap-1 h-6 px-2 rounded-ds-border-radius-100 border border-ds-border bg-ds-surface text-[12px] font-medium cursor-pointer hover:bg-ds-surface-hovered">
                        <Upload className="h-3 w-3" />
                        <span>Attach PDF</span>
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void uploadEvidence(item.id, f);
                          }}
                        />
                      </label>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Compliance Item" size="sm">
        <form onSubmit={onSubmit} className="space-y-ds-space-200">
          {err && <SectionMessage appearance="error">{err}</SectionMessage>}
          <TextField label="Title" isRequired value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. CO2 Extinguisher Hydro-Test" />
          <div className="flex flex-col gap-ds-space-050">
            <label className="text-[12px] font-semibold text-ds-text-subtle">Type</label>
            <select
              value={typeCode}
              onChange={(e) => setTypeCode(e.target.value)}
              className="h-10 rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[13px]"
            >
              <option value="MAINTENANCE_CERT">Licensed Maintenance Certificate</option>
              <option value="EXTINGUISHER_REFILL">Extinguisher Refill</option>
              <option value="HYDRO_TEST">Hydrostatic Test</option>
              <option value="FIRE_DRILL">Fire Drill / Audit</option>
            </select>
          </div>
          <TextField label="Due Date" type="date" isRequired value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <div className="flex justify-end gap-ds-space-100">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" appearance="primary" isLoading={addMutation.isPending}>
              Save
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
