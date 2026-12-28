import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { hasPermission } from "@/lib/authz";
import { getStorageProvider } from "@/lib/storage/local";

/**
 * RBAC-protected attachment download stream.
 * Never exposes public filesystem paths; returns 404 for unauthorized warehouses (AT-7).
 */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) return apiError("NOT_FOUND", "Attachment not found.", 404);

  const att = await prisma.attachment.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    include: { warehouse: { select: { siteId: true } } },
  });
  if (!att) return apiError("NOT_FOUND", "Attachment not found.", 404);

  const allowed = att.warehouseId
    ? hasPermission(ctx, "attachment.view", {
        companyId: att.companyId,
        siteId: att.warehouse?.siteId ?? null,
        warehouseId: att.warehouseId,
      })
    : hasPermission(ctx, "attachment.view", { companyId: att.companyId });

  if (!allowed) return apiError("NOT_FOUND", "Attachment not found.", 404);

  const storage = getStorageProvider();
  if (!(await storage.exists(att.storageKey))) {
    return apiError("FILE_MISSING", "Stored file missing on disk.", 404);
  }

  const stream = await storage.getStream(att.storageKey);
  const webStream = Readable.toWeb(stream) as ReadableStream;
  const safeName = att.originalFilename.replace(/["\r\n]/g, "_");

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": att.mimeType,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
