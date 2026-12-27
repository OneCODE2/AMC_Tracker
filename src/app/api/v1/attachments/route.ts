import { randomUUID } from "node:crypto";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission, resolveAllowedScope } from "@/lib/authz";
import { getStorageProvider } from "@/lib/storage/local";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export async function GET(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const url = new URL(req.url);
  const entityType = url.searchParams.get("entityType");
  const entityId = url.searchParams.get("entityId");
  const scope = resolveAllowedScope(ctx, "attachment.view");

  const attachments = await prisma.attachment.findMany({
    where: {
      companyId: ctx.companyId,
      deletedAt: null,
      ...(entityType ? { entityType } : {}),
      ...(entityId ? { entityId } : {}),
      ...(scope.allInCompany
        ? {}
        : {
            OR: [
              { warehouseId: null },
              ...(scope.siteIds.length > 0 ? [{ warehouse: { siteId: { in: scope.siteIds } } }] : []),
              ...(scope.warehouseIds.length > 0 ? [{ warehouseId: { in: scope.warehouseIds } }] : []),
            ],
          }),
    },
    select: {
      id: true,
      entityType: true,
      entityId: true,
      warehouseId: true,
      originalFilename: true,
      mimeType: true,
      sizeBytes: true,
      sha256: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ data: attachments });
}

export async function POST(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: { code: "INVALID_FORM", message: "Expected multipart/form-data." } }, { status: 400 });
  }

  const file = form.get("file");
  const entityType = String(form.get("entityType") ?? "").trim();
  const entityId = String(form.get("entityId") ?? "").trim();
  const warehouseIdRaw = form.get("warehouseId");
  const warehouseId = warehouseIdRaw ? String(warehouseIdRaw).trim() : null;

  if (!(file instanceof File) || !entityType || !entityId) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "file, entityType, and entityId are required." } },
      { status: 400 },
    );
  }

  if (file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: { code: "INVALID_SIZE", message: "File must be between 1 byte and 10 MB." } },
      { status: 422 },
    );
  }

  if (warehouseId) {
    const wh = await prisma.warehouse.findFirst({ where: { id: warehouseId, companyId: ctx.companyId, deletedAt: null } });
    if (!wh || !hasPermission(ctx, "attachment.upload", { companyId: ctx.companyId, siteId: wh.siteId, warehouseId: wh.id })) {
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "Warehouse not found." } }, { status: 404 });
    }
  } else if (!hasPermission(ctx, "attachment.upload", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Upload permission required." } }, { status: 403 });
  }

  const ext = path.extname(file.name).slice(0, 12).replace(/[^a-zA-Z0-9.]/g, "");
  const storageKey = `${ctx.companyId}/${warehouseId ?? "site"}/${randomUUID()}${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const storage = getStorageProvider();
  const stored = await storage.put(storageKey, buffer, file.type || "application/octet-stream");

  const record = await prisma.attachment.create({
    data: {
      companyId: ctx.companyId,
      warehouseId,
      entityType,
      entityId,
      originalFilename: path.basename(file.name),
      storageKey,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: stored.sizeBytes,
      sha256: stored.sha256,
      uploadedById: ctx.userId,
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId: ctx.companyId,
      warehouseId,
      actorId: ctx.userId,
      action: "ATTACHMENT_UPLOADED",
      entityType,
      entityId,
      newValue: { attachmentId: record.id, filename: record.originalFilename, sizeBytes: record.sizeBytes },
    },
  });

  return NextResponse.json({ data: record }, { status: 201 });
}
