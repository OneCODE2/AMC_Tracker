import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission, resolveAllowedScope } from "@/lib/authz";
import { sanitizeExcelText } from "@/lib/excel/sanitize";

/**
 * RBAC-scoped Excel export (.xlsx).
 * - Intersects allowed warehouse scope so WH-01 users NEVER see WH-02 rows (AT-7).
 * - Neutralises Excel formula injection.
 * - Includes explicit "Exports are NOT backups" banner.
 */
export async function GET(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "report.export", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission report.export required." } }, { status: 403 });
  }

  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? "equipment";
  const scope = resolveAllowedScope(ctx, "report.export");
  const whWhere = scope.allInCompany
    ? { companyId: ctx.companyId, deletedAt: null }
    : {
        companyId: ctx.companyId,
        deletedAt: null,
        OR: [
          ...(scope.siteIds.length > 0 ? [{ siteId: { in: scope.siteIds } }] : []),
          ...(scope.warehouseIds.length > 0 ? [{ id: { in: scope.warehouseIds } }] : []),
        ],
      };

  const warehouses = await prisma.warehouse.findMany({ where: whWhere, orderBy: { code: "asc" } });
  const allowedIds = warehouses.map((w) => w.id);

  const wb = new ExcelJS.Workbook();
  const notice = wb.addWorksheet("Notice");
  notice.addRow(["OCLP AMC Tracker — Report Export"]);
  notice.addRow(["IMPORTANT: Exports are NOT backups. They exclude attachments, password hashes, and RBAC assignments."]);
  notice.addRow(["Generated At", new Date().toISOString()]);
  notice.addRow(["Exported By", sanitizeExcelText(ctx.email)]);
  notice.addRow(["Scope Warehouses", warehouses.map((w) => w.code).join(", ") || "None"]);
  notice.getRow(1).font = { bold: true };

  if (type === "equipment") {
    const ws = wb.addWorksheet("Equipment Register");
    ws.addRow(["WH Code", "Warehouse Name", "Version", "Equipment Type", "Presence", "Quantity", "Notes"]);
    ws.getRow(1).font = { bold: true };

    const lists = await prisma.equipmentListVersion.findMany({
      where: { companyId: ctx.companyId, warehouseId: { in: allowedIds }, status: "PUBLISHED", deletedAt: null },
      include: {
        warehouse: { select: { code: true, displayName: true } },
        lines: { include: { equipmentType: { select: { name: true } } }, orderBy: { equipmentType: { name: "asc" } } },
      },
      orderBy: { warehouse: { code: "asc" } },
    });

    for (const list of lists) {
      for (const line of list.lines) {
        ws.addRow([
          sanitizeExcelText(list.warehouse.code),
          sanitizeExcelText(list.warehouse.displayName),
          `v${list.versionNo}`,
          sanitizeExcelText(line.equipmentType.name),
          line.presence,
          line.quantity ?? "",
          sanitizeExcelText(line.notes ?? line.rawSourceValue ?? ""),
        ]);
      }
    }
  } else if (type === "chargeable" || type === "summary") {
    const canViewPrices = hasPermission(ctx, "prices.view", { companyId: ctx.companyId });
    const ws = wb.addWorksheet(type === "chargeable" ? "Chargeable Statement" : "Work Orders Summary");
    const headers = [
      "WO #",
      "Date",
      "WH Code",
      "Equipment",
      "Problem",
      "Billing Type",
      "Status",
      "Approved At",
      ...(canViewPrices ? ["Total Approved (INR)"] : []),
    ];
    ws.addRow(headers);
    ws.getRow(1).font = { bold: true };

    const wos = await prisma.workOrder.findMany({
      where: {
        companyId: ctx.companyId,
        warehouseId: { in: allowedIds },
        deletedAt: null,
        ...(type === "chargeable" ? { billingTypeCode: "EXTRA_CHARGEABLE" } : {}),
      },
      include: {
        warehouse: { select: { code: true } },
        equipmentType: { select: { name: true } },
        lines: true,
      },
      orderBy: { reportedOn: "desc" },
    });

    for (const wo of wos) {
      const total = wo.lines.reduce(
        (s, l) => s + (l.billingTypeCode === "EXTRA_CHARGEABLE" && l.lineTotal ? Number(l.lineTotal) : 0),
        0,
      );
      ws.addRow([
        sanitizeExcelText(wo.woNumber),
        wo.reportedOn.toISOString().slice(0, 10),
        sanitizeExcelText(wo.warehouse.code),
        sanitizeExcelText(wo.equipmentType?.name ?? ""),
        sanitizeExcelText(wo.problemText ?? ""),
        wo.billingTypeCode,
        wo.statusCode,
        wo.approvedAt ? wo.approvedAt.toISOString() : "",
        ...(canViewPrices ? [total] : []),
      ]);
    }
  } else if (type === "audit") {
    if (!hasPermission(ctx, "audit.view", { companyId: ctx.companyId })) {
      return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission audit.view required." } }, { status: 403 });
    }
    const ws = wb.addWorksheet("AuditLog");
    ws.addRow(["Timestamp", "Actor", "Warehouse", "Action", "Entity Type", "Entity ID", "New Value"]);
    ws.getRow(1).font = { bold: true };

    const logs = await prisma.auditLog.findMany({
      where: {
        companyId: ctx.companyId,
        ...(scope.allInCompany ? {} : { OR: [{ warehouseId: null }, { warehouseId: { in: allowedIds } }] }),
      },
      include: { actor: { select: { email: true } }, warehouse: { select: { code: true } } },
      orderBy: { createdAt: "desc" },
      take: 1000,
    });

    for (const l of logs) {
      ws.addRow([
        l.createdAt.toISOString(),
        sanitizeExcelText(l.actor?.email ?? "system"),
        sanitizeExcelText(l.warehouse?.code ?? "COMPANY"),
        sanitizeExcelText(l.action),
        sanitizeExcelText(l.entityType),
        sanitizeExcelText(l.entityId),
        sanitizeExcelText(JSON.stringify(l.newValue ?? {})),
      ]);
    }
  }

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="oclp-${type}-export.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
