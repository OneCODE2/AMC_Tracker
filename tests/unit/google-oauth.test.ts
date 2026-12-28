import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildGoogleAuthUrl,
  createOAuthStateCookieValue,
  generateOAuthStateAndPkce,
  resolveGoogleRedirectUri,
  safeCompareStrings,
  verifyOAuthStateCookieValue,
} from "@/lib/google-oauth";

describe("google-oauth helpers", () => {
  it("generates matching PKCE S256 challenge and verifier", () => {
    const { state, codeVerifier, codeChallenge } = generateOAuthStateAndPkce();
    expect(state.length).toBeGreaterThanOrEqual(24);
    expect(codeVerifier.length).toBeGreaterThanOrEqual(48);
    const expected = createHash("sha256").update(codeVerifier).digest("base64url");
    expect(codeChallenge).toBe(expected);
  });

  it("signs, verifies, and rejects tampered OAuth state cookies", () => {
    const payload = {
      state: "abcdefghijklmnop123456",
      codeVerifier: "v".repeat(48),
      redirectUri: "http://localhost:3000/api/v1/auth/google/callback",
    };

    const cookie = createOAuthStateCookieValue(payload);
    const verified = verifyOAuthStateCookieValue(cookie);
    expect(verified).not.toBeNull();
    expect(verified?.state).toBe(payload.state);
    expect(verified?.codeVerifier).toBe(payload.codeVerifier);
    expect(verified?.redirectUri).toBe(payload.redirectUri);

    const [encoded, sig] = cookie.split(".");
    expect(verifyOAuthStateCookieValue(`${encoded}x.${sig}`)).toBeNull();
    expect(verifyOAuthStateCookieValue(`${encoded}.${sig}x`)).toBeNull();
    expect(verifyOAuthStateCookieValue("bad")).toBeNull();
    expect(verifyOAuthStateCookieValue(undefined)).toBeNull();
  });

  it("compares strings safely for equality and length mismatch", () => {
    expect(safeCompareStrings("abc123", "abc123")).toBe(true);
    expect(safeCompareStrings("abc123", "abc124")).toBe(false);
    expect(safeCompareStrings("abc", "abcd")).toBe(false);
  });

  it("builds a valid Google OAuth authorization URL with PKCE", () => {
    const url = new URL(
      buildGoogleAuthUrl({
        clientId: "test-client-id",
        redirectUri: "http://localhost:3000/api/v1/auth/google/callback",
        state: "test-state-123456",
        codeChallenge: "test-challenge",
      }),
    );

    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.pathname).toBe("/o/oauth2/v2/auth");
    expect(url.searchParams.get("client_id")).toBe("test-client-id");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("prompt")).toBe("select_account");
  });

  it("resolves redirect URI from explicit env, APP_BASE_URL, or request URL", () => {
    const prevRedirect = process.env.GOOGLE_REDIRECT_URI;
    const prevBase = process.env.APP_BASE_URL;
    try {
      process.env.GOOGLE_REDIRECT_URI = "https://example.com/custom/callback";
      expect(resolveGoogleRedirectUri("http://localhost:3000/api/v1/auth/google")).toBe(
        "https://example.com/custom/callback",
      );

      delete process.env.GOOGLE_REDIRECT_URI;
      process.env.APP_BASE_URL = "https://app.example.com/subpath";
      expect(resolveGoogleRedirectUri("http://localhost:3000/api/v1/auth/google")).toBe(
        "https://app.example.com/api/v1/auth/google/callback",
      );

      delete process.env.APP_BASE_URL;
      expect(resolveGoogleRedirectUri("http://localhost:3000/api/v1/auth/google")).toBe(
        "http://localhost:3000/api/v1/auth/google/callback",
      );
    } finally {
      if (prevRedirect === undefined) delete process.env.GOOGLE_REDIRECT_URI;
      else process.env.GOOGLE_REDIRECT_URI = prevRedirect;
      if (prevBase === undefined) delete process.env.APP_BASE_URL;
      else process.env.APP_BASE_URL = prevBase;
    }
  });
});
