export interface NavItemConfig {
  id: string;
  label: string;
  href: string;
  iconKey:
    | "dashboard"
    | "workspaces"
    | "warehouses"
    | "catalog"
    | "assets"
    | "schedule"
    | "visits"
    | "workOrders"
    | "approvals"
    | "compliance"
    | "imports"
    | "reports"
    | "users"
    | "audit"
    | "settings"
    | "health"
    | "backups";
  permission?: string;
  superAdminOnly?: boolean;
  phaseBadge?: string;
}

export interface NavSectionConfig {
  title?: string;
  items: NavItemConfig[];
}

export const APP_NAV_SECTIONS: NavSectionConfig[] = [
  {
    items: [
      { id: "dashboard", label: "Dashboard", href: "/", iconKey: "dashboard" },
      { id: "warehouses", label: "Warehouses", href: "/warehouses", iconKey: "warehouses", permission: "org.view" },
      { id: "compare", label: "Compare Matrix", href: "/compare", iconKey: "reports", permission: "equipment_list.view" },
    ],
  },
  {
    title: "Registers & AMC",
    items: [
      { id: "catalog", label: "Equipment Catalog", href: "/catalog", iconKey: "catalog", permission: "catalog.view" },
      { id: "assets", label: "Assets", href: "/assets", iconKey: "assets", permission: "asset.view" },
      { id: "schedule", label: "AMC Schedule", href: "/schedule", iconKey: "schedule", permission: "schedule.view" },
      { id: "visits", label: "Visits", href: "/visits", iconKey: "visits", permission: "visit.view" },
      { id: "work-orders", label: "Work Orders", href: "/work-orders", iconKey: "workOrders", permission: "work_order.view" },
      { id: "approvals", label: "Approvals", href: "/approvals", iconKey: "approvals", permission: "work_order.approve" },
    ],
  },
  {
    title: "Compliance & Data",
    items: [
      { id: "compliance", label: "Compliance", href: "/compliance", iconKey: "compliance", permission: "compliance.view" },
      { id: "imports", label: "Import / Export", href: "/imports", iconKey: "imports", permission: "import.run" },
      { id: "reports", label: "Reports", href: "/reports", iconKey: "reports", permission: "report.view" },
    ],
  },
  {
    title: "Administration",
    items: [
      { id: "workspaces", label: "Workspaces", href: "/admin/workspaces", iconKey: "workspaces", superAdminOnly: true },
      { id: "users", label: "Users & Roles", href: "/admin/users", iconKey: "users", permission: "users.view" },
      { id: "audit", label: "Audit Log", href: "/admin/audit", iconKey: "audit", permission: "audit.view" },
      { id: "settings", label: "Settings", href: "/admin/settings", iconKey: "settings", permission: "settings.manage" },
      { id: "health", label: "System Health", href: "/admin/health", iconKey: "health", permission: "system.health" },
      { id: "backups", label: "Backup Status", href: "/admin/backups", iconKey: "backups", permission: "system.health" },
    ],
  },
];
