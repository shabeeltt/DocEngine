"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import { validatePassword } from "../utils/validation";
import { createClient } from "../utils/supabase/client";

function UpdatePasswordContent() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [sessionChecking, setSessionChecking] = useState(true);
  const [hasValidSession, setHasValidSession] = useState(false);

  // verify that user has an active authenticated session from the recovery link
  useEffect(() => {
    const checkSession = async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        setHasValidSession(!!user);
      } catch {
        setHasValidSession(false);
      } finally {
        setSessionChecking(false);
      }
    };
    checkSession();
  }, []);

  const [touched, setTouched] = useState<{ password?: boolean; confirmPassword?: boolean }>({});
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});

  const handleBlur = (field: "password" | "confirmPassword") => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    if (field === "password") {
      setErrors((prev) => ({ ...prev, password: validatePassword(password) || undefined }));
    }
    if (field === "confirmPassword") {
      setErrors((prev) => ({
        ...prev,
        confirmPassword:
          confirmPassword !== password ? "Passwords do not match." : undefined,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setTouched({ password: true, confirmPassword: true });

    const passwordErr = validatePassword(password);
    const confirmErr = confirmPassword !== password ? "Passwords do not match." : undefined;

    if (passwordErr || confirmErr) {
      setErrors({
        password: passwordErr || undefined,
        confirmPassword: confirmErr,
      });
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) {
        setMessage(error.message);
        setLoading(false);
        return;
      }

      setSuccess(true);
      setLoading(false);
      setTimeout(() => {
        router.push("/console");
      }, 2000);
    } catch (err: any) {
      setMessage(err.message || "An unexpected error occurred while updating password.");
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
            <h1 className="text-xl font-bold tracking-tight text-primary">Set new password</h1>
            <p className="text-xs text-muted mt-1 leading-normal">
              Enter your new account password below to complete recovery.
            </p>
          </div>

          {message && (
            <div className="mb-4 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-500 font-medium">
              {message}
            </div>
          )}

          {sessionChecking ? (
            <div className="py-8 text-center text-xs text-muted">
              Verifying recovery link...
            </div>
          ) : !hasValidSession ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg border border-theme bg-surface-subtle text-xs text-muted leading-relaxed">
                Invalid or expired recovery link. For your security, password resets can only be performed by clicking the link sent to your registered email address.
              </div>
              <Link
                href="/forgot-password"
                className="block text-center w-full h-10 leading-10 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                Request New Reset Link
              </Link>
            </div>
          ) : success ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg border border-theme bg-surface-subtle text-xs text-muted leading-relaxed">
                Password successfully updated. Redirecting to your console...
              </div>
              <Link
                href="/console"
                className="block text-center w-full h-10 leading-10 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer"
              >
                Go to Console
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* new password field */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    className="block text-xs font-semibold text-primary"
                    htmlFor="password"
                  >
                    New password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-[11px] text-muted hover:text-primary transition-colors cursor-pointer"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (touched.password) {
                      setErrors((prev) => ({
                        ...prev,
                        password: validatePassword(e.target.value) || undefined,
                      }));
                    }
                  }}
                  onBlur={() => handleBlur("password")}
                  placeholder="Minimum 8 characters"
                  className={`w-full h-10 px-3 text-xs bg-surface border rounded-lg text-primary placeholder:text-muted focus:outline-none transition-colors ${
                    touched.password && errors.password
                      ? "border-red-500 focus:border-red-500"
                      : "border-theme focus:border-terracotta"
                  }`}
                />
                {touched.password && errors.password && (
                  <p className="text-[11px] text-red-500 mt-1 leading-normal font-medium">
                    {errors.password}
                  </p>
                )}
              </div>

              {/* confirm password field */}
              <div>
                <label
                  className="block text-xs font-semibold text-primary mb-1.5"
                  htmlFor="confirmPassword"
                >
                  Confirm new password
                </label>
                <input
                  id="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (touched.confirmPassword) {
                      setErrors((prev) => ({
                        ...prev,
                        confirmPassword:
                          e.target.value !== password ? "Passwords do not match." : undefined,
                      }));
                    }
                  }}
                  onBlur={() => handleBlur("confirmPassword")}
                  placeholder="Re-enter your new password"
                  className={`w-full h-10 px-3 text-xs bg-surface border rounded-lg text-primary placeholder:text-muted focus:outline-none transition-colors ${
                    touched.confirmPassword && errors.confirmPassword
                      ? "border-red-500 focus:border-red-500"
                      : "border-theme focus:border-terracotta"
                  }`}
                />
                {touched.confirmPassword && errors.confirmPassword && (
                  <p className="text-[11px] text-red-500 mt-1 leading-normal font-medium">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50 mt-1 shadow-sm"
              >
                {loading ? "Updating password..." : "Update password"}
              </button>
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

// wrapped in suspense for next.js app router client navigation
export default function UpdatePasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page" />}>
      <UpdatePasswordContent />
    </Suspense>
  );
}
