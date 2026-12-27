import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, requireAuth } from "@/lib/api";
import { isSuperAdminContext } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { provisionWorkspace } from "@/lib/workspace-bootstrap";

const createWorkspaceSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Workspace code must be at least 2 characters.")
    .max(32, "Workspace code must be at most 32 characters.")
    .regex(/^[A-Za-z0-9_-]+$/, "Code may only contain letters, numbers, dashes, and underscores."),
  name: z.string().trim().min(2, "Workspace name is required.").max(120),
  defaultCurrency: z.string().trim().min(3).max(3).optional(),
  isDemo: z.boolean().optional(),
  adminUser: z
    .object({
      fullName: z.string().trim().min(2, "Admin name is required.").max(120),
      email: z.string().trim().email("Valid admin email is required."),
      password: z.string().min(8, "Password must be at least 8 characters.").optional(),
    })
    .optional(),
});

export async function GET() {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  if (!isSuperAdminContext(ctx)) {
    return apiError("FORBIDDEN", "Super Admin access required to view all workspaces.", 403);
  }

  const workspaces = await prisma.company.findMany({
    select: {
      id: true,
      code: true,
      name: true,
      isDemo: true,
      createdAt: true,
      updatedAt: true,
      deletedAt: true,
      settings: {
        select: {
          defaultCurrency: true,
          maintenanceMode: true,
        },
      },
      _count: {
        select: {
          sites: { where: { deletedAt: null } },
          warehouses: { where: { deletedAt: null } },
          users: { where: { deletedAt: null } },
          workOrders: { where: { deletedAt: null } },
          assets: { where: { deletedAt: null } },
        },
      },
    },
    orderBy: [{ deletedAt: "asc" }, { isDemo: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({
    data: workspaces.map((w) => ({
      id: w.id,
      code: w.code,
      name: w.name,
      isDemo: w.isDemo,
      isArchived: Boolean(w.deletedAt),
      deletedAt: w.deletedAt,
      createdAt: w.createdAt,
      updatedAt: w.updatedAt,
      defaultCurrency: w.settings?.defaultCurrency ?? "INR",
      maintenanceMode: w.settings?.maintenanceMode ?? false,
      counts: w._count,
      isActiveWorkspace: w.id === ctx.companyId,
    })),
    meta: { total: workspaces.length },
  });
}

export async function POST(req: Request) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  if (!isSuperAdminContext(ctx)) {
    return apiError("FORBIDDEN", "Super Admin access required to create workspaces.", 403);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = createWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid workspace payload.", 400);
  }

  const code = parsed.data.code.toUpperCase();
  const existingCode = await prisma.company.findUnique({ where: { code }, select: { id: true } });
  if (existingCode) {
    return apiError("CODE_EXISTS", `A workspace with code "${code}" already exists.`, 409);
  }

  if (parsed.data.adminUser) {
    const existingEmail = await prisma.user.findUnique({
      where: { email: parsed.data.adminUser.email.toLowerCase() },
      select: { id: true },
    });
    if (existingEmail) {
      return apiError("EMAIL_EXISTS", "A user with that admin email already exists.", 409);
    }
  }

  const result = await prisma.$transaction((tx) =>
    provisionWorkspace(tx, {
      code,
      name: parsed.data.name,
      defaultCurrency: parsed.data.defaultCurrency,
      isDemo: parsed.data.isDemo,
      actorId: ctx.userId,
      adminUser: parsed.data.adminUser,
    }),
  );

  return NextResponse.json({ data: result }, { status: 201 });
}
