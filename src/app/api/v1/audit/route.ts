import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api";
import { relatedWarehouseScopeWhere, resolveAllowedScope } from "@/lib/authz";

export async function GET(req: Request) {
  const { ctx, error } = await requireAuth("audit.view");
  if (error) return error;

  const url = new URL(req.url);
  const entityType = url.searchParams.get("entityType") || undefined;
  const action = url.searchParams.get("action") || undefined;
  const page = Math.max(1, Number(url.searchParams.get("page") || "1"));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") || "50")));

  const scope = resolveAllowedScope(ctx, "audit.view");
  const where = {
    companyId: ctx.companyId,
    ...(entityType ? { entityType } : {}),
    ...(action ? { action: { contains: action, mode: "insensitive" as const } } : {}),
    ...relatedWarehouseScopeWhere(scope, { includeNullWarehouse: true }),
  };

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: {
        actor: { select: { fullName: true, email: true } },
        warehouse: { select: { code: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return NextResponse.json({ data: logs, meta: { page, pageSize, total } });
}
