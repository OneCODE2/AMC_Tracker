"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";

interface SettingsPayload {
  defaultCurrency: string;
  requireApprovalForChargeable: boolean;
  allowUrgentRepairBeforeApprove: boolean;
  defaultReminderOffsetsDays: number[];
  maintenanceMode: boolean;
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [currency, setCurrency] = useState("INR");
  const [requireApproval, setRequireApproval] = useState(true);
  const [allowUrgent, setAllowUrgent] = useState(true);
  const [offsetsText, setOffsetsText] = useState("60, 30, 7");
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  const query = useQuery({
    queryKey: ["company-settings"],
    queryFn: async () => {
      const res = await fetch("/api/v1/settings");
      if (!res.ok) throw new Error("Permission settings.manage required.");
      return ((await res.json()) as { data: SettingsPayload }).data;
    },
  });

  useEffect(() => {
    if (!query.data) return;
    setCurrency(query.data.defaultCurrency);
    setRequireApproval(query.data.requireApprovalForChargeable);
    setAllowUrgent(query.data.allowUrgentRepairBeforeApprove);
    setOffsetsText((query.data.defaultReminderOffsetsDays ?? [60, 30, 7]).join(", "));
    setMaintenanceMode(query.data.maintenanceMode);
  }, [query.data]);

  const save = useMutation({
    mutationFn: async () => {
      const parsedOffsets = offsetsText
        .split(",")
        .map((s) => Number.parseInt(s.trim(), 10))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365);
      const res = await fetch("/api/v1/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultCurrency: currency.trim().toUpperCase() || "INR",
          requireApprovalForChargeable: requireApproval,
          allowUrgentRepairBeforeApprove: allowUrgent,
          defaultReminderOffsetsDays: parsedOffsets.length > 0 ? parsedOffsets : [60, 30, 7],
          maintenanceMode,
        }),
      });
      if (!res.ok) throw new Error("Failed to save settings.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["company-settings"] });
      showToast({ kind: "success", title: "Settings updated", description: "Audit log entry recorded." });
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <div className="space-y-ds-space-250 max-w-2xl">
      <PageHeader
        title="Settings"
        description="Configurable workflow rules stored in PostgreSQL — no code deploys required."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Settings" }]}
      />

      {query.isError && <SectionMessage appearance="error">{query.error.message}</SectionMessage>}

      <form
        onSubmit={onSubmit}
        className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-300 space-y-ds-space-250 shadow-[var(--token--ds-shadow-raised)]"
      >
        <TextField label="Default Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} description="ASSUMPTION: INR" />

        <label className="flex items-start gap-ds-space-100 text-[13px] text-ds-text">
          <input
            type="checkbox"
            checked={requireApproval}
            onChange={(e) => setRequireApproval(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <strong>Require approval for chargeable work</strong>
            <span className="block text-[12px] text-ds-text-subtle">
              When enabled, Extra Chargeable work orders must have priced lines and be approved by a second user.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-ds-space-100 text-[13px] text-ds-text">
          <input type="checkbox" checked={allowUrgent} onChange={(e) => setAllowUrgent(e.target.checked)} className="mt-0.5" />
          <span>
            <strong>Allow urgent safety repairs before approval</strong>
            <span className="block text-[12px] text-ds-text-subtle">
              Allows urgent faults to move to &ldquo;Repaired (Pending Approval)&rdquo; before commercial sign-off.
            </span>
          </span>
        </label>

        <TextField
          label="Compliance Reminder Offsets (days before due, comma-separated)"
          value={offsetsText}
          onChange={(e) => setOffsetsText(e.target.value)}
          description="Default: 60, 30, 7"
        />

        <label className="flex items-start gap-ds-space-100 text-[13px] text-ds-text">
          <input
            type="checkbox"
            checked={maintenanceMode}
            onChange={(e) => setMaintenanceMode(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <strong>Maintenance mode</strong>
            <span className="block text-[12px] text-ds-text-subtle">
              Signals planned maintenance downtime (flag persisted for deployment/ops scripts).
            </span>
          </span>
        </label>

        <Button type="submit" appearance="primary" iconBefore={<Save className="h-4 w-4" />} isLoading={save.isPending}>
          Save Settings
        </Button>
      </form>
    </div>
  );
}
