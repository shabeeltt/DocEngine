<h1><img src="docs/logo.svg" width="32" height="32" alt="" align="top"> DocEngine</h1>

Make a document template once, then fill it with data to get PDFs. Fill it from a spreadsheet (one PDF for each row, downloaded as a zip) or from your own code through an API.

This is a personal project. I built it to learn how a full product fits together: an editor, sign in, API keys, a PDF service and keeping it all safe.

**Live:** [docengine-rosy.vercel.app](https://docengine-rosy.vercel.app)

It runs on free hosting. The PDF service sleeps when nobody uses it, so the first PDF can take up to a minute. After that, a PDF takes about 10 seconds. The console shows when the service is waking up.


## What you can do

### Design a template

![Template editor](docs/screenshots/editor.png)

- Build a page from blocks: a header with your logo, a grid of details, a table of items, a QR code or barcode, notes and a footer with page numbers.
- Drag blocks to change the order and see the page change as you type.
- Put `{{customer_name}}` (or `{{1}}`, `{{2}}`) anywhere a value should go.
- Choose A4 or Letter, portrait or landscape, one of three fonts and your own colors.
- Show a block only when a value is filled in, for example a "Paid" note.
- Undo and redo, keyboard shortcuts (press `?` to see them) and suggestions when you type `{{`.

### Make many PDFs from a spreadsheet

![Spreadsheet batch](docs/screenshots/batch.png)

- Upload an Excel, CSV or JSON file, or download a ready-made sample file to fill in.
- Columns are matched to your values automatically, and you can change the match.
- Before you generate, the page lists problems in the data: values with no column, empty cells, barcodes with characters a barcode cannot hold, and file names that repeat. Empty rows are skipped.
- Every row becomes a PDF. Failed rows can be tried again.
- Name the files with a pattern like `{{invoice_no}}` and download them all as one zip.

### Make PDFs from your code

Create an API key in the console, then send your values as JSON. You get the PDF back.

```bash
curl -X POST "https://docengine-rosy.vercel.app/api/generate-pdf" \
  -H "Authorization: Bearer $DOCENGINE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "template": { "id": "your-template-id" }, "data": { "customer_name": "Acme Corp" } }' \
  --output document.pdf
```

The full guide is on the [docs page](https://docengine-rosy.vercel.app/docs).

### Keep track of everything

![Console overview](docs/screenshots/overview.png)

- An overview with counts, a chart of PDFs per day and recent activity.
- Your templates as a list or as cards with a small picture of each page. Search, sort, rename, copy, export and import them.
- API keys you can create, replace and turn off.
- A log of every PDF made, with filters. Click a row to see why a PDF failed.

## How it works

```
browser ──> Next.js app (Vercel) ──────────────> Supabase (sign in and database)
                 │
                 │  page as HTML + a shared secret
                 ▼
            PDF service (Express + Puppeteer in Docker, Render) ──> PDF
```

- `frontend/` is the website: pages, the editor and the `/api/generate-pdf` route. The route checks who is asking, loads the template, turns it into HTML and sends it to the PDF service.
- `worker/` is the PDF service. It opens the HTML in a hidden Chrome browser and prints it to PDF. It runs on its own server, because making PDFs can take longer than a normal web request is allowed to.

Templates are saved as a list of blocks, not as raw HTML, so nobody can slip their own code into a page.

## Built with

| Part | Tools |
|---|---|
| Website | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Look and feel | lucide-react icons, motion for animations, Radix for dropdowns and menus |
| Sign in and database | Supabase (Postgres with row level security) |
| Spreadsheets | SheetJS for Excel and CSV, JSZip for the zip download |
| Codes | qrcode for QR codes, a small Code 128 barcode maker |
| PDF service | Node.js 22, Express 5, Puppeteer, Docker |
| Tests | Node's built-in test runner with tsx |

## Keeping it safe

- Each user only sees their own templates, keys and logs (row level security on every table).
- The secret database key is used on the server only. Browser code cannot load it.
- API keys are stored as SHA-256 hashes and shown only once.
- Limits on request size, rows per table, and 60 requests per minute per API key. The count comes from the shared logs, so it holds across every server copy.
- The PDF service checks a shared secret, turns off JavaScript while printing, keeps each PDF separate, limits how many run at once, and stops slow ones.
- Chrome has no network of its own while printing. The PDF service downloads each image itself: https only, at most 5 MB, and only after looking up the name and refusing any private or internal address (IPv4 and IPv6). It then connects to the address it checked, so a name cannot switch to a private address in between, and every redirect is checked the same way.
- When too many PDFs are waiting, the service answers "busy, try again" at once instead of piling up requests. The batch page waits and retries by itself.

## Run it on your computer

You need Node 22 or newer and a free Supabase project.

1. In the Supabase SQL editor, run `frontend/supabase/schema.sql`. If your project is older, also run `frontend/supabase/add-log-error-message.sql` once.
2. Copy the settings files and fill them in. Use the same `WORKER_SECRET_TOKEN` in both.
   ```bash
   cp frontend/.env.example frontend/.env.local
   cp worker/.env.example worker/.env
   ```
3. Start the PDF service:
   ```bash
   cd worker
   npm install
   npm run dev
   ```
4. Start the website in a second terminal:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
5. Open http://localhost:3000, sign up and make a template.

### With Docker

The PDF service also comes with a `Dockerfile`. It installs Chrome and fonts for you, so you do not need Chrome on your computer:

```bash
cd worker
docker build -t docengine-worker .
docker run -p 4000:4000 -e WORKER_SECRET_TOKEN=your-secret docengine-worker
```

Use it in place of step 3 above. The website does not need Docker.

### Settings

| Where | Name | What it is |
|---|---|---|
| frontend | `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project address |
| frontend | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase key, safe in the browser |
| frontend | `SUPABASE_SERVICE_ROLE_KEY` | Secret Supabase key, server only |
| frontend | `WORKER_URL` | Where the PDF service runs, for example `http://localhost:4000` |
| frontend | `WORKER_SECRET_TOKEN` | Shared secret, same as the PDF service |
| worker | `PORT` | Default 4000 |
| worker | `WORKER_SECRET_TOKEN` | Shared secret |
| worker | `MAX_CONCURRENT_RENDERS` | How many PDFs at once, default 3 |
| worker | `RENDER_TIMEOUT_MS` | Time limit for one PDF, default 20000 |
| worker | `MAX_QUEUED_RENDERS` | Requests that may wait for a free slot, default 20 |
| worker | `QUEUE_WAIT_MS` | Longest wait for a slot before answering busy, default 30000 |
| worker | `RECYCLE_AFTER_RENDERS` | Chrome restarts after this many PDFs to free memory, default 200 |

## Put it online

- **PDF service:** any host that runs Docker. `worker/Dockerfile` installs Chrome and fonts. On Render, create a Web Service with root directory `worker` and language Docker. Set `WORKER_SECRET_TOKEN`. The defaults fit Render's free plan.
- **Website:** Vercel with root directory `frontend`, and the five frontend settings above. `WORKER_URL` is the address of the PDF service.
- **Supabase:** under Authentication, URL Configuration, set the site address and add `https://your-site/auth/callback` to the redirect addresses.

## Tests

```bash
cd frontend && npm test
cd worker && npm test
```

## Feedback and contributions

Found a bug or have an idea? [Open an issue](https://github.com/shabeeltt/DocEngine/issues/new).
For a bug, say what you did, what you expected and what happened, plus a screenshot or the template file (Export in the console) if it helps.

Want to fix something yourself? Pull requests are welcome, but open an issue first so we can agree on the change.
This is a personal project, so there is no promise that a pull request will be merged or answered quickly.

Please do not report security problems in public issues. Use [private vulnerability reporting](https://github.com/shabeeltt/DocEngine/security/advisories/new) instead.

## Not built yet

- Background jobs for very large spreadsheets

## License

MIT
