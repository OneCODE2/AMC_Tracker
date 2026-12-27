import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";
import { buildErrorReportWorkbook } from "@/modules/imports/oclp-importer";

const idSchema = z.string().uuid();

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
  if (!hasPermission(ctx, "import.run", { companyId: ctx.companyId })) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Permission import.run required." } }, { status: 403 });
  }

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Import job not found." } }, { status: 404 });
  }

  const buffer = await buildErrorReportWorkbook(prisma, id, ctx.companyId);
  if (!buffer) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Import job not found." } }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="oclp-import-report-${id.slice(0, 8)}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
