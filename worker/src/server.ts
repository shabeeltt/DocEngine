import "dotenv/config";
import express, { Request, Response } from "express";
import puppeteer, { Browser, BrowserContext, Page } from "puppeteer";

const app = express();
app.use(express.json({ limit: "15mb" }));

const WORKER_SECRET = process.env.WORKER_SECRET_TOKEN;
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
}

// health check endpoint
app.get("/health", (req: Request, res: Response) => {
  res.json({
    status: "online",
    browserActive: !!browserInstance && browserInstance.connected,
    activeRenders,
    queuedRequests: renderQueue.length,
    maxConcurrency: MAX_CONCURRENT_RENDERS,
  });
});

// pdf generation endpoint
app.post("/generate-pdf", async (req: Request<{}, {}, RenderRequest>, res: Response) => {
  // authenticate request using shared worker secret
  if (WORKER_SECRET) {
    const incomingSecret = req.headers["x-worker-secret"];
    if (incomingSecret !== WORKER_SECRET) {
      res.status(403).json({ error: "Forbidden: Invalid or missing worker authentication token" });
      return;
    }
  }

  const { htmlContent } = req.body;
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

    // request interception to block cloud metadata service endpoints (ssrf guard)
    await page.setRequestInterception(true);
    page.on("request", (interceptedReq) => {
      const url = interceptedReq.url().toLowerCase();
      if (
        url.includes("169.254.169.254") ||
        url.includes("metadata.google.internal") ||
        url.includes("100.100.100.200")
      ) {
        interceptedReq.abort();
      } else {
        interceptedReq.continue();
      }
    });

    await page.setContent(htmlContent, {
      waitUntil: "load",
      timeout: RENDER_TIMEOUT_MS,
    });

    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "0px", right: "0px", bottom: "0px", left: "0px" },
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