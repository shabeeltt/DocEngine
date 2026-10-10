import Logo from "./Logo";

// footer component
export default function Footer() {
  return (
    <footer className="h-16 border-t border-theme bg-surface px-6 lg:px-12 flex items-center justify-between text-xs text-muted">
      <div className="flex items-center gap-2.5 text-primary">
        <Logo size={20} />
        <span className="font-semibold">DocEngine</span>
        <span className="text-muted ml-2 hidden sm:inline">Visual Document &amp; PDF Generation</span>
      </div>

      <div className="flex items-center gap-6 text-xs text-muted">
        <a href="#privacy" className="hover:text-primary transition-colors">
          Privacy
        </a>
        <a href="#terms" className="hover:text-primary transition-colors">
          Terms
        </a>
        <a href="#docs" className="hover:text-primary transition-colors">
          Documentation
        </a>
      </div>
    </footer>
  );
}
