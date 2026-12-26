import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertWarehouseAccess, AuthorizationError, getAuthContextFromCookie } from "@/lib/authz";

const idSchema = z.string().uuid();

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Warehouse not found." } },
      { status: 404 },
    );
  }

  const warehouse = await prisma.warehouse.findFirst({
    where: { id, deletedAt: null },
    include: {
      site: { select: { id: true, code: true, name: true } },
      occupancies: { orderBy: { startDate: "desc" } },
    },
  });

  if (!warehouse) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Warehouse not found." } },
      { status: 404 },
    );
  }

  try {
    assertWarehouseAccess(ctx, "org.view", {
      companyId: warehouse.companyId,
      siteId: warehouse.siteId,
      warehouseId: warehouse.id,
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Warehouse not found." } },
        { status: err.status },
      );
    }
    throw err;
  }

  return NextResponse.json({ data: warehouse });
}
