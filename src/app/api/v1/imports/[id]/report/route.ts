import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, isUuid, requireAuth } from "@/lib/api";
import { buildErrorReportWorkbook } from "@/modules/imports/oclp-importer";

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await requireAuth("import.run");
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) return apiError("NOT_FOUND", "Import job not found.", 404);

  const buffer = await buildErrorReportWorkbook(prisma, id, ctx.companyId);
  if (!buffer) return apiError("NOT_FOUND", "Import job not found.", 404);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="oclp-import-report-${id.slice(0, 8)}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
