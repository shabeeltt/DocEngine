// the three parts of the product, described as they work today
const FEATURES = [
  {
    title: "Template editor",
    text: "Build a document from sections: header with logo, info grid, item table, QR code or barcode, notes and footer. Reorder by dragging and see a live preview with your test data.",
    note: "sections, live preview",
  },
  {
    title: "Spreadsheet batch",
    text: "Upload Excel or CSV. Columns are matched to your variables, each row becomes a PDF, and you download them all as one zip.",
    note: "xlsx, csv, json",
  },
  {
    title: "REST API",
    text: "Create an API key in the console, then send the template id and your data as JSON. The response is the PDF file.",
    note: "POST /api/generate-pdf",
  },
];

export default function Features() {
  return (
    <section id="features" className="w-full px-6 lg:px-12 py-20 border-b border-theme bg-page scroll-mt-20">
      <div className="max-w-2xl mb-10">
        <h2 className="text-3xl font-bold tracking-tight text-primary">
          One template, two ways to fill it
        </h2>
        <p className="mt-3 text-sm text-muted leading-relaxed">
          Design once in the editor. Fill it from a spreadsheet when you work by hand, or from your code when it runs on its own.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {FEATURES.map((f) => (
          <div
            key={f.title}
            className="border border-theme bg-surface p-6 rounded-2xl flex flex-col justify-between hover:border-terracotta/50 transition-colors"
          >
            <div>
              <h3 className="text-base font-bold text-primary">{f.title}</h3>
              <p className="mt-2 text-xs md:text-sm text-muted leading-relaxed">{f.text}</p>
            </div>
            <div className="mt-6 pt-3 border-t border-subtle text-xs font-mono text-muted">{f.note}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
