"use client";

import { Flame, Lock, Mail } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { SectionMessage } from "@/components/ui/section-message";
import { TextField } from "@/components/ui/text-field";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_not_configured: "Google sign-in is not configured on this server.",
  google_cancelled: "Google sign-in was cancelled.",
  google_invalid_callback: "Invalid Google sign-in callback. Please try again.",
  google_state_mismatch: "Google sign-in session expired or could not be verified. Please try again.",
  google_email_unverified: "Your Google account email is not verified.",
  google_account_not_found:
    "No AMC Tracker account exists for that Google email. Ask an administrator to add your account first.",
  google_account_disabled: "This account is disabled. Please contact your administrator.",
  google_oauth_failed: "Google sign-in failed. Please try again or use your email and password.",
};

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const oauthErrorCode = searchParams.get("error");
  const displayError = error ?? (oauthErrorCode ? OAUTH_ERROR_MESSAGES[oauthErrorCode] ?? "Sign in failed." : null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const body = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setError(body.error?.message ?? "Sign in failed. Please check your credentials.");
        setLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Unable to reach server. Please verify the application and database are running.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-svh w-full flex flex-col items-center justify-center bg-ds-surface-sunken p-ds-space-200">
      <div className="w-full max-w-[400px] rounded-ds-border-radius-300 bg-ds-surface border border-ds-border p-ds-space-400 shadow-[var(--token--ds-shadow-overlay)]">
        <div className="flex flex-col items-center text-center mb-ds-space-300">
          <div className="h-11 w-11 rounded-ds-border-radius-200 bg-ds-background-danger-bold text-ds-text-inverse flex items-center justify-center mb-ds-space-150">
            <Flame className="h-6 w-6" />
          </div>
          <h1 className="text-ds-font-heading-medium text-ds-text">AMC Tracker</h1>
          <p className="mt-ds-space-050 text-[13px] text-ds-text-subtle">
            Multi-workspace maintenance &amp; compliance platform
          </p>
        </div>

        {displayError && (
          <SectionMessage appearance="error" className="mb-ds-space-200">
            {displayError}
          </SectionMessage>
        )}

        <form onSubmit={handleSubmit} className="space-y-ds-space-200">
          <TextField
            label="Email address"
            name="email"
            type="email"
            placeholder="name@company.com"
            autoComplete="email"
            isRequired
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            elemBeforeInput={<Mail className="h-4 w-4" />}
            testId="login-email"
          />
          <TextField
            label="Password"
            name="password"
            type="password"
            placeholder="Enter your password"
            autoComplete="current-password"
            isRequired
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            elemBeforeInput={<Lock className="h-4 w-4" />}
            testId="login-password"
          />
          <Button
            type="submit"
            appearance="primary"
            shouldFitContainer
            isLoading={loading}
            testId="login-submit"
          >
            Sign in
          </Button>
        </form>

        <div className="my-ds-space-200 flex items-center gap-ds-space-150">
          <div className="h-px flex-1 bg-ds-border" />
          <span className="text-[11px] font-medium uppercase tracking-wide text-ds-text-subtlest">
            or
          </span>
          <div className="h-px flex-1 bg-ds-border" />
        </div>

        <a
          href="/api/v1/auth/google"
          data-testid="login-google"
          className="inline-flex w-full h-9 items-center justify-center gap-ds-space-100 rounded-ds-border-radius-100 border border-ds-border bg-ds-surface px-ds-space-150 text-[14px] font-medium text-ds-text transition-colors hover:bg-ds-surface-hovered focus:outline-none focus:ring-2 focus:ring-ds-border-focused"
        >
          <GoogleIcon />
          Continue with Google
        </a>

        <p className="mt-ds-space-300 text-center text-[12px] text-ds-text-subtlest">
          Individual accounts only. No shared logins permitted.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
