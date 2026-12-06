"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import CodeSnippetBlock from "../components/CodeSnippetBlock";
import { createClient } from "../utils/supabase/client";
import type { User } from "@supabase/supabase-js";

// sidebar entries, in page order
const DOC_SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "variables", label: "Variables" },
  { id: "sections", label: "Template sections" },
  { id: "spreadsheet-batching", label: "Spreadsheet batch" },
  { id: "rest-api", label: "REST API" },
  { id: "code-examples", label: "Examples" },
];

// documentation and api reference
export default function DocsPage() {
  const [activeSection, setActiveSection] = useState("overview");
  const [user, setUser] = useState<User | null>(null);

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
    const sectionIds = DOC_SECTIONS.map((s) => s.id);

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
            <span className="font-semibold text-base tracking-tight">DocEngine</span>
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
                className="px-4 py-2 bg-nav-btn font-semibold rounded-md transition-colors"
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
                className="px-4 py-2 bg-nav-btn font-semibold rounded-md transition-colors"
              >
                Get API Key
              </Link>
            </>
          )}
        </div>
      </header>

      {/* main content grid */}
      <div className="flex-1 w-full px-6 lg:px-12 py-10 grid grid-cols-1 lg:grid-cols-[13rem_minmax(0,1fr)] gap-10">
        {/* sticky sidebar navigation, a fixed narrow column so the docs use the rest of the width */}
        <aside>
          <nav className="sticky top-24 space-y-1 text-xs">
            {DOC_SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => scrollTo(s.id)}
                className={`w-full text-left px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                  activeSection === s.id
                    ? "bg-surface-subtle font-semibold text-primary border border-theme"
                    : "text-muted hover:text-primary border border-transparent"
                }`}
              >
                {s.label}
              </button>
            ))}
          </nav>
        </aside>

        {/* main doc body */}
        <main className="min-w-0 space-y-12">
          <section id="overview" className="scroll-mt-24 space-y-3">
            <h1 className="text-2xl font-semibold tracking-tight text-primary">Documentation</h1>
            <p className="text-sm text-muted leading-relaxed">
              DocEngine turns a template plus a set of values into a PDF. You build the template in the
              editor from sections (header, info grid, item table, QR or barcode, notes, footer) and mark the
              parts that change with variables. Then you fill it in one of two ways:
            </p>
            <ul className="text-sm text-muted leading-relaxed list-disc pl-5 space-y-1">
              <li>
                <span className="text-primary font-medium">Spreadsheet batch</span> in the console: upload
                Excel or CSV, one PDF per row, download them as a zip.
              </li>
              <li>
                <span className="text-primary font-medium">REST API</span>: send JSON with an API key and get
                one PDF back.
              </li>
            </ul>
            <p className="text-xs text-muted leading-relaxed">
              Rendering runs in a separate Node worker with headless Chrome (Puppeteer), so long renders do not
              hit serverless time limits.
            </p>
          </section>

          <section id="variables" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-semibold tracking-tight text-primary">Variables</h2>
            <p className="text-sm text-muted leading-relaxed">
              Write a variable as a name in double braces. Names can use letters, numbers, underscores and
              dashes, so both named and numbered styles work:
            </p>
            <CodeSnippetBlock
              title="Template text"
              language="text"
              code={`Invoice {{invoice_no}} for {{customer_name}}
Package {{1}} shipped to {{2}}`}
            />
            <CodeSnippetBlock
              title="Matching data"
              language="json"
              code={`{
  "invoice_no": "INV-1001",
  "customer_name": "Acme Corp",
  "1": "PKG-77",
  "2": "Berlin"
}`}
            />
            <ul className="text-xs text-muted leading-relaxed list-disc pl-5 space-y-1">
              <li>Numbered variables are plain keys, so <span className="font-mono">{"{{1}}"}</span> reads <span className="font-mono">data[&quot;1&quot;]</span>.</li>
              <li>A variable with no value is left in the PDF as written, which makes missing data easy to spot.</li>
              <li>All values are HTML-escaped before rendering.</li>
            </ul>
          </section>

          <section id="sections" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-semibold tracking-tight text-primary">Template sections</h2>
            <div className="border-y border-theme text-xs">
              <table className="w-full text-left">
                <tbody className="divide-y divide-theme">
                  {[
                    ["Header", "Company name, document title, tagline and an optional logo (uploaded, or an https link)."],
                    ["Info grid", "Label and value pairs in 2 to 4 columns."],
                    ["Item table", "Rows from an array in your data, for example data.items. Optional total line."],
                    ["QR code / barcode", "QR code or Code 128 barcode built from text or a variable."],
                    ["Notes", "A heading and a block of text."],
                    ["Footer", "Closing notes, small print, and optional page numbers on every page."],
                  ].map(([name, text]) => (
                    <tr key={name}>
                      <td className="py-2.5 pr-4 font-medium text-primary w-36 sm:w-44 align-top">{name}</td>
                      <td className="py-2.5 text-muted">{text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="text-xs text-muted leading-relaxed list-disc pl-5 space-y-1">
              <li>
                Totals are not calculated for you. Pass the total as a variable, for example{" "}
                <span className="font-mono">{"{{grand_total}}"}</span>.
              </li>
              <li>
                Any section can be set to <span className="text-primary">Show only when</span> a variable has a value.
                Empty, <span className="font-mono">false</span>, <span className="font-mono">no</span> and{" "}
                <span className="font-mono">0</span> hide it, for example a paid stamp that only shows when{" "}
                <span className="font-mono">paid</span> is <span className="font-mono">yes</span>.
              </li>
              <li>A template can be exported as a .json file from its card and imported again when creating a template.</li>
            </ul>
          </section>

          <section id="spreadsheet-batching" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-semibold tracking-tight text-primary">Spreadsheet batch</h2>
            <p className="text-sm text-muted leading-relaxed">
              Open a template, choose Run batch and upload .xlsx, .csv or .json. Each row becomes one PDF.
              Column names are matched to variables automatically and you can change any match by hand.
            </p>
            <p className="text-sm text-muted leading-relaxed">
              Item tables use one column per cell, named <span className="font-mono text-primary">table.row.field</span>:
            </p>
            <div className="border border-theme bg-surface rounded-lg overflow-x-auto text-xs">
              <table className="w-full text-left">
                <thead className="bg-surface-subtle border-b border-theme text-muted font-mono">
                  <tr>
                    <th className="px-3 py-2 font-medium">invoice_no</th>
                    <th className="px-3 py-2 font-medium">items.1.description</th>
                    <th className="px-3 py-2 font-medium">items.1.amount</th>
                    <th className="px-3 py-2 font-medium">items.2.description</th>
                    <th className="px-3 py-2 font-medium">items.2.amount</th>
                  </tr>
                </thead>
                <tbody className="text-primary font-mono text-[11px]">
                  <tr>
                    <td className="px-3 py-2">INV-1001</td>
                    <td className="px-3 py-2">Design</td>
                    <td className="px-3 py-2">$100</td>
                    <td className="px-3 py-2">Hosting</td>
                    <td className="px-3 py-2">$20</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              Rows render three at a time. The sample download on the batch page already has the right columns
              for your template.
            </p>
          </section>

          <section id="rest-api" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-semibold tracking-tight text-primary">REST API</h2>
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="text-terracotta font-semibold">POST</span>
              <span className="text-primary font-semibold">/api/generate-pdf</span>
            </div>
            <p className="text-sm text-muted leading-relaxed">
              Renders one saved template with your data and returns the PDF file. Create a key under Console,
              API Keys. The key is shown once, so store it somewhere safe.
            </p>

            <div className="border border-theme bg-surface rounded-lg p-4 font-mono text-xs space-y-1 text-muted">
              <div><span className="text-primary font-semibold">Authorization:</span> Bearer doc_live_...</div>
              <div><span className="text-primary font-semibold">Content-Type:</span> application/json</div>
            </div>

            <CodeSnippetBlock
              title="Request body"
              language="json"
              code={`{
  "template": { "id": "your-template-id" },
  "data": {
    "invoice_no": "INV-1001",
    "customer_name": "Acme Corp",
    "grand_total": "$120.00",
    "items": [
      { "description": "Design", "quantity": 1, "amount": "$100.00" },
      { "description": "Hosting", "quantity": 1, "amount": "$20.00" }
    ]
  }
}`}
            />
            <p className="text-xs text-muted leading-relaxed">
              Copy the template id from its card in the console. Page size and orientation come from the saved
              template.
            </p>

            <div className="text-xs font-semibold text-primary pt-2">Responses</div>
            <div className="border-y border-theme text-xs">
              <table className="w-full text-left">
                <tbody className="divide-y divide-theme">
                  {[
                    ["200", "The PDF file (application/pdf). If the data leaves out a variable the template uses, an X-Missing-Variables header lists them; those spots print as {{name}}."],
                    ["400", "Invalid JSON, no template given, or data that is not an object of named values."],
                    ["401", "Missing or invalid API key."],
                    ["404", "Template not found for this key's account."],
                    ["413", "Body over 500,000 characters, or a table with more than 500 rows."],
                    ["429", "More than 60 PDFs in a minute for this account's keys. Wait for the Retry-After seconds."],
                    ["502", "The rendering worker failed on this document."],
                    ["503", "The rendering worker is busy or not reachable. Safe to retry after the Retry-After seconds."],
                  ].map(([code, text]) => (
                    <tr key={code}>
                      <td className="py-2.5 pr-4 font-mono text-primary w-24 align-top">{code}</td>
                      <td className="py-2.5 text-muted">{text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              Errors are JSON with an <span className="font-mono">error</span> field and sometimes a{" "}
              <span className="font-mono">details</span> field.
            </p>
          </section>

          <section id="code-examples" className="scroll-mt-24 space-y-3">
            <h2 className="text-lg font-semibold tracking-tight text-primary">Examples</h2>
            <p className="text-xs text-muted leading-relaxed">
              <span className="font-mono">DOCENGINE_URL</span> is the address this app runs at, for example{" "}
              <span className="font-mono">http://localhost:3000</span> during development.
            </p>
            <CodeSnippetBlock
              title="cURL"
              language="bash"
              code={`curl -X POST "$DOCENGINE_URL/api/generate-pdf" \\
  -H "Authorization: Bearer $DOCENGINE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "template": { "id": "your-template-id" }, "data": { "customer_name": "Acme Corp" } }' \\
  --output document.pdf`}
            />
            <CodeSnippetBlock
              title="Node.js"
              language="typescript"
              code={`import fs from "node:fs";

const res = await fetch(\`\${process.env.DOCENGINE_URL}/api/generate-pdf\`, {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.DOCENGINE_API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    template: { id: "your-template-id" },
    data: { customer_name: "Acme Corp", grand_total: "$120.00" },
  }),
});

if (!res.ok) throw new Error((await res.json()).error);
fs.writeFileSync("document.pdf", Buffer.from(await res.arrayBuffer()));`}
            />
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
