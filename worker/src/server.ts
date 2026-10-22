import "dotenv/config";
import express, { Request, Response } from "express";
import puppeteer, { Browser, BrowserContext, Page } from "puppeteer";

const app = express();
app.use(express.json({ limit: "15mb" }));

const WORKER_SECRET = process.env.WORKER_SECRET_TOKEN;
if (!WORKER_SECRET) {
  console.error("warning: WORKER_SECRET_TOKEN is not defined in environment. /generate-pdf will fail closed until configured.");
}
const MAX_CONCURRENT_RENDERS = parseInt(process.env.MAX_CONCURRENT_RENDERS || "5", 10);
const RENDER_TIMEOUT_MS = parseInt(process.env.RENDER_TIMEOUT_MS || "20000", 10);

// helper to detect private, loopback, link-local, or cloud metadata hosts (ssrf guard)
function isBlockedHost(host: string): boolean {
  const cleanHost = host.toLowerCase().trim().replace(/^\[|\]$/g, "");

  // 1. localhost and internal domain names
  if (
    cleanHost === "localhost" ||
    cleanHost === "metadata" ||
    cleanHost === "metadata.google.internal" ||
    cleanHost === "instance-data" ||
    cleanHost.endsWith(".local") ||
    cleanHost.endsWith(".internal") ||
    cleanHost.endsWith(".lan") ||
    cleanHost.endsWith(".corp") ||
    cleanHost.endsWith(".home") ||
    cleanHost.endsWith(".arpa")
  ) {
    return true;
  }

  // 2. ipv6 loopback, link-local, unique-local, or ipv4-mapped
  if (
    cleanHost === "::1" ||
    cleanHost === "0:0:0:0:0:0:0:1" ||
    cleanHost === "::" ||
    cleanHost.startsWith("fe80:") ||
    cleanHost.startsWith("fc00:") ||
    cleanHost.startsWith("fd00:") ||
    cleanHost.startsWith("::ffff:")
  ) {
    return true;
  }

  // 3. parse numeric or hex integer addresses (e.g. 2130706433 or 0x7f000001)
  let numericIp: number | null = null;
  if (/^\d+$/.test(cleanHost)) {
    numericIp = parseInt(cleanHost, 10);
  } else if (/^0x[0-9a-f]+$/i.test(cleanHost)) {
    numericIp = parseInt(cleanHost, 16);
  }

  if (numericIp !== null && !isNaN(numericIp)) {
    const octet1 = (numericIp >>> 24) & 255;
    const octet2 = (numericIp >>> 16) & 255;
    const octet3 = (numericIp >>> 8) & 255;
    const octet4 = numericIp & 255;
    return isPrivateIpv4(octet1, octet2, octet3, octet4);
  }

  // 4. standard dotted-decimal ipv4 addresses (including octal/hex segments)
  const ipv4Parts = cleanHost.split(".");
  if (ipv4Parts.length === 4) {
    const octets = ipv4Parts.map((part) => {
      if (part.startsWith("0x") || part.startsWith("0X")) return parseInt(part, 16);
      if (part.startsWith("0") && part.length > 1) return parseInt(part, 8);
      return parseInt(part, 10);
    });

    if (octets.every((o) => !isNaN(o) && o >= 0 && o <= 255)) {
      return isPrivateIpv4(octets[0], octets[1], octets[2], octets[3]);
    }
  }

  return false;
}

// helper to check if ipv4 octets fall within rfc1918, loopback, or cloud metadata ranges
function isPrivateIpv4(o1: number, o2: number, o3: number, o4: number): boolean {
  // 0.0.0.0/8
  if (o1 === 0) return true;
  // 127.0.0.0/8 (loopback)
  if (o1 === 127) return true;
  // 10.0.0.0/8 (rfc 1918 private)
  if (o1 === 10) return true;
  // 172.16.0.0/12 (rfc 1918 private: 172.16.0.0 - 172.31.255.255)
  if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
  // 192.168.0.0/16 (rfc 1918 private)
  if (o1 === 192 && o2 === 168) return true;
  // 169.254.0.0/16 (link-local, cloud metadata 169.254.169.254)
  if (o1 === 169 && o2 === 254) return true;
  // 100.64.0.0/10 (cgnat / alibaba metadata 100.100.100.200: 100.64.0.0 - 100.127.255.255)
  if (o1 === 100 && o2 >= 64 && o2 <= 127) return true;
  // 224.0.0.0/4 (multicast)
  if (o1 >= 224 && o1 <= 239) return true;
  // 240.0.0.0/4 (reserved)
  if (o1 >= 240) return true;

  return false;
}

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
}

// health check endpoint - public status for liveness probes, internal metrics restricted to authenticated secret
app.get("/health", (req: Request, res: Response) => {
  const incomingSecret = req.headers["x-worker-secret"];
  const isAuthenticated = WORKER_SECRET && incomingSecret === WORKER_SECRET;

  if (!isAuthenticated) {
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

  const incomingSecret = req.headers["x-worker-secret"];
  if (!incomingSecret || incomingSecret !== WORKER_SECRET) {
    res.status(403).json({ error: "Forbidden: Invalid or missing worker authentication token" });
    return;
  }

  const { htmlContent, pageSize, orientation } = req.body;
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