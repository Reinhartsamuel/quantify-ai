"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { AuthShell } from "@/components/auth-shell";
import { api, isApiError } from "@/lib/api";

interface ResetPasswordPageProps {
  params: Promise<{ token: string }>;
}

export default function ResetPasswordPage({ params }: ResetPasswordPageProps) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);
  const [tokenValid, setTokenValid] = useState(true);

  useEffect(() => {
    params.then((p) => {
      const t = p?.token;
      if (!t) {
        setTokenValid(false);
        setError("Invalid reset link.");
      } else {
        setToken(t);
      }
    });
  }, [params]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 10) {
      setError("Password must be at least 10 characters.");
      return;
    }
    setPending(true);
    try {
      await api.resetPassword({ token, password });
      setSuccess(true);
    } catch (cause) {
      setError(isApiError(cause) ? cause.message : "Could not reset password. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (!tokenValid) {
    return (
      <AuthShell
        title="Invalid reset link"
        subtitle="This password reset link is invalid or has expired."
        footer={
          <>
            <Link href="/forgot-password" className="table-link">
              Request a new reset link
            </Link>
          </>
        }
      >
        <div className="notice notice-error" role="alert">
          This reset link is invalid or has expired. Please request a new one.
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={success ? "Password reset" : "Set new password"}
      subtitle={success
        ? "Your password has been updated. You can now sign in with your new password."
        : "Enter your new password below. It must be at least 10 characters."}
      footer={
        success
          ? (
            <>
              <Link href="/sign-in" className="table-link">
                Sign in
              </Link>
            </>
          )
          : (
            <>
              Remember your password?{" "}
              <Link href="/sign-in" className="table-link">
                Sign in
              </Link>
            </>
          )
      }
    >
      <form onSubmit={onSubmit} className="stack-sm" noValidate>
        {success ? (
          <div className="notice notice-success" role="status">
            Your password has been reset successfully.
          </div>
        ) : (
          <>
            {error ? (
              <div className="notice notice-error" role="alert">
                {error}
              </div>
            ) : null}
            <div className="field">
              <label htmlFor="password">New password</label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={Boolean(error)}
                disabled={pending}
              />
            </div>
            <div className="field">
              <label htmlFor="confirmPassword">Confirm new password</label>
              <input
                id="confirmPassword"
                className="input"
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                aria-invalid={Boolean(error)}
                disabled={pending}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-lg" disabled={pending}>
              {pending ? "Resetting…" : "Reset password"}
            </button>
          </>
        )}
      </form>
    </AuthShell>
  );
}