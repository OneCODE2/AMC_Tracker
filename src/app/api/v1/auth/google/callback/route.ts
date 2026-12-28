import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  exchangeGoogleCode,
  fetchGoogleUserInfo,
  GOOGLE_OAUTH_COOKIE_NAME,
  isGoogleOAuthConfigured,
  safeCompareStrings,
  verifyOAuthStateCookieValue,
} from "@/lib/google-oauth";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";

function redirectWithError(reqUrl: string, errorCode: string) {
  const res = NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(errorCode)}`, reqUrl));
  res.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}

export async function GET(req: Request) {
  if (!isGoogleOAuthConfigured()) {
    return redirectWithError(req.url, "google_not_configured");
  }

  const url = new URL(req.url);
  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectWithError(req.url, oauthError === "access_denied" ? "google_cancelled" : "google_oauth_failed");
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    return redirectWithError(req.url, "google_invalid_callback");
  }

  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(GOOGLE_OAUTH_COOKIE_NAME)?.value;
  const savedState = verifyOAuthStateCookieValue(stateCookie);

  if (!savedState || !safeCompareStrings(savedState.state, state)) {
    return redirectWithError(req.url, "google_state_mismatch");
  }

  try {
    const { accessToken } = await exchangeGoogleCode({
      code,
      codeVerifier: savedState.codeVerifier,
      redirectUri: savedState.redirectUri,
    });

    const userInfo = await fetchGoogleUserInfo(accessToken);
    if (!userInfo.email_verified) {
      return redirectWithError(req.url, "google_email_unverified");
    }

    const email = userInfo.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return redirectWithError(req.url, "google_account_not_found");
    }

    if (!user.isActive || user.deletedAt) {
      return redirectWithError(req.url, "google_account_disabled");
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        companyId: user.companyId,
        actorId: user.id,
        action: "AUTH_LOGIN_GOOGLE",
        entityType: "user",
        entityId: user.id,
        newValue: { email: user.email, provider: "google", googleSub: userInfo.sub },
      },
    });

    const token = createSessionToken({
      userId: user.id,
      companyId: user.companyId,
      email: user.email,
    });

    const res = NextResponse.redirect(new URL("/", req.url));
    res.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Number(process.env.SESSION_TTL_HOURS || "24") * 3600,
    });
    return res;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return redirectWithError(req.url, "google_oauth_failed");
  }
}
