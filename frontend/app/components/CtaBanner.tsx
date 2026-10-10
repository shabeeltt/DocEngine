import Link from "next/link";

// modern call to action banner component with rounded-lg buttons
export default function CtaBanner() {
  return (
    <section className="w-full px-6 lg:px-12 py-16 bg-cta-banner border-b border-theme text-white">
      <div className="w-full flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white">
            Ready to design your first template?
          </h2>
          <p className="mt-2 text-sm text-white/80 max-w-lg leading-relaxed">
            Create custom templates visually, populate them via Excel upload, or generate PDFs on-demand with our REST API.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/signup"
            className="px-6 py-3 bg-terracotta text-white text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity shadow-sm"
          >
            Start Free Today
          </Link>
          <Link
            href="/docs"
            className="px-6 py-3 border border-white/30 bg-white/10 text-white text-xs font-medium rounded-lg hover:bg-white/20 transition-colors"
          >
            Read Documentation
          </Link>
        </div>
      </div>
    </section>
  );
}
