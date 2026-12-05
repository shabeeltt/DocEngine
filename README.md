# DocEngine

Design a document template once, then turn data into PDFs. Fill a template from a spreadsheet (one PDF per row, downloaded as a zip) or from your own code through a REST API.

A personal project built to explore a full product end to end: a visual editor, auth, API keys, a rendering service and the security around it.

**Live:** [docengine-rosy.vercel.app](https://docengine-rosy.vercel.app)

It runs on free hosting. The PDF worker sleeps when idle, so the first PDF after a quiet spell can take up to a minute; after that a PDF takes about 10 seconds. The console sidebar shows when the renderer is waking up.

## What it does

- **Template editor**: build a document from sections (header with logo, info grid, item table, QR code or Code 128 barcode, notes, footer with page numbers). Drag to reorder, live preview with test data, A4 or Letter, portrait or landscape, three fonts and two colors.
  - Undo and redo, keyboard shortcuts (press `?` to list them), and variable suggestions after typing `{{`.
  - Item table columns, info grid fields and the logo upload are edited in the side panel.
  - Any section can be shown only when a variable has a value.
  - The test data tab lists variables that are missing or never used.
- **Variables**: `{{customer_name}}` or numbered `{{1}}`. Values are HTML-escaped. Missing values stay visible in the output.
- **Spreadsheet batch**: upload `.xlsx`, `.csv` or `.json`, or start from a sample file with the right columns. Columns are matched to variables, with manual override. Item tables use columns named `items.1.description`. Rows render three at a time, failed rows can be retried, and files are named from a pattern like `{{invoice_no}}` before downloading as a zip.
- **REST API**: `POST /api/generate-pdf` with a `doc_live_` API key. Keys are stored as SHA-256 hashes and shown once.
- **Console**: a sidebar (collapses to icons, a drawer on phones) with an overview of counts, a PDFs per day chart and recent activity, plus:
  - Templates as a compact list or cards with page thumbnails, search, sort, rename in place, duplicate, and export or import as a `.json` file.
  - API keys: create, regenerate, revoke.
  - Generation logs with filters, saved rows per page, and a detail panel showing why a render failed.
  - Tabs, search and filters live in the URL, so a refresh or a shared link keeps the same view.

## Architecture

```
browser ──> Next.js app (Vercel) ──────────────> Supabase (auth, Postgres with row level security)
                 │
                 │  compiled HTML + shared secret
                 ▼
            worker (Express + Puppeteer in Docker, Render) ──> PDF
```

- `frontend/`: Next.js 16 (App Router, TypeScript). Pages, the editor, and the `/api/generate-pdf` route. The route checks auth, loads the template, compiles it to HTML and sends the HTML to the worker.
- `worker/`: Express + Puppeteer. Renders HTML to PDF. Kept separate so long renders do not hit serverless time limits.

The template is stored as JSON sections, not raw HTML, so users cannot inject markup. The compiler in `frontend/app/utils/templateCompiler.ts` turns sections into print HTML.

## Tech stack

| Part | Tools |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| UI | lucide-react icons, motion (drag to reorder and list animations), Radix (accessible dropdowns and menus) |
| Auth and database | Supabase (Postgres, row level security, email auth) |
| Spreadsheets | SheetJS (xlsx, csv), JSZip for the batch download |
| Codes | qrcode for QR, a small Code 128 encoder in `barcodeGenerator.ts` |
| PDF worker | Node.js 22, Express 5, Puppeteer (headless Chrome), TypeScript |
| Tests | Node's built-in test runner with tsx |

## Security notes

- API key requests and log writes use the Supabase service role key on the server only. Browser code cannot import it (`server-only`).
- Row level security on every table. Users only see their own templates, keys and logs.
- Request limits: 200,000 character body, 500 rows per table, 60 requests per minute per API key (in memory, per server instance).
- Worker: shared secret checked in constant time, JavaScript disabled while rendering, a separate browser context per render, at most 5 renders at once, 20 second timeout, and requests to private or internal addresses blocked.
- Known limit: the address check reads hostnames, so a public domain that resolves to a private IP is not caught.

## Running locally

Requirements: Node 22+, a Supabase project.

1. Create the tables: run `frontend/supabase/schema.sql` in the Supabase SQL editor. On a project created before failed logs kept their error message, also run `frontend/supabase/add-log-error-message.sql` once.
2. Copy the env files and fill them in:
   ```bash
   cp frontend/.env.example frontend/.env.local
   cp worker/.env.example worker/.env
   ```
   Use the same `WORKER_SECRET_TOKEN` in both.
3. Start the worker:
   ```bash
   cd worker
   npm install
   npm run dev
   ```
4. Start the app:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
5. Open http://localhost:3000, sign up and create a template.

### Environment variables

| App | Variable | Notes |
|---|---|---|
| frontend | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| frontend | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key, safe in the browser |
| frontend | `SUPABASE_SERVICE_ROLE_KEY` | Secret key, server only. Needed for API keys and logs |
| frontend | `WORKER_URL` | Where the worker runs, e.g. `http://localhost:4000` |
| frontend | `WORKER_SECRET_TOKEN` | Shared secret, same value as the worker |
| worker | `PORT` | Default 4000 |
| worker | `WORKER_SECRET_TOKEN` | Shared secret |
| worker | `MAX_CONCURRENT_RENDERS` | Default 5 |
| worker | `RENDER_TIMEOUT_MS` | Default 20000 |

## Tests

```bash
cd frontend && npm test   # compiler, spreadsheet columns, rate limiter, undo, file names, variables, template files
cd worker && npm test     # private address blocking
```

## API example

```bash
curl -X POST "$DOCENGINE_URL/api/generate-pdf" \
  -H "Authorization: Bearer $DOCENGINE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "template": { "id": "your-template-id" }, "data": { "customer_name": "Acme Corp" } }' \
  --output document.pdf
```

Full reference on the `/docs` page of the app.

## Not built yet

- Shared rate limit across server instances (would need Redis)
- Background jobs for very large batches
