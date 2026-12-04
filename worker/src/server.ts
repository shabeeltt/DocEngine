import "dotenv/config";
import express, { Request, Response } from "express";
import puppeteer, { Browser, BrowserContext, Page } from "puppeteer";
import { timingSafeEqual } from "crypto";
import { isBlockedHost } from "./blockedHosts";

const app = express();
app.use(express.json({ limit: "15mb" }));

const WORKER_SECRET = process.env.WORKER_SECRET_TOKEN;
if (!WORKER_SECRET) {
  console.error("warning: WORKER_SECRET_TOKEN is not defined in environment. /generate-pdf will fail closed until configured.");
}
// constant-time secret check so the token cannot be guessed from response timing
function isValidSecret(incoming: unknown): boolean {
  if (!WORKER_SECRET || typeof incoming !== "string") return false;
  const a = Buffer.from(incoming);
  const b = Buffer.from(WORKER_SECRET);
  return a.length === b.length && timingSafeEqual(a, b);
}

const MAX_CONCURRENT_RENDERS = parseInt(process.env.MAX_CONCURRENT_RENDERS || "5", 10);
const RENDER_TIMEOUT_MS = parseInt(process.env.RENDER_TIMEOUT_MS || "20000", 10);

let browserInstance: Browser | null = null;
let activeRenders = 0;
const renderQueue: Array<() => void> = [];

// acquire slot in concurrency pool
function acquireSlot(): Promise<void> {
  if (activeRenders < MAX_CONCURRENT_RENDERS) {
    activeRenders++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    renderQueue.push(() => {
      activeRenders++;
      resolve();
    });
  });
}

// release slot and dequeue next pending request
function releaseSlot(): void {
  activeRenders--;
  const next = renderQueue.shift();
  if (next) {
    next();
  }
}

// initialize or reuse shared persistent browser instance
async function getBrowser(): Promise<Browser> {
  if (!browserInstance || !browserInstance.connected) {
    console.log("launching persistent container-safe puppeteer browser...");
    browserInstance = await puppeteer.launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--no-first-run",
        "--no-zygote",
      ],
    });
    browserInstance.on("disconnected", () => {
      console.log("puppeteer browser disconnected, will restart on next request.");
      browserInstance = null;
    });
  }
  return browserInstance;
}

interface RenderRequest {
  htmlContent: string;
  pageSize?: "A4" | "Letter";
  orientation?: "portrait" | "landscape";
  showPageNumbers?: boolean;
}

// small centered "page x / y" line drawn by chrome in the bottom margin
const PAGE_NUMBER_FOOTER = `
  <div style="width: 100%; font-size: 8px; color: #526384; text-align: center; font-family: sans-serif;">
    <span class="pageNumber"></span> / <span class="totalPages"></span>
  </div>`;

// health check endpoint - public status for liveness probes, internal metrics restricted to authenticated secret
app.get("/health", (req: Request, res: Response) => {
  if (!isValidSecret(req.headers["x-worker-secret"])) {
    res.json({
      status: WORKER_SECRET ? "online" : "unconfigured",
    });
    return;
  }

  res.json({
    status: "online",
    authConfigured: true,
    browserActive: !!browserInstance && browserInstance.connected,
    activeRenders,
    queuedRequests: renderQueue.length,
    maxConcurrency: MAX_CONCURRENT_RENDERS,
  });
});

// pdf generation endpoint
app.post("/generate-pdf", async (req: Request<{}, {}, RenderRequest>, res: Response) => {
  // fail-closed authentication: refuse rendering if worker secret is not configured
  if (!WORKER_SECRET) {
    res.status(503).json({
      error: "Service unavailable",
      details: "WORKER_SECRET_TOKEN is not configured on this server. PDF generation is disabled.",
    });
    return;
  }

  if (!isValidSecret(req.headers["x-worker-secret"])) {
    res.status(403).json({ error: "Forbidden: Invalid or missing worker authentication token" });
    return;
  }

  const { htmlContent, pageSize, orientation, showPageNumbers } = req.body;
  if (!htmlContent) {
    res.status(400).json({ error: "htmlContent is required" });
    return;
  }

  // throttle concurrent chromium tabs to prevent memory exhaustion
  await acquireSlot();

  let context: BrowserContext | null = null;
  let page: Page | null = null;

  try {
    const browser = await getBrowser();

    // create isolated incognito browser context for strict tenant data separation
    context = await browser.createBrowserContext();
    page = await context.newPage();

    // compiled templates never need scripts, so injected script tags cannot run
    await page.setJavaScriptEnabled(false);

    // request interception to block ssrf and internal network probing
    await page.setRequestInterception(true);
    page.on("request", (interceptedReq) => {
      const reqUrl = interceptedReq.url();
      try {
        const parsed = new URL(reqUrl);
        const protocol = parsed.protocol.toLowerCase();

        // allow safe inline resources and blank frames
        if (protocol === "data:" || protocol === "about:") {
          interceptedReq.continue();
          return;
        }

        // block non-http protocols (e.g. file:, ftp:, gopher:, chrome:)
        if (protocol !== "http:" && protocol !== "https:") {
          interceptedReq.abort();
          return;
        }

        // block private rfc1918, loopback, link-local, and cloud metadata hosts
        const hostname = parsed.hostname;
        if (isBlockedHost(hostname)) {
          interceptedReq.abort();
          return;
        }

        interceptedReq.continue();
      } catch {
        interceptedReq.abort();
      }
    });

    await page.setContent(htmlContent, {
      waitUntil: "load",
      timeout: RENDER_TIMEOUT_MS,
    });

    const format = pageSize === "Letter" ? "Letter" : "A4";
    const landscape = orientation === "landscape";

    const pdfBuffer = await page.pdf({
      format,
      landscape,
      printBackground: true,
      margin: { top: "15mm", right: "15mm", bottom: "15mm", left: "15mm" },
      displayHeaderFooter: Boolean(showPageNumbers),
      headerTemplate: "<span></span>",
      footerTemplate: showPageNumbers ? PAGE_NUMBER_FOOTER : "<span></span>",
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=document.pdf");
    res.send(Buffer.from(pdfBuffer));
  } catch (error: any) {
    console.error("error generating pdf in worker:", error);
    res.status(500).json({
      error: "Failed to generate PDF",
      details: "An error occurred during Chromium document rendering.",
    });
  } finally {
    // ensure page and context are always cleanly destroyed even on failure
    if (page) {
      try {
        await page.close();
      } catch (_) {}
    }
    if (context) {
      try {
        await context.close();
      } catch (_) {}
    }
    releaseSlot();
  }
});

// clean shutdown handlers
const handleShutdown = async () => {
  if (browserInstance) {
    console.log("closing puppeteer browser on shutdown...");
    await browserInstance.close();
  }
  process.exit(0);
};

process.on("SIGINT", handleShutdown);
process.on("SIGTERM", handleShutdown);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`DocEngine worker running on http://localhost:${PORT}`);
  console.log(`concurrency cap: ${MAX_CONCURRENT_RENDERS} parallel renders, timeout: ${RENDER_TIMEOUT_MS}ms`);
  if (WORKER_SECRET) {
    console.log("shared worker secret authentication is active.");
  }
});