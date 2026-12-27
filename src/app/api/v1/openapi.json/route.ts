import { NextResponse } from "next/server";

const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "AMC Tracker API",
    version: "1.0.0",
    description:
      "Multi-workspace REST API for AMC tracking, equipment registers, work orders, approvals, compliance, attachments, reports, and imports. All warehouse-scoped endpoints return 404 for unassigned warehouses.",
  },
  servers: [{ url: "/api/v1", description: "Version 1 API" }],
  paths: {
    "/health": { get: { summary: "Health check (DB connectivity & latency)", tags: ["Platform"] } },
    "/auth/login": { post: { summary: "Sign in with email & password", tags: ["Auth"] } },
    "/auth/logout": { post: { summary: "Clear session cookie", tags: ["Auth"] } },
    "/auth/me": { get: { summary: "Current authenticated user, active workspace, accessible workspaces, and permissions", tags: ["Auth"] } },
    "/workspaces/switch": { post: { summary: "Switch active workspace in session cookie (verified server-side)", tags: ["Workspaces"] } },
    "/admin/workspaces": {
      get: { summary: "List all workspaces with counts (Super Admin only)", tags: ["Workspaces"] },
      post: { summary: "Create and bootstrap a new workspace (Super Admin only)", tags: ["Workspaces"] },
    },
    "/admin/workspaces/{id}": {
      patch: { summary: "Update, archive, or restore a workspace (Super Admin only)", tags: ["Workspaces"] },
    },
    "/warehouses": { get: { summary: "List warehouses scoped to caller", tags: ["Organisation"] } },
    "/warehouses/{id}": { get: { summary: "Warehouse detail (404 if unassigned)", tags: ["Organisation"] } },
    "/warehouses/{id}/equipment-list": {
      get: { summary: "Active equipment list, versions, and technician checklist preview", tags: ["Equipment Lists"] },
      put: { summary: "Save draft equipment list version", tags: ["Equipment Lists"] },
    },
    "/warehouses/{id}/equipment-list/publish": {
      post: { summary: "Publish draft version and archive previous published version", tags: ["Equipment Lists"] },
    },
    "/catalog/categories": {
      get: { summary: "List equipment categories", tags: ["Catalog"] },
      post: { summary: "Create new equipment category (data-driven)", tags: ["Catalog"] },
    },
    "/catalog/types": {
      get: { summary: "List equipment types (filters local types by warehouseId)", tags: ["Catalog"] },
      post: { summary: "Create global or warehouse-local equipment type", tags: ["Catalog"] },
    },
    "/compare": { get: { summary: "Warehouse × Equipment Type matrix + 559 listed / 547 dedup totals", tags: ["Equipment Lists"] } },
    "/assets": {
      get: { summary: "List tracked and shared assets", tags: ["Assets"] },
      post: { summary: "Create tracked asset", tags: ["Assets"] },
    },
    "/assets/{id}": { patch: { summary: "Update/confirm shared pump-house links", tags: ["Assets"] } },
    "/schedule": { get: { summary: "12-month AMC schedule board (96 slots)", tags: ["AMC"] } },
    "/visits": {
      get: { summary: "List visits", tags: ["Visits"] },
      post: { summary: "Create draft visit (date & technician mandatory)", tags: ["Visits"] },
    },
    "/visits/{id}/submit": { post: { summary: "Submit visit and mark linked slot DONE", tags: ["Visits"] } },
    "/work-orders": {
      get: { summary: "List work orders (prices masked without prices.view)", tags: ["Work Orders"] },
      post: { summary: "Log fault / create work order (price optional at logging)", tags: ["Work Orders"] },
    },
    "/work-orders/{id}": {
      get: { summary: "Work order detail with linked visits and part lines", tags: ["Work Orders"] },
      patch: { summary: "Update status, urgent flag, or billing override (reason required)", tags: ["Work Orders"] },
    },
    "/work-orders/{id}/lines": { post: { summary: "Add part or service line", tags: ["Work Orders"] } },
    "/work-orders/{id}/visits": { post: { summary: "Link visit to work order (multi-day job)", tags: ["Work Orders"] } },
    "/work-orders/{id}/approve": {
      post: { summary: "Approve chargeable work order (403 self-approval, 422 missing price)", tags: ["Work Orders"] },
    },
    "/work-orders/{id}/reject": { post: { summary: "Reject work order with comment", tags: ["Work Orders"] } },
    "/inspections": {
      get: { summary: "List inspections", tags: ["Inspections"] },
      post: { summary: "Submit checklist (FAIL items auto-create WorkOrders)", tags: ["Inspections"] },
    },
    "/compliance": {
      get: { summary: "List compliance rules and due items", tags: ["Compliance"] },
      post: { summary: "Create compliance item", tags: ["Compliance"] },
    },
    "/compliance/{id}": { patch: { summary: "Update or mark compliance item filed", tags: ["Compliance"] } },
    "/compliance/generate": { post: { summary: "Generate semi-annual Jan/Jul reminder items idempotently", tags: ["Compliance"] } },
    "/attachments": {
      get: { summary: "List scoped attachments", tags: ["Attachments"] },
      post: { summary: "Upload attachment outside public/ (10 MB max)", tags: ["Attachments"] },
    },
    "/attachments/{id}/download": { get: { summary: "RBAC-protected attachment stream (404 if unassigned)", tags: ["Attachments"] } },
    "/imports/oclp": {
      get: { summary: "List import history", tags: ["Imports"] },
      post: { summary: "Preview or transactionally apply legacy OCLP workbook (idempotent)", tags: ["Imports"] },
    },
    "/imports/{id}/report": { get: { summary: "Download .xlsx error & quarantine report", tags: ["Imports"] } },
    "/reports": { get: { summary: "Dashboard KPIs & monthly AMC rollup", tags: ["Reports"] } },
    "/reports/export": { get: { summary: "Download RBAC-scoped Excel export (?type=equipment|summary|chargeable|audit)", tags: ["Reports"] } },
    "/audit": { get: { summary: "Paginated append-only audit log", tags: ["Admin"] } },
    "/settings": {
      get: { summary: "Read company workflow settings", tags: ["Admin"] },
      patch: { summary: "Update approval gate, reminder offsets, maintenance mode", tags: ["Admin"] },
    },
    "/admin/users": { get: { summary: "List users and scoped role assignments", tags: ["Admin"] } },
    "/admin/roles": { get: { summary: "List data-driven roles and permission matrices", tags: ["Admin"] } },
    "/admin/backups": { get: { summary: "Read-only backup history (no restore endpoint in web app)", tags: ["Admin"] } },
  },
};

export async function GET() {
  return NextResponse.json(openApiSpec);
}
