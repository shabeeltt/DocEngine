"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import CodeSnippetBlock from "../components/CodeSnippetBlock";
import { createClient } from "../utils/supabase/client";

// interactive documentation & developer api reference
export default function DocsPage() {
  const [activeSection, setActiveSection] = useState("overview");
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // automatically update active section on scroll
  useEffect(() => {
    const sectionIds = [
      "overview",
      "variables",
      "dynamic-codes",
      "spreadsheet-batching",
      "rest-api",
      "code-examples",
    ];

    const handleScroll = () => {
      const scrollPosition = window.scrollY + 160;

      for (let i = sectionIds.length - 1; i >= 0; i--) {
        const el = document.getElementById(sectionIds[i]);
        if (el && el.offsetTop <= scrollPosition) {
          setActiveSection(sectionIds[i]);
          break;
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const scrollTo = (id: string) => {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-page flex flex-col">
      {/* top navbar */}
      <header className="h-16 px-6 lg:px-12 flex items-center justify-between border-b border-theme bg-surface sticky top-0 z-30">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5 text-primary">
            <Logo size={28} />
            <span className="font-bold text-base tracking-tight">DocEngine</span>
          </Link>
          <div className="hidden sm:flex items-center gap-2 text-xs text-muted border-l border-theme pl-4">
            <span className="font-semibold text-primary">Documentation</span>
            <span>/</span>
            <span>API Reference</span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-medium">
          <ThemeToggle />
          {user ? (
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-muted hidden sm:inline max-w-[140px] truncate">
                {user.email}
              </span>
              <Link
                href="/console"
                className="px-4 py-2 bg-nav-btn font-semibold rounded-lg transition-colors shadow-sm"
              >
                Open Console
              </Link>
            </div>
          ) : (
            <>
              <Link
                href="/signin"
                className="text-muted hover:text-primary transition-colors px-3 py-1.5"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="px-4 py-2 bg-nav-btn font-semibold rounded-lg transition-colors shadow-sm"
              >
                Get API Key
              </Link>
            </>
          )}
        </div>
      </header>

      {/* main content grid */}
      <div className="flex-1 w-full max-w-7xl mx-auto px-6 lg:px-12 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* sticky sidebar navigation */}
        <aside className="lg:col-span-3">
          <div className="sticky top-24 space-y-6">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2.5">
                Getting Started
              </div>
              <ul className="space-y-1 text-xs">
                <li>
                  <button
                    onClick={() => scrollTo("overview")}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                      activeSection === "overview"
                        ? "bg-surface-subtle font-semibold text-primary border border-theme"
                        : "text-muted hover:text-primary"
                    }`}
                  >
                    Platform Overview
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => scrollTo("variables")}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                      activeSection === "variables"
                        ? "bg-surface-subtle font-semibold text-primary border border-theme"
                        : "text-muted hover:text-primary"
                    }`}
                  >
                    Variable Interpolation
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => scrollTo("dynamic-codes")}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                      activeSection === "dynamic-codes"
                        ? "bg-surface-subtle font-semibold text-primary border border-theme"
                        : "text-muted hover:text-primary"
                    }`}
                  >
                    QR &amp; Barcode Engine
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2.5">
                Delivery Modes
              </div>
              <ul className="space-y-1 text-xs">
                <li>
                  <button
                    onClick={() => scrollTo("spreadsheet-batching")}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                      activeSection === "spreadsheet-batching"
                        ? "bg-surface-subtle font-semibold text-primary border border-theme"
                        : "text-muted hover:text-primary"
                    }`}
                  >
                    Spreadsheet Batching
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => scrollTo("rest-api")}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                      activeSection === "rest-api"
                        ? "bg-surface-subtle font-semibold text-primary border border-theme"
                        : "text-muted hover:text-primary"
                    }`}
                  >
                    REST API Reference
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => scrollTo("code-examples")}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                      activeSection === "code-examples"
                        ? "bg-surface-subtle font-semibold text-primary border border-theme"
                        : "text-muted hover:text-primary"
                    }`}
                  >
                    Code Snippets
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </aside>

        {/* main doc body */}
        <main className="lg:col-span-9 space-y-16">
          {/* section: overview */}
          <section id="overview" className="scroll-mt-24 space-y-4">
            <h1 className="text-3xl font-bold tracking-tight text-primary">
              DocEngine Documentation
            </h1>
            <p className="text-sm text-muted leading-relaxed max-w-3xl">
              DocEngine provides a unified workflow for visual document template design and automated PDF generation. Create standard templates once with dynamic variable slots, then render documents either in bulk via spreadsheet upload or programmatically using our high-speed developer API.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
              <div className="p-5 border border-theme bg-surface rounded-xl">
                <div className="text-xs font-bold text-primary">No-Code Batch Mode</div>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">
                  Operations teams can upload standard Excel (.xlsx) or CSV files. Column headers match template variables automatically, rendering a zipped archive of publication-ready PDFs.
                </p>
              </div>
              <div className="p-5 border border-theme bg-surface rounded-xl">
                <div className="text-xs font-bold text-primary">Developer REST API</div>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">
                  Engineering teams trigger on-demand generation with a single HTTP POST request. Built on an isolated persistent Puppeteer rendering engine to prevent serverless timeouts.
                </p>
              </div>
            </div>
          </section>

          {/* section: variable interpolation */}
          <section id="variables" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-bold tracking-tight text-primary">
              Variable Interpolation
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              Templates support flexible variable placeholders. You can use explicit named keys or indexed numbers similar to messaging template standards:
            </p>

            <div className="border border-theme bg-surface rounded-xl p-5 space-y-3 font-mono text-xs">
              <div className="text-muted">// named placeholders</div>
              <div className="text-primary bg-surface-subtle p-3 rounded-lg border border-theme">
                &quot;Invoice for &#123;&#123;client_name&#125;&#125; issued on &#123;&#123;issue_date&#125;&#125; for &#123;&#123;total_amount&#125;&#125;&quot;
              </div>

              <div className="text-muted pt-2">// indexed placeholders</div>
              <div className="text-primary bg-surface-subtle p-3 rounded-lg border border-theme">
                &quot;Package &#123;&#123;1&#125;&#125; shipped to &#123;&#123;2&#125;&#125; via &#123;&#123;3&#125;&#125;&quot;
              </div>
            </div>

            <p className="text-xs text-muted leading-relaxed">
              When passing data via JSON, named keys map directly to top-level object fields, while indexed variables map to a 1-indexed array or string map.
            </p>
          </section>

          {/* section: dynamic codes */}
          <section id="dynamic-codes" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-bold tracking-tight text-primary">
              Automated QR &amp; Barcode Engine
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              You do not need to generate and upload image assets for barcodes or verification codes. Simply use built-in code directives inside your template, and DocEngine renders vector-sharp graphics at PDF print resolution:
            </p>

            <div className="border border-theme bg-surface rounded-xl p-5 space-y-3 font-mono text-xs">
              <div className="text-muted">// dynamic qr code (renders url or string payload)</div>
              <div className="text-primary bg-surface-subtle p-3 rounded-lg border border-theme">
                &#123;&#123;@qr:payment_url&#125;&#125;
              </div>

              <div className="text-muted pt-2">// standard barcode (Code128, EAN, or UPC)</div>
              <div className="text-primary bg-surface-subtle p-3 rounded-lg border border-theme">
                &#123;&#123;@barcode:tracking_id&#125;&#125;
              </div>
            </div>
          </section>

          {/* section: spreadsheet batching */}
          <section id="spreadsheet-batching" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-bold tracking-tight text-primary">
              Spreadsheet Batch Generation
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              To batch-render documents without writing code, upload an Excel (.xlsx) or CSV file in the dashboard:
            </p>

            <div className="border border-theme bg-surface rounded-xl overflow-hidden text-xs">
              <table className="w-full text-left">
                <thead className="bg-surface-subtle border-b border-theme text-muted font-semibold">
                  <tr>
                    <th className="px-4 py-3">client_name</th>
                    <th className="px-4 py-3">invoice_id</th>
                    <th className="px-4 py-3">total_amount</th>
                    <th className="px-4 py-3">due_date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-theme text-primary font-mono text-[11px]">
                  <tr>
                    <td className="px-4 py-2.5">Acme Corp</td>
                    <td className="px-4 py-2.5">INV-2026-001</td>
                    <td className="px-4 py-2.5">$1,250.00</td>
                    <td className="px-4 py-2.5">2026-10-31</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Northwind Tech</td>
                    <td className="px-4 py-2.5">INV-2026-002</td>
                    <td className="px-4 py-2.5">$4,800.00</td>
                    <td className="px-4 py-2.5">2026-11-15</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="text-xs text-muted leading-relaxed">
              DocEngine processes each row sequentially through the rendering worker, producing a ready-to-download ZIP archive containing personalized PDFs.
            </p>
          </section>

          {/* section: rest api reference */}
          <section id="rest-api" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-bold tracking-tight text-primary">
              REST API Reference
            </h2>
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="px-2.5 py-1 bg-terracotta text-white font-bold rounded-md">
                POST
              </span>
              <span className="px-3 py-1 bg-surface-subtle border border-theme rounded-md text-primary font-semibold">
                /api/v1/generate
              </span>
            </div>

            <p className="text-sm text-muted leading-relaxed">
              Triggers synchronous or asynchronous PDF generation for a specified template ID and dynamic variable dictionary.
            </p>

            <div className="space-y-3 pt-2">
              <div className="text-xs font-bold text-primary">Request Headers</div>
              <div className="border border-theme bg-surface rounded-xl p-4 font-mono text-xs space-y-1.5 text-muted">
                <div><span className="text-primary font-semibold">Authorization:</span> Bearer &lt;DOCENGINE_API_KEY&gt;</div>
                <div><span className="text-primary font-semibold">Content-Type:</span> application/json</div>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <CodeSnippetBlock
                title="Request Payload"
                language="json"
                code={`{
  "template_id": "tpl_inv_88294a",
  "variables": {
    "client_name": "Acme Technologies",
    "invoice_id": "INV-2026-904",
    "total_amount": "$450.00",
    "date": "2026-10-10",
    "items": [
      { "description": "Cloud Infrastructure", "amount": "$450.00" }
    ]
  },
  "options": {
    "format": "A4",
    "print_background": true
  }
}`}
              />
            </div>
          </section>

          {/* section: code examples */}
          <section id="code-examples" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-bold tracking-tight text-primary">
              Code Snippets
            </h2>

            <div className="space-y-4">
              <CodeSnippetBlock
                title="cURL Command"
                language="bash"
                code={`curl -X POST https://api.docengine.dev/api/v1/generate \\
  -H "Authorization: Bearer doc_sec_live_9921..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "template_id": "tpl_inv_88294a",
    "variables": { "client_name": "Acme Corp" }
  }' \\
  --output document.pdf`}
              />

              <CodeSnippetBlock
                title="Node.js / TypeScript"
                language="typescript"
                code={`import fs from 'node:fs';

const response = await fetch('https://api.docengine.dev/api/v1/generate', {
  method: 'POST',
  headers: {
    'Authorization': \`Bearer \${process.env.DOCENGINE_API_KEY}\`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    template_id: 'tpl_inv_88294a',
    variables: {
      client_name: 'Acme Corp',
      total_amount: '$1,200.00'
    }
  })
});

const pdfBuffer = await response.arrayBuffer();
fs.writeFileSync('output.pdf', Buffer.from(pdfBuffer));`}
              />
            </div>
          </section>
        </main>
      </div>

      {/* bottom footer */}
      <footer className="h-16 border-t border-theme bg-surface px-6 lg:px-12 flex items-center justify-between text-xs text-muted">
        <Link href="/" className="flex items-center gap-2.5 text-primary">
          <Logo size={20} />
          <span className="font-semibold">DocEngine</span>
        </Link>
        <div className="flex items-center gap-6">
          <Link href="/privacy" className="hover:text-primary transition-colors">
            Privacy
          </Link>
          {user ? (
            <Link href="/console" className="hover:text-primary transition-colors">
              Console
            </Link>
          ) : (
            <Link href="/signin" className="hover:text-primary transition-colors">
              Sign in
            </Link>
          )}
        </div>
      </footer>
    </div>
  );
}
