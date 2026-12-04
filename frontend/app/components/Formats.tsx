// examples of documents the current sections can produce
const EXAMPLES = [
  {
    group: "Finance",
    title: "Invoices and receipts",
    text: "Customer details, line items from your data and a total line. QR code linking to an online copy.",
    note: "A4 or Letter",
  },
  {
    group: "Education",
    title: "Certificates",
    text: "One certificate per row of a student or staff list exported from Excel.",
    note: "Portrait or landscape",
  },
  {
    group: "Logistics",
    title: "Packing slips",
    text: "Addresses, package contents and a Code 128 barcode for the order or tracking number.",
    note: "QR and barcode",
  },
  {
    group: "Operations",
    title: "Statements",
    text: "Longer tables flow onto extra pages, with page numbers from the footer section.",
    note: "Multi-page",
  },
];

export default function Formats() {
  return (
    <section id="templates" className="w-full px-6 lg:px-12 py-20 border-b border-theme bg-surface scroll-mt-20">
      <div className="max-w-2xl mb-10">
        <h2 className="text-3xl font-bold tracking-tight text-primary">
          Made for everyday business documents
        </h2>
        <p className="mt-3 text-sm text-muted leading-relaxed">
          A few things people build with it. Each one is a single template filled with different data.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {EXAMPLES.map((e) => (
          <div
            key={e.title}
            className="border border-theme bg-surface-subtle p-5 rounded-2xl flex flex-col justify-between hover:border-terracotta/50 transition-colors"
          >
            <div>
              <span className="text-[11px] font-mono text-terracotta font-semibold uppercase">{e.group}</span>
              <h4 className="text-base font-bold text-primary mt-2">{e.title}</h4>
              <p className="text-xs text-muted mt-2 leading-relaxed">{e.text}</p>
            </div>
            <div className="mt-5 pt-3 border-t border-subtle text-xs text-muted font-medium">{e.note}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
