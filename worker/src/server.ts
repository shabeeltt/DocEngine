import "dotenv/config";
import express, { Request, Response } from "express";
import puppeteer, { Browser, BrowserContext, HTTPRequest, Page } from "puppeteer";
import { timingSafeEqual } from "crypto";
import { BlockedResourceError, fetchPublicResourceCached } from "./publicResourceFetch";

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

const readNumber = (name: string, fallback: number) => {
  const value = parseInt(process.env[name] || "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

// 3 at once fits the 512 mb of a small free server, and matches what the batch page sends
const MAX_CONCURRENT_RENDERS = readNumber("MAX_CONCURRENT_RENDERS", 3);
const RENDER_TIMEOUT_MS = readNumber("RENDER_TIMEOUT_MS", 20000);
// requests waiting for a free slot. past this, or after waiting too long, the answer is "busy, try again"
const MAX_QUEUED_RENDERS = readNumber("MAX_QUEUED_RENDERS", 20);
const QUEUE_WAIT_MS = readNumber("QUEUE_WAIT_MS", 30000);
// chrome slowly holds on to memory, so it is restarted after this many pdfs, when nothing is rendering
const RECYCLE_AFTER_RENDERS = readNumber("RECYCLE_AFTER_RENDERS", 200);

let browserInstance: Browser | null = null;
let browserLaunch: Promise<Browser> | null = null;
let rendersSinceLaunch = 0;
let activeRenders = 0;
let shuttingDown = false;

interface QueuedRender {
  start: () => void;
  timer: NodeJS.Timeout;
}
const renderQueue: QueuedRender[] = [];

class BusyError extends Error {}

// wait for a free render slot. rejects with BusyError when the line is full or the wait is too long
function acquireSlot(): Promise<void> {
  if (activeRenders < MAX_CONCURRENT_RENDERS) {
    activeRenders++;
    return Promise.resolve();
  }
  if (renderQueue.length >= MAX_QUEUED_RENDERS) return Promise.reject(new BusyError("queue full"));
  return new Promise((resolve, reject) => {
    const entry: QueuedRender = {
      start: () => {
        clearTimeout(entry.timer);
        activeRenders++;
        resolve();
      },
      timer: setTimeout(() => {
        const index = renderQueue.indexOf(entry);
        if (index !== -1) renderQueue.splice(index, 1);
        reject(new BusyError("waited too long"));
      }, QUEUE_WAIT_MS),
    };
    renderQueue.push(entry);
  });
}

// free the slot, restart chrome if it is due and idle, then start the next waiting render
function releaseSlot(): void {
  activeRenders--;
  if (activeRenders === 0 && renderQueue.length === 0 && rendersSinceLaunch >= RECYCLE_AFTER_RENDERS) {
    recycleBrowser();
  }
  renderQueue.shift()?.start();
}

function recycleBrowser(): void {
  const old = browserInstance;
  browserInstance = null;
  browserLaunch = null;
  rendersSinceLaunch = 0;
  if (old) {
    console.log("restarting chrome to release memory.");
    old.close().catch(() => {});
  }
}

// one shared chrome. requests that arrive while it starts all wait for the same launch
async function getBrowser(): Promise<Browser> {
  if (browserInstance?.connected) return browserInstance;
  if (!browserLaunch) {
    console.log("launching chrome...");
    browserLaunch = puppeteer
      .launch({
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
          "--no-first-run",
          "--no-zygote",
          // every page request is answered by the worker (see handlePageRequest), so chrome needs no
          // network of its own. a proxy that goes nowhere catches anything that slips past, dns included
          "--proxy-server=http://127.0.0.1:9",
          "--proxy-bypass-list=<-loopback>",
        ],
      })
      .then((browser) => {
        browserInstance = browser;
        rendersSinceLaunch = 0;
        browser.on("disconnected", () => {
          if (browserInstance === browser) {
            console.log("chrome stopped, it will start again on the next request.");
            browserInstance = null;
            browserLaunch = null;
          }
        });
        return browser;
      })
      .catch((error) => {
        browserLaunch = null;
        throw error;
      });
  }
  return browserLaunch;
}

// answers every request a pdf page makes. inline data is allowed, https images are downloaded by the
// worker after the address check, everything else is refused
async function handlePageRequest(request: HTTPRequest): Promise<void> {
  const url = request.url();
  try {
    if (url.startsWith("data:") || url === "about:blank") {
      await request.continue();
      return;
    }
    if (!url.startsWith("https://")) {
      await request.abort("blockedbyclient");
      return;
    }
    const resource = await fetchPublicResourceCached(url);
    await request.respond({ status: resource.status, contentType: resource.contentType, body: resource.body });
  } catch (error) {
    if (error instanceof BlockedResourceError) console.warn(`blocked a page request: ${error.message}`);
    await request.abort("blockedbyclient").catch(() => {});
  }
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
    maxQueued: MAX_QUEUED_RENDERS,
    rendersSinceLaunch,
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

  if (typeof htmlContent !== "string") {
    res.status(400).json({ error: "htmlContent must be a string" });
    return;
  }
  if (shuttingDown) {
    res.status(503).setHeader("Retry-After", "5").json({ error: "Restarting, try again shortly" });
    return;
  }

  // a few renders at a time so chrome cannot run out of memory. a full line answers "busy" at once
  // instead of letting requests pile up
  try {
    await acquireSlot();
  } catch {
    res.status(503).setHeader("Retry-After", "5").json({ error: "Busy, try again shortly" });
    return;
  }

  // the caller gave up while this request waited: skip the work
  if (req.socket.destroyed) {
    releaseSlot();
    return;
  }

  let context: BrowserContext | null = null;
  let page: Page | null = null;

  try {
    const browser = await getBrowser();
    rendersSinceLaunch++;

    // create isolated incognito browser context for strict tenant data separation
    context = await browser.createBrowserContext();
    page = await context.newPage();

    // compiled templates never need scripts, so injected script tags cannot run
    await page.setJavaScriptEnabled(false);

    // every request the page makes is answered by the worker after the address check
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      void handlePageRequest(request);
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
      timeout: RENDER_TIMEOUT_MS,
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

// a stray promise error is logged instead of stopping the whole worker
process.on("unhandledRejection", (reason) => {
  console.error("unhandled promise rejection:", reason);
});

// on shutdown: stop taking work, let running pdfs finish (up to 10 seconds), then close chrome
const handleShutdown = async () => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("shutting down, finishing running pdfs...");
  server.close();
  const waitUntil = Date.now() + 10000;
  while (activeRenders > 0 && Date.now() < waitUntil) {
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (browserInstance) await browserInstance.close().catch(() => {});
  process.exit(0);
};

process.on("SIGINT", handleShutdown);
process.on("SIGTERM", handleShutdown);

const PORT = process.env.PORT || 4000;
const server = app.listen(PORT, () => {
  console.log(`DocEngine worker running on http://localhost:${PORT}`);
  console.log(`concurrency cap: ${MAX_CONCURRENT_RENDERS} parallel renders, timeout: ${RENDER_TIMEOUT_MS}ms`);
  if (WORKER_SECRET) {
    console.log("shared worker secret authentication is active.");
  }
});