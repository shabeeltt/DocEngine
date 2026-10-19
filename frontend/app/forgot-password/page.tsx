"use client";

import { useState } from "react";
import Link from "next/link";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import { validateEmail } from "../utils/validation";

import { createClient } from "../utils/supabase/client";

// forgot password reset request page
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const handleBlur = () => {
    setTouched(true);
    setError(validateEmail(email));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const redirectUrl = `${window.location.origin}/auth/callback?next=/update-password`;
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: redirectUrl,
      });

      if (resetErr) {
        setError(resetErr.message);
        setLoading(false);
        return;
      }

      setLoading(false);
      setSubmitted(true);
    } catch (err: any) {
      setError(err.message || "Failed to dispatch password recovery email.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-page flex flex-col justify-between">
      {/* top minimal bar */}
      <header className="h-16 px-6 lg:px-12 flex items-center justify-between border-b border-theme bg-surface">
        <Link href="/" className="flex items-center gap-2.5 text-primary">
          <Logo size={26} />
          <span className="font-bold text-base tracking-tight">DocEngine</span>
        </Link>
        <ThemeToggle />
      </header>

      {/* center card */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-sm border border-theme bg-surface rounded-2xl p-7 shadow-sm">
          <div className="mb-6">
            <h1 className="text-xl font-bold tracking-tight text-primary">Reset password</h1>
            <p className="text-xs text-muted mt-1 leading-normal">
              Enter the email associated with your account to receive a secure recovery link.
            </p>
          </div>

          {submitted ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg border border-theme bg-surface-subtle text-xs text-muted leading-relaxed">
                If an account exists for <span className="font-medium text-primary">{email}</span>, a password reset link has been dispatched.
              </div>
              <Link
                href="/signin"
                className="block text-center w-full h-10 leading-10 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer"
              >
                Return to Sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-primary mb-1.5" htmlFor="email">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (touched) {
                      setError(validateEmail(e.target.value));
                    }
                  }}
                  onBlur={handleBlur}
                  placeholder="name@company.com"
                  className={`w-full h-10 px-3 text-xs bg-surface border rounded-lg text-primary placeholder:text-muted focus:outline-none transition-colors ${
                    touched && error
                      ? "border-red-500 focus:border-red-500"
                      : "border-theme focus:border-terracotta"
                  }`}
                />
                {touched && error && (
                  <p className="text-[11px] text-red-500 mt-1 leading-normal font-medium">
                    {error}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50 mt-1 shadow-sm"
              >
                {loading ? "Sending link..." : "Send reset link"}
              </button>

              <div className="text-center pt-2">
                <Link
                  href="/signin"
                  className="text-xs text-muted hover:text-terracotta transition-colors font-medium"
                >
                  Back to Sign in
                </Link>
              </div>
            </form>
          )}
        </div>
      </main>

      {/* bottom minimal footer */}
      <footer className="h-14 px-6 lg:px-12 flex items-center justify-between text-xs text-muted border-t border-theme bg-surface">
        <span>DocEngine Platform</span>
        <div className="flex items-center gap-4">
          <Link href="/privacy" className="hover:text-primary transition-colors">
            Privacy
          </Link>
          <Link href="/docs" className="hover:text-primary transition-colors">
            Documentation
          </Link>
        </div>
      </footer>
    </div>
  );
}
