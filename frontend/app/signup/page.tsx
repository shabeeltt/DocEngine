"use client";

import { useState } from "react";
import Link from "next/link";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import { validateName, validateEmail, validatePassword } from "../utils/validation";

// sign up page supporting account registration with credentials and oauth
export default function SignUpPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});
  const [touched, setTouched] = useState<{
    name?: boolean;
    email?: boolean;
    password?: boolean;
  }>({});

  const handleBlur = (field: "name" | "email" | "password") => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    validateField(field);
  };

  const validateField = (field: "name" | "email" | "password") => {
    let err: string | null = null;
    if (field === "name") err = validateName(name);
    if (field === "email") err = validateEmail(email);
    if (field === "password") err = validatePassword(password);

    setErrors((prev) => ({
      ...prev,
      [field]: err || undefined,
    }));
    return err;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    // mark all as touched and validate
    setTouched({ name: true, email: true, password: true });
    const nameErr = validateName(name);
    const emailErr = validateEmail(email);
    const passwordErr = validatePassword(password);

    if (nameErr || emailErr || passwordErr) {
      setErrors({
        name: nameErr || undefined,
        email: emailErr || undefined,
        password: passwordErr || undefined,
      });
      return;
    }

    setLoading(true);

    // placeholder supabase registration trigger
    setTimeout(() => {
      setLoading(false);
      setMessage("Registration validated successfully. Ready for Supabase environment keys.");
    }, 600);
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
            <h1 className="text-xl font-bold tracking-tight text-primary">Create your account</h1>
            <p className="text-xs text-muted mt-1 leading-normal">
              Build templates visually and automate PDF delivery.
            </p>
          </div>

          {/* oauth provider buttons */}
          <div className="space-y-2.5">
            <button
              type="button"
              className="w-full h-10 px-4 border border-theme bg-surface-subtle hover:border-terracotta transition-colors rounded-lg flex items-center justify-center gap-3 text-xs font-medium text-primary cursor-pointer"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
              </svg>
              Continue with GitHub
            </button>
            <button
              type="button"
              className="w-full h-10 px-4 border border-theme bg-surface-subtle hover:border-terracotta transition-colors rounded-lg flex items-center justify-center gap-3 text-xs font-medium text-primary cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              Continue with Google
            </button>
          </div>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-theme" />
            </div>
            <div className="relative flex justify-center text-[10px] uppercase tracking-wider font-semibold">
              <span className="bg-surface px-2 text-muted">or register with email</span>
            </div>
          </div>

          {/* registration form */}
          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-primary mb-1.5" htmlFor="name">
                Full name
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (touched.name) {
                    setErrors((prev) => ({ ...prev, name: validateName(e.target.value) || undefined }));
                  }
                }}
                onBlur={() => handleBlur("name")}
                placeholder="Jane Doe"
                className={`w-full h-10 px-3 text-xs bg-surface border rounded-lg text-primary placeholder:text-muted focus:outline-none transition-colors ${
                  touched.name && errors.name
                    ? "border-red-500 focus:border-red-500"
                    : "border-theme focus:border-terracotta"
                }`}
              />
              {touched.name && errors.name && (
                <p className="text-[11px] text-red-500 mt-1 leading-normal font-medium">
                  {errors.name}
                </p>
              )}
            </div>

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
                  if (touched.email) {
                    setErrors((prev) => ({ ...prev, email: validateEmail(e.target.value) || undefined }));
                  }
                }}
                onBlur={() => handleBlur("email")}
                placeholder="jane@company.com"
                className={`w-full h-10 px-3 text-xs bg-surface border rounded-lg text-primary placeholder:text-muted focus:outline-none transition-colors ${
                  touched.email && errors.email
                    ? "border-red-500 focus:border-red-500"
                    : "border-theme focus:border-terracotta"
                }`}
              />
              {touched.email && errors.email && (
                <p className="text-[11px] text-red-500 mt-1 leading-normal font-medium">
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-primary mb-1.5" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (touched.password) {
                    setErrors((prev) => ({ ...prev, password: validatePassword(e.target.value) || undefined }));
                  }
                }}
                onBlur={() => handleBlur("password")}
                placeholder="At least 8 characters"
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

            {message && (
              <div className="p-2.5 rounded-lg border border-theme bg-surface-subtle text-[11px] text-muted leading-relaxed">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 bg-terracotta hover:opacity-90 text-white font-semibold text-xs rounded-lg transition-opacity cursor-pointer disabled:opacity-50 mt-1 shadow-sm"
            >
              {loading ? "Creating account..." : "Create DocEngine account"}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-muted">
            Already have an account?{" "}
            <Link href="/signin" className="text-terracotta font-semibold hover:underline">
              Sign in
            </Link>
          </p>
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
