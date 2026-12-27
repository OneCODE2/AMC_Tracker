"use client";

import { useQuery } from "@tanstack/react-query";
import { DatabaseBackup, ExternalLink } from "lucide-react";
import { Lozenge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { formatBackupStatus } from "@/lib/display-labels";

interface BackupRunRow {
  id: string;
  startedAt: string;
  completedAt: string | null;
  status: string;
  backupType: string;
  dbFile: string | null;
  sha256: string | null;
  sizeBytes: number | null;
  restoreTestStatus: string | null;
  errorMessage: string | null;
}

export default function BackupStatusPage() {
  const query = useQuery({
    queryKey: ["backup-runs"],
    queryFn: async () => {
      const res = await fetch("/api/v1/admin/backups");
      if (!res.ok) throw new Error("Permission system.health required.");
      return ((await res.json()) as { data: BackupRunRow[] }).data;
    },
  });

  return (
    <div className="space-y-ds-space-250">
      <PageHeader
        title="Backup Status"
        description="Read-only history of nightly and pre-deploy backups (PostgreSQL + attachments + automated restore test)."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Backup Status" }]}
        actions={
          <a
            href="/api/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 h-8 px-ds-space-150 rounded-ds-border-radius-100 border border-ds-border bg-ds-surface hover:bg-ds-surface-hovered text-[13px] font-medium text-ds-text"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            OpenAPI JSON
          </a>
        }
      />

      <SectionMessage appearance="information" title="Restore is CLI-only for safety">
        This page shows backup status and restore-test history <strong>only</strong> (no restore button exists in the web
        UI). To restore, a technical maintainer must run <code>./scripts/restore.sh &lt;backup_dir&gt; &lt;env&gt;</code>{" "}
        on the server with typed confirmation.
      </SectionMessage>

      <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-x-auto shadow-[var(--token--ds-shadow-raised)]">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-ds-border bg-ds-surface-sunken text-[12px] font-semibold text-ds-text-subtle">
              <th className="px-ds-space-200 py-ds-space-100">Started</th>
              <th className="px-ds-space-200 py-ds-space-100">Type</th>
              <th className="px-ds-space-200 py-ds-space-100">Status</th>
              <th className="px-ds-space-200 py-ds-space-100">Restore Test</th>
              <th className="px-ds-space-200 py-ds-space-100">Size</th>
              <th className="px-ds-space-200 py-ds-space-100">SHA-256</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ds-border">
            {(query.data ?? []).length === 0 ? (
              <tr>
                <td colSpan={6} className="px-ds-space-200 py-ds-space-300 text-center text-ds-text-subtle">
                  <DatabaseBackup className="h-5 w-5 mx-auto mb-1 opacity-60" />
                  No backup runs recorded yet. Run <code>./scripts/backup.sh</code> on the server.
                </td>
              </tr>
            ) : (
              (query.data ?? []).map((r) => (
                <tr key={r.id}>
                  <td className="px-ds-space-200 py-ds-space-150 tabular-nums whitespace-nowrap">
                    {new Date(r.startedAt).toLocaleString()}
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150 font-mono text-[12px]">{r.backupType}</td>
                  <td className="px-ds-space-200 py-ds-space-150">
                    <Lozenge appearance={r.status === "SUCCESS" ? "success" : r.status === "FAILED" ? "removed" : "moved"}>
                      {formatBackupStatus(r.status)}
                    </Lozenge>
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150">
                    <Lozenge
                      appearance={r.restoreTestStatus === "PASSED" ? "success" : r.restoreTestStatus === "FAILED" ? "removed" : "default"}
                    >
                      {r.restoreTestStatus ?? "PENDING"}
                    </Lozenge>
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150 tabular-nums">
                    {r.sizeBytes !== null ? `${(r.sizeBytes / 1024).toFixed(1)} KB` : "—"}
                  </td>
                  <td className="px-ds-space-200 py-ds-space-150 font-mono text-[11px] text-ds-text-subtlest">
                    {r.sha256 ? `${r.sha256.slice(0, 16)}…` : "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
