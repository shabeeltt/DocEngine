import Link from "next/link";
import Logo from "./Logo";

// modern hero section with punchy dual-line heading and sleek curved studio card
export default function Hero() {
  return (
    <section className="w-full border-b border-theme bg-surface px-6 lg:px-12 py-16 lg:py-24">
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
        {/* left column: punchy headline and high-level proposition */}
        <div className="lg:col-span-6 flex flex-col items-start">
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-primary leading-[1.1]">
            <span>Design in minutes.</span>
            <br />
            <span className="text-terracotta">Generate at scale.</span>
          </h1>

          <p className="mt-5 text-sm md:text-base text-muted leading-relaxed max-w-xl">
            Create dynamic document templates visually. Batch generate personalized PDFs by uploading spreadsheets, or automate delivery directly via REST API.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/signup"
              className="px-5 py-2.5 bg-terracotta text-white text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity shadow-sm"
            >
              Start Building Free
            </Link>
            <a
              href="#features"
              className="px-5 py-2.5 border border-theme bg-surface-subtle text-primary text-xs font-medium rounded-lg hover:border-terracotta transition-colors"
            >
              How It Works
            </a>
          </div>

          {/* quick highlights */}
          <div className="mt-12 pt-6 border-t border-subtle w-full grid grid-cols-2 gap-4 text-left">
            <div className="p-4 border border-theme bg-surface-subtle rounded-xl">
              <div className="text-xs font-bold text-primary">Spreadsheet Batching</div>
              <p className="text-[11px] text-muted mt-1 leading-normal">
                Upload Excel or CSV to instantly generate hundreds of customized documents.
              </p>
            </div>
            <div className="p-4 border border-theme bg-surface-subtle rounded-xl">
              <div className="text-xs font-bold text-primary">Developer REST API</div>
              <p className="text-[11px] text-muted mt-1 leading-normal">
                Trigger programmatic PDF generation with JSON variables from any application.
              </p>
            </div>
          </div>
        </div>

        {/* right column: sleek visual studio canvas */}
        <div className="lg:col-span-6 w-full">
          <div className="border border-theme bg-page p-4 lg:p-6 rounded-2xl shadow-sm">
            {/* document preview container */}
            <div className="border border-theme bg-surface rounded-xl shadow-sm overflow-hidden text-xs">
              {/* editor top bar */}
              <div className="h-11 px-5 border-b border-subtle bg-surface-subtle flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Logo size={18} className="text-primary" />
                  <span className="font-semibold text-primary text-xs">Template Studio</span>
                </div>
                <span className="text-[11px] font-mono text-terracotta font-medium px-2 py-0.5 rounded-md bg-surface border border-theme">
                  Invoice &amp; Billing
                </span>
              </div>

              {/* template document canvas */}
              <div className="p-6 space-y-5">
                <div className="flex justify-between items-start border-b border-subtle pb-4">
                  <div>
                    <div className="font-bold text-sm text-primary">Northwind Financial</div>
                    <div className="text-[11px] text-muted">Statement of Accounts</div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-muted font-mono block">DOCUMENT ID</span>
                    <span className="font-mono text-[11px] px-2 py-0.5 bg-surface-subtle border border-theme text-terracotta rounded-md font-medium">
                      INV-2026-084
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-[11px] border-b border-subtle pb-4">
                  <div>
                    <div className="text-[10px] text-muted uppercase tracking-wider font-mono">Billed to</div>
                    <div className="font-semibold text-primary mt-1">Acme Global Technologies</div>
                    <div className="text-muted">742 Evergreen Terrace</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-muted uppercase tracking-wider font-mono">Date</div>
                    <div className="font-semibold text-primary mt-1">October 10, 2026</div>
                    <div className="text-muted">Format: A4 Print Ready</div>
                  </div>
                </div>

                {/* line items */}
                <div className="space-y-2 text-[11px] border-b border-subtle pb-4">
                  <div className="flex justify-between text-muted">
                    <span>Advisory &amp; Platform Retainer</span>
                    <span className="font-mono text-primary font-medium">$450.00</span>
                  </div>
                  <div className="flex justify-between text-muted">
                    <span>Automated Document Processing</span>
                    <span className="font-mono text-primary font-medium">$120.00</span>
                  </div>
                </div>

                {/* delivery showcase with rounded modern action tiles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3.5 border border-theme bg-surface-subtle rounded-xl text-[11px]">
                    <div className="font-semibold text-primary">No-Code Batch Export</div>
                    <div className="text-[10px] text-muted mt-0.5">
                      Spreadsheet mapped to 42 records
                    </div>
                    <button
                      type="button"
                      disabled
                      className="mt-3 w-full py-1.5 text-[11px] font-medium bg-terracotta text-white rounded-lg text-center"
                    >
                      Download 42 PDFs
                    </button>
                  </div>

                  <div className="p-3.5 border border-theme bg-surface-subtle rounded-xl text-[11px]">
                    <div className="font-semibold text-primary">Developer REST API</div>
                    <div className="text-[10px] text-muted mt-0.5">
                      Endpoint: /api/v1/generate
                    </div>
                    <div className="mt-3 font-mono text-[10px] text-muted bg-surface p-2 border border-subtle rounded-lg truncate">
                      {`POST /templates/invoice/pdf`}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
