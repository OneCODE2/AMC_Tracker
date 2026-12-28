import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContextFromCookie, hasPermission, type AuthContext } from "./authz";

const uuidSchema = z.string().uuid();

export function apiError(code: string, message: string, status: number): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function isUuid(value: string): boolean {
  return uuidSchema.safeParse(value).success;
}

export async function requireAuth(
  permission?: string,
  forbiddenMessage?: string,
): Promise<{ ctx: AuthContext; error: null } | { ctx: null; error: NextResponse }> {
  const ctx = await getAuthContextFromCookie();
  if (!ctx) {
    return { ctx: null, error: apiError("UNAUTHORIZED", "Sign in required.", 401) };
  }
  if (permission && !hasPermission(ctx, permission, { companyId: ctx.companyId })) {
    return {
      ctx: null,
      error: apiError("FORBIDDEN", forbiddenMessage ?? `Permission ${permission} required.`, 403),
    };
  }
  return { ctx, error: null };
}
