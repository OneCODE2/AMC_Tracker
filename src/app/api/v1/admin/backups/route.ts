import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api";

/**
 * Read-only backup status endpoint.
 * Intentionally exposes NO restore or delete mutation — restore is CLI-only (`scripts/restore.sh`).
 */
export async function GET() {
  const { error } = await requireAuth("system.health");
  if (error) return error;

  const runs = await prisma.backupRun.findMany({
    select: {
      id: true,
      startedAt: true,
      completedAt: true,
      status: true,
      backupType: true,
      dbFile: true,
      attachmentsFile: true,
      sha256: true,
      sizeBytes: true,
      restoreTestStatus: true,
      restoreTestAt: true,
      errorMessage: true,
    },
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
