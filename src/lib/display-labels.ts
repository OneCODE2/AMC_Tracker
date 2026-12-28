/**
 * Centralized human-readable display labels for raw database codes, enum keys,
 * and internal identifiers across all UI modules.
 */

/**
 * Fallback formatter that converts `UPPER_SNAKE_CASE` or `camelCase` / `PascalCase`
 * into Title Case words (e.g. `REPAIRED_PENDING_APPROVAL` -> `Repaired Pending Approval`).
 */
export function humanizeCode(value: string | null | undefined, fallback = "—"): string {
  if (!value) return fallback;
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const WAREHOUSE_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  DECOMMISSIONED: "Decommissioned",
  DRAFT: "Draft",
};

export function formatWarehouseStatus(code: string | null | undefined): string {
  if (!code) return "—";
  return WAREHOUSE_STATUS_LABELS[code] ?? humanizeCode(code);
}

const VERSION_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  ARCHIVED: "Archived",
};

export function formatVersionStatus(code: string | null | undefined): string {
  if (!code) return "—";
  return VERSION_STATUS_LABELS[code] ?? humanizeCode(code);
}

const WORK_ORDER_STATUS_LABELS: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  PENDING_APPROVAL: "Pending Approval",
  REPAIRED_PENDING_APPROVAL: "Repaired (Pending Approval)",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  DONE: "Done",
  VERIFIED: "Verified",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
};

export function formatWorkOrderStatus(code: string | null | undefined): string {
  if (!code) return "—";
  return WORK_ORDER_STATUS_LABELS[code] ?? humanizeCode(code);
}

const BILLING_TYPE_LABELS: Record<string, string> = {
  COVERED_AMC: "Covered in AMC",
  EXTRA_CHARGEABLE: "Extra Chargeable",
};

export function formatBillingType(code: string | null | undefined): string {
  if (!code) return "—";
  return BILLING_TYPE_LABELS[code] ?? humanizeCode(code);
}

const VISIT_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  VERIFIED: "Verified",
};

export function formatVisitStatus(code: string | null | undefined): string {
  if (!code) return "—";
  return VISIT_STATUS_LABELS[code] ?? humanizeCode(code);
}

const SCHEDULE_SLOT_STATUS_LABELS: Record<string, string> = {
  PLANNED: "Planned",
  DUE: "Due",
  OVERDUE: "Overdue",
  DONE: "Completed",
  COMPLETED: "Completed",
  MISSED: "Missed",
  RESCHEDULED: "Rescheduled",
  SKIPPED: "Skipped",
};

export function formatScheduleSlotStatus(code: string | null | undefined): string {
  if (!code) return "—";
  return SCHEDULE_SLOT_STATUS_LABELS[code] ?? humanizeCode(code);
}

const ASSET_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Active",
  IN_SERVICE: "In Service",
  UNDER_REPAIR: "Under Repair",
  OUT_OF_SERVICE: "Out of Service",
  RETIRED: "Retired",
  CONDEMNED: "Condemned",
};

export function formatAssetStatus(code: string | null | undefined): string {
  if (!code) return "—";
  return ASSET_STATUS_LABELS[code] ?? humanizeCode(code);
}

const COMPLIANCE_STATUS_LABELS: Record<string, string> = {
  FILED: "Filed",
  OVERDUE: "Overdue",
  DUE_SOON: "Due Soon",
  UPCOMING: "Upcoming",
};

export function formatComplianceStatus(code: string | null | undefined): string {
  if (!code) return "—";
  return COMPLIANCE_STATUS_LABELS[code] ?? humanizeCode(code);
}

const IMPORT_STATUS_LABELS: Record<string, string> = {
  PREVIEWED: "Previewed",
  APPLIED: "Applied",
  FAILED: "Failed",
  PENDING: "Pending",
};

export function formatImportStatus(code: string | null | undefined): string {
  if (!code) return "—";
  return IMPORT_STATUS_LABELS[code] ?? humanizeCode(code);
}

const BACKUP_STATUS_LABELS: Record<string, string> = {
  SUCCESS: "Success",
  FAILED: "Failed",
  RUNNING: "In Progress",
  PENDING: "Pending",
};

export function formatBackupStatus(code: string | null | undefined): string {
  if (!code) return "—";
  return BACKUP_STATUS_LABELS[code] ?? humanizeCode(code);
}

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  SITE_MANAGER: "Site Manager",
  WAREHOUSE_MANAGER: "Warehouse Manager",
  COMMERCIAL_APPROVER: "Commercial Approver",
  AMC_VENDOR: "AMC Vendor",
  TECHNICIAN: "Technician",
  TECH: "Technician",
  AUDITOR: "Auditor",
  VIEWER: "Viewer",
};

export function formatRoleCode(code: string | null | undefined): string {
  if (!code) return "—";
  return ROLE_LABELS[code] ?? humanizeCode(code);
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  CREATE: "Created",
  UPDATE: "Updated",
  DELETE: "Deleted",
  APPROVE: "Approved",
  REJECT: "Rejected",
  SUBMIT: "Submitted",
  PUBLISH: "Published",
  LOGIN: "Signed In",
  LOGOUT: "Signed Out",
  IMPORT: "Imported",
  EXPORT: "Exported",
};

export function formatAuditAction(action: string | null | undefined): string {
  if (!action) return "—";
  return AUDIT_ACTION_LABELS[action] ?? humanizeCode(action);
}

export function formatEntityType(entityType: string | null | undefined): string {
  if (!entityType) return "—";
  return humanizeCode(entityType);
}
