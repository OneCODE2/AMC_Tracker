import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";
import { applyOclpImport } from "@/modules/imports/oclp-importer";
import { parseOclpWorkbookBuffer } from "@/modules/imports/oclp-parser";

export async function GET() {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "import.run", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission import.run required." } }, { status: 403 });
  }

  const jobs = await prisma.importJob.findMany({
    where: { companyId: ctx.companyId },
    include: {
      _count: { select: { errors: true, quarantine: true } },
      uploadedBy: { select: { fullName: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return NextResponse.json({ data: jobs });
}

export async function POST(req: Request) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "import.run", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission import.run required." } }, { status: 403 });
  }

  const contentType = req.headers.get("content-type") ?? "";
  let mode: "preview" | "apply" = "preview";
  let filename = "AMC_Tracker_OCLP.xlsx";
  let buffer: Buffer;

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    mode = form.get("mode") === "apply" ? "apply" : "preview";
    const file = form.get("file");
    if (file && file instanceof File) {
      filename = file.name;
      buffer = Buffer.from(await file.arrayBuffer());
    } else {
      const sourcePath = path.resolve(process.cwd(), "docs/source/AMC_Tracker_OCLP.xlsx");
      buffer = await readFile(sourcePath);
    }
  } else {
    const body = (await req.json().catch(() => ({}))) as { mode?: string };
    mode = body.mode === "apply" ? "apply" : "preview";
    const sourcePath = path.resolve(process.cwd(), "docs/source/AMC_Tracker_OCLP.xlsx");
    buffer = await readFile(sourcePath);
  }

  try {
    const parsed = await parseOclpWorkbookBuffer(buffer);
    if (mode === "preview") {
      return NextResponse.json({
        data: {
          mode: "preview",
          filename,
          summary: parsed.summary,
          warehouses: parsed.warehouses.map((w) => ({
            code: w.code,
            occupantName: w.occupantName,
            pumpNote: w.pumpNote,
            doneCount: w.scheduleMonths.filter((m) => m.statusCode === "DONE").length,
          })),
          sampleQuarantined: parsed.quarantinedLogRows.slice(0, 5),
        },
      });
    }

    const applied = await applyOclpImport(prisma, parsed, {
      companyId: ctx.companyId,
      actorId: ctx.userId,
      filename,
      fileBuffer: buffer,
    });

    return NextResponse.json({
      data: {
        mode: "apply",
        filename,
        ...applied,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: { code: "IMPORT_FAILED", message: err instanceof Error ? err.message : "Failed to parse workbook." } },
      { status: 400 },
    );
  }
}
