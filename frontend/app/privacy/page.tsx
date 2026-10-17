import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

// privacy policy page detailing transient document processing and storage
export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-page flex flex-col justify-between">
      <Navbar />

      {/* main content */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-6 py-12 space-y-10">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary">
            Privacy Policy
          </h1>
          <p className="text-xs text-muted mt-2">
            Last updated: October 10, 2026
          </p>
        </div>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-primary">1. Overview</h2>
          <p className="text-xs md:text-sm text-muted leading-relaxed">
            DocEngine is designed with data minimization as a core principle. Our service is built to convert variable inputs and templates into rendered PDFs without hoarding your business records or selling personal information.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-primary">2. Data Handling &amp; Processing</h2>
          <div className="p-4 rounded-xl border border-theme bg-surface space-y-2 text-xs md:text-sm text-muted leading-relaxed">
            <p>
              <strong className="text-primary font-semibold">Spreadsheet Batch Uploads:</strong> When you upload an Excel (.xlsx) or CSV file for batch generation, the file is processed strictly in-memory or in ephemeral storage during the active generation job. Once the output archive is created and delivered, temporary batch files are discarded.
            </p>
            <p>
              <strong className="text-primary font-semibold">API Generation Payloads:</strong> JSON variable payloads sent via the REST API endpoint are evaluated transiently to render the requested PDF. We do not store raw payload records in analytics databases.
            </p>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-primary">3. Authentication &amp; Account Storage</h2>
          <p className="text-xs md:text-sm text-muted leading-relaxed">
            Account credentials, session tokens, and template schema designs are managed securely via Supabase. We only store the account details necessary to authenticate your access and retain your saved visual templates and API keys.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-primary">4. Security Practices</h2>
          <p className="text-xs md:text-sm text-muted leading-relaxed">
            All API communications and dashboard sessions are encrypted over TLS/HTTPS. Rendering workers operate in isolated sandbox environments with sandboxed browser contexts.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-primary">5. Contact</h2>
          <p className="text-xs md:text-sm text-muted leading-relaxed">
            If you have questions regarding data privacy or wish to request complete deletion of your account and saved templates, please reach out directly via your dashboard settings or support channels.
          </p>
        </section>
      </main>

      <Footer />
    </div>
  );
}
