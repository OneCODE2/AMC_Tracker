import { NextResponse } from "next/server";
import {
  buildGoogleAuthUrl,
  createOAuthStateCookieValue,
  generateOAuthStateAndPkce,
  getGoogleClientConfig,
  GOOGLE_OAUTH_COOKIE_NAME,
  isGoogleOAuthConfigured,
  resolveGoogleRedirectUri,
} from "@/lib/google-oauth";

export async function GET(req: Request) {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", req.url));
  }

  const { clientId } = getGoogleClientConfig();
  const redirectUri = resolveGoogleRedirectUri(req.url);
  const { state, codeVerifier, codeChallenge } = generateOAuthStateAndPkce();

  const authUrl = buildGoogleAuthUrl({
    clientId,
    redirectUri,
    state,
    codeChallenge,
  });

  const cookieValue = createOAuthStateCookieValue({
    state,
    codeVerifier,
    redirectUri,
  });

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  return res;
}
