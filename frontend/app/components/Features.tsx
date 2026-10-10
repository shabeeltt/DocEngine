// modern feature cards section with sleek rounded-2xl curves and clean functional icons
export default function Features() {
  return (
    <section id="features" className="w-full px-6 lg:px-12 py-20 border-b border-theme bg-page scroll-mt-20">
      <div className="w-full">
        <div className="max-w-2xl mb-12">
          <h2 className="text-3xl font-bold tracking-tight text-primary">
            Everything you need to automate documents
          </h2>
          <p className="mt-3 text-sm text-muted leading-relaxed">
            One unified platform that empowers operations teams with spreadsheets and gives developers full API automation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* card 1: visual template studio */}
          <div className="border border-theme bg-surface p-7 rounded-2xl shadow-sm flex flex-col justify-between hover:border-terracotta/50 transition-colors">
            <div>
              <div className="w-10 h-10 rounded-xl bg-surface-subtle border border-theme flex items-center justify-center text-primary mb-5">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect width="18" height="18" x="3" y="3" rx="2" />
                  <path d="M3 9h18" />
                  <path d="M9 21V9" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-primary">Visual Template Studio</h3>
              <p className="mt-3 text-xs md:text-sm text-muted leading-relaxed">
                Design custom documents with flexible text, dynamic tables, headers, and brand logos. Position elements freely without writing fragile layout code.
              </p>
            </div>
            <div className="mt-8 pt-4 border-t border-subtle text-xs font-mono text-muted">
              drag-and-drop layouts
            </div>
          </div>

          {/* card 2: spreadsheet batching */}
          <div className="border border-theme bg-surface p-7 rounded-2xl shadow-sm flex flex-col justify-between hover:border-terracotta/50 transition-colors">
            <div>
              <div className="w-10 h-10 rounded-xl bg-surface-subtle border border-theme flex items-center justify-center text-primary mb-5">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="8" y1="13" x2="16" y2="13" />
                  <line x1="8" y1="17" x2="16" y2="17" />
                  <polyline points="10 9 9 9 8 9" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-primary">Spreadsheet Batching</h3>
              <p className="mt-3 text-xs md:text-sm text-muted leading-relaxed">
                Upload Excel (.xlsx) or CSV files directly. Columns auto-map to your template variables, rendering hundreds of customized, publication-ready PDFs in seconds.
              </p>
            </div>
            <div className="mt-8 pt-4 border-t border-subtle text-xs font-mono text-muted">
              excel &amp; csv upload
            </div>
          </div>

          {/* card 3: developer rest api */}
          <div className="border border-theme bg-surface p-7 rounded-2xl shadow-sm flex flex-col justify-between hover:border-terracotta/50 transition-colors">
            <div>
              <div className="w-10 h-10 rounded-xl bg-surface-subtle border border-theme flex items-center justify-center text-primary mb-5">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="16 18 22 12 16 6" />
                  <polyline points="8 6 2 12 8 18" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-primary">Developer REST API</h3>
              <p className="mt-3 text-xs md:text-sm text-muted leading-relaxed">
                Trigger programmatic PDF generation with a single HTTP request. Send dynamic JSON variables from your server, webhook, or automation pipeline.
              </p>
            </div>
            <div className="mt-8 pt-4 border-t border-subtle text-xs font-mono text-muted">
              rest endpoints &amp; webhooks
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
