import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthContextFromCookie, hasPermission } from "@/lib/authz";

export async function GET() {
    const ctx = await getAuthContextFromCookie();
    if (!ctx) {
        return NextResponse.json(
            { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
            { status: 401 },
        );
    }

    if (!hasPermission(ctx, "users.view", { companyId: ctx.companyId })) {
        return NextResponse.json(
            { error: { code: "FORBIDDEN", message: "You do not have permission to view roles." } },
            { status: 403 },
        );
    }

    const roles = await prisma.role.findMany({
        where: { companyId: ctx.companyId },
        include: {
            rolePermissions: {
                include: { permission: true },
            },
        },
        orderBy: { name: "asc" },
    });

    return NextResponse.json({
        data: roles.map((r) => ({
            id: r.id,
            code: r.code,
            name: r.name,
            description: r.description,
            isSystem: r.isSystem,
            permissions: r.rolePermissions.map((rp) => rp.permission.code).sort(),
        })),
    });
}
