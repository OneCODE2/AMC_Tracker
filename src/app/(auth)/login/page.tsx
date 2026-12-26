"use client";

import { Flame, Lock, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { SectionMessage } from "@/components/ui/section-message";
import { TextField } from "@/components/ui/text-field";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          <h1 className="text-ds-font-heading-medium text-ds-text">OCLP AMC Tracker</h1>
          <p className="mt-ds-space-050 text-[13px] text-ds-text-subtle">
            Orange City Logistic Park, Nagpur
          </p>
        </div>

        {error && (
          <SectionMessage appearance="error" className="mb-ds-space-200">
            {error}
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

        <p className="mt-ds-space-300 text-center text-[12px] text-ds-text-subtlest">
          Individual accounts only. No shared logins permitted.
        </p>
      </div>
    </div>
  );
}
