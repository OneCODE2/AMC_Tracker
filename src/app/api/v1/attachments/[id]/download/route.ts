import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";
import { getStorageProvider } from "@/lib/storage/local";

const idSchema = z.string().uuid();

/**
 * RBAC-protected attachment download stream.
 * Never exposes public filesystem paths; returns 404 for unauthorized warehouses (AT-7).
 */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Attachment not found." } }, { status: 404 });
  }

  const att = await prisma.attachment.findFirst({
    where: { id, companyId: ctx.companyId, deletedAt: null },
    include: { warehouse: { select: { siteId: true } } },
  });
  if (!att) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Attachment not found." } }, { status: 404 });

  const allowed = att.warehouseId
    ? hasPermission(ctx, "attachment.view", {
        companyId: att.companyId,
        siteId: att.warehouse?.siteId ?? null,
        warehouseId: att.warehouseId,
      })
    : hasPermission(ctx, "attachment.view", { companyId: att.companyId });

  if (!allowed) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Attachment not found." } }, { status: 404 });
  }

  const storage = getStorageProvider();
  if (!(await storage.exists(att.storageKey))) {
    return NextResponse.json({ error: { code: "FILE_MISSING", message: "Stored file missing on disk." } }, { status: 404 });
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
