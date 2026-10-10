// modern document templates showcase with rounded-2xl cards
export default function Formats() {
  return (
    <section id="templates" className="w-full px-6 lg:px-12 py-20 border-b border-theme bg-surface scroll-mt-20">
      <div className="w-full">
        <div className="max-w-2xl mb-12">
          <h2 className="text-3xl font-bold tracking-tight text-primary">
            Built for every document your business sends
          </h2>
          <p className="mt-3 text-sm text-muted leading-relaxed">
            Create standard templates once, then populate them across thousands of records via spreadsheet upload or backend API calls.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="border border-theme bg-surface-subtle p-6 rounded-2xl shadow-sm flex flex-col justify-between hover:border-terracotta/50 transition-colors">
            <div>
              <span className="text-[11px] font-mono text-terracotta font-semibold uppercase">Finance</span>
              <h4 className="text-base font-bold text-primary mt-2">Invoices &amp; Receipts</h4>
              <p className="text-xs text-muted mt-2 leading-relaxed">
                Billing statements with auto-calculated line items, tax summaries, and customer payment vouchers.
              </p>
            </div>
            <div className="mt-6 pt-3 border-t border-subtle text-xs text-muted font-medium">
              A4 &amp; Letter print ready
            </div>
          </div>

          <div className="border border-theme bg-surface-subtle p-6 rounded-2xl shadow-sm flex flex-col justify-between hover:border-terracotta/50 transition-colors">
            <div>
              <span className="text-[11px] font-mono text-terracotta font-semibold uppercase">Education</span>
              <h4 className="text-base font-bold text-primary mt-2">Completion Certificates</h4>
              <p className="text-xs text-muted mt-2 leading-relaxed">
                Diplomas and certificates generated from student or employee rosters in Excel.
              </p>
            </div>
            <div className="mt-6 pt-3 border-t border-subtle text-xs text-muted font-medium">
              High-DPI landscape vectors
            </div>
          </div>

          <div className="border border-theme bg-surface-subtle p-6 rounded-2xl shadow-sm flex flex-col justify-between hover:border-terracotta/50 transition-colors">
            <div>
              <span className="text-[11px] font-mono text-terracotta font-semibold uppercase">Logistics</span>
              <h4 className="text-base font-bold text-primary mt-2">Shipping &amp; Packing Slips</h4>
              <p className="text-xs text-muted mt-2 leading-relaxed">
                Warehouse manifests and package labels containing customer addresses and tracking tags.
              </p>
            </div>
            <div className="mt-6 pt-3 border-t border-subtle text-xs text-muted font-medium">
              Barcode &amp; QR label formats
            </div>
          </div>

          <div className="border border-theme bg-surface-subtle p-6 rounded-2xl shadow-sm flex flex-col justify-between hover:border-terracotta/50 transition-colors">
            <div>
              <span className="text-[11px] font-mono text-terracotta font-semibold uppercase">Operations</span>
              <h4 className="text-base font-bold text-primary mt-2">Account Reports</h4>
              <p className="text-xs text-muted mt-2 leading-relaxed">
                Multi-page financial statements, tax letters, and quarterly audit overviews.
              </p>
            </div>
            <div className="mt-6 pt-3 border-t border-subtle text-xs text-muted font-medium">
              Multi-page paged media
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
