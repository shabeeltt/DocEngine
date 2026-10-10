import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";

// top navigation bar component
export default function Navbar() {
  return (
    <header className="h-16 border-b border-theme bg-surface px-6 lg:px-12 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-8">
        <a href="/" className="flex items-center gap-2.5 text-primary">
          <Logo size={28} />
          <span className="font-bold text-base tracking-tight">DocEngine</span>
        </a>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-muted">
          <a href="#features" className="hover:text-primary transition-colors">
            Features
          </a>
          <a href="#templates" className="hover:text-primary transition-colors">
            Templates
          </a>
          <a href="#docs" className="hover:text-primary transition-colors">
            Documentation
          </a>
        </nav>
      </div>

      <div className="flex items-center gap-3 text-xs font-medium">
        <ThemeToggle />
        <a
          href="#signin"
          className="text-muted hover:text-primary transition-colors px-3 py-1.5"
        >
          Sign in
        </a>
        <a
          href="#signup"
          className="px-4 py-2 bg-nav-btn font-semibold rounded-lg transition-colors shadow-sm"
        >
          Sign up
        </a>
      </div>
    </header>
  );
}
