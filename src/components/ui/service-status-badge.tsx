import { Lozenge } from "@/components/ui/badge";
import type { ServiceStatus } from "@/modules/equipment-lists/service";

export function serviceStatusSurfaceClass(status: ServiceStatus): string {
  if (status === "OK") return "bg-ds-background-success";
  if (status === "DUE") return "bg-ds-background-danger";
  return "";
}

export function serviceStatusSelectClass(status: ServiceStatus): string {
  if (status === "OK") return "border-ds-border-success text-ds-text-success";
  if (status === "DUE") return "border-ds-border-danger text-ds-text-danger";
  return "border-ds-border text-ds-text-subtle";
}

export function ServiceStatusBadge({
  status,
  label,
}: {
  status: ServiceStatus;
  label?: string;
}) {
  if (status === "OK") return <Lozenge appearance="success">{label ?? "OK"}</Lozenge>;
  if (status === "DUE") return <Lozenge appearance="removed">{label ?? "Due"}</Lozenge>;
  return <Lozenge appearance="default">{label ?? "Not Set"}</Lozenge>;
}

export function WarehouseServiceSummaryBadges({
  setOkCount,
  dueCount,
}: {
  setOkCount: number;
  dueCount: number;
}) {
  if (setOkCount === 0 && dueCount === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {setOkCount > 0 && <Lozenge appearance="success">{`${setOkCount} OK`}</Lozenge>}
      {dueCount > 0 && <Lozenge appearance="removed">{`${dueCount} Due`}</Lozenge>}
    </span>
  );
}
