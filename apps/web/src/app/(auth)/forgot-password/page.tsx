"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { api, isApiError } from "@/lib/api";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await api.requestPasswordReset({ email });
      setSuccess(true);
    } catch (cause) {
      setError(isApiError(cause) ? cause.message : "Could not request reset. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Forgot password?"
      subtitle="Enter your email and we'll send you a link to reset your password."
      footer={
        <>
          Remember your password?{" "}
          <Link href="/sign-in" className="table-link">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="stack-sm" noValidate>
        {success ? (
          <div className="notice notice-success" role="status">
            If an account exists for that email, a reset link has been sent. Check your inbox
            (and spam folder).
          </div>
        ) : (
          <>
            {error ? (
              <div className="notice notice-error" role="alert">
                {error}
              </div>
            ) : null}
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={Boolean(error)}
                disabled={pending}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-lg" disabled={pending}>
              {pending ? "Sending…" : "Send reset link"}
            </button>
          </>
        )}
      </form>
    </AuthShell>
  );
}