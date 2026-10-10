# DocEngine

A headless, data-driven document and PDF generation engine.

## Monorepo Structure

- **`frontend/`**: Next.js 16 app handling the dashboard, UI templates, and API endpoints.
- **`worker/`**: Node.js background service running Puppeteer for heavy PDF rendering.

## Getting Started

### 1. Run the Frontend

\`\`\`bash
cd frontend
npm run dev
\`\`\`

### 2. Run the Worker

\`\`\`bash
cd worker
node index.js
\`\`\`
