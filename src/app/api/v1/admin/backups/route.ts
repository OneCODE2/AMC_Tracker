import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

/**
 * Read-only backup status endpoint.
 * Intentionally exposes NO restore or delete mutation — restore is CLI-only (`scripts/restore.sh`).
 */
export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "system.health", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission system.health required." } }, { status: 403 });
  }

  const runs = await prisma.backupRun.findMany({
    orderBy: { startedAt: "desc" },
    take: 30,
  });

  return NextResponse.json({
    data: runs.map((r) => ({
      ...r,
      sizeBytes: r.sizeBytes !== null ? Number(r.sizeBytes) : null,
    })),
  });
}
