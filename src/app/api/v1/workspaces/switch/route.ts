import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, requireAuth } from "@/lib/api";
import { getAccessibleWorkspaces } from "@/lib/authz";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";

const switchSchema = z.object({
  workspaceId: z.string().uuid("Valid workspace ID is required."),
});

export async function POST(req: Request) {
  const { ctx, error } = await requireAuth();
  if (error) return error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = switchSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid workspace ID.", 400);
  }

  const accessible = await getAccessibleWorkspaces(ctx);
  const target = accessible.find((w) => w.id === parsed.data.workspaceId);
  if (!target) {
    return apiError("NOT_FOUND", "Workspace not found or access denied.", 404);
  }

  const token = createSessionToken({
    userId: ctx.userId,
    companyId: target.id,
    email: ctx.email,
  });

  const res = NextResponse.json({ data: { activeWorkspace: target } });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Number(process.env.SESSION_TTL_HOURS || "24") * 3600,
  });
  return res;
}
