import { NextRequest, NextResponse } from "next/server";
import { compileTemplateToHtml, wantsPageNumbers } from "../../utils/templateCompiler";
import { compileCanvasToHtml } from "../../utils/canvasCompiler";
import { templateRecordToModel, templateVariableNames } from "../../utils/templateRecord";
import { TemplateModel, TemplateData } from "../../utils/templateTypes";
import { hashApiKey } from "../../utils/apiKeyHelpers";
import { createClient } from "../../utils/supabase/server";
import {
  validateApiKeyRecord,
  getTemplateForUser,
  recordGenerationLog,
  countRecentGenerations,
} from "../../utils/supabase/admin";
import { checkRateLimit } from "../../utils/rateLimiter";
import { templateDataNeeds } from "../../utils/batchDataChecks";

// request size limits
// room for a free design with a few uploaded images
const MAX_BODY_SIZE = 500_000;
const MAX_TABLE_ROWS = 500;

// requests per minute. the app gets more room because a spreadsheet batch sends one request per row
const API_KEY_LIMIT = 60;
const SESSION_LIMIT = 300;

const WORKER_TIMEOUT_MS = 55_000;
// seconds vercel lets this route run: room for a sleeping worker to wake up
export const maxDuration = 60;

// returns true if any array in the data has more rows than allowed
function hasTooManyRows(data: TemplateData): boolean {
  for (const value of Object.values(data)) {
    if (Array.isArray(value) && value.length > MAX_TABLE_ROWS) return true;
  }
  return false;
}

// endpoint to compile template and request pdf rendering from worker
export async function POST(req: NextRequest) {
  const startTime = Date.now();
  let authenticatedUserId: string | null = null;
  let templateIdForLog: string | null = null;
  let logSource: "api" | "excel_batch" | "preview" = "preview";

  try {
    const authHeader = req.headers.get("authorization");

    // 1. verify bearer api key if provided
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      logSource = "api";
      const rawKey = authHeader.replace(/^bearer\s+/i, "").trim();
      if (!rawKey.startsWith("doc_live_")) {
        return NextResponse.json(
          { error: "Invalid API key format. Expected doc_live_..." },
          { status: 401 }
        );
      }

      const keyHash = await hashApiKey(rawKey);
      const keyRecord = await validateApiKeyRecord(keyHash);

      if (!keyRecord) {
        return NextResponse.json({ error: "Invalid API secret key" }, { status: 401 });
      }

      authenticatedUserId = keyRecord.user_id;
    }

    // 2. if no api key was used, verify active user session cookie
    if (!authenticatedUserId) {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        authenticatedUserId = user.id;
      }
    }

    // 3. reject unauthenticated requests immediately
    if (!authenticatedUserId) {
      return NextResponse.json(
        {
          error: "Unauthorized",
          details:
            "Authentication required. Provide an API key via 'Authorization: Bearer doc_live_...' or sign in with an active session.",
        },
        { status: 401 }
      );
    }

    // 4. per-user rate limit. a quick count on this server copy first, then the shared count
    // from the logs, so several server copies cannot each allow the full limit
    const limit = logSource === "api" ? API_KEY_LIMIT : SESSION_LIMIT;
    const tooMany = () =>
      NextResponse.json(
        { error: "Too many requests", details: `Limit is ${limit} requests per minute.` },
        { status: 429, headers: { "Retry-After": "10" } }
      );
    if (!checkRateLimit(`${logSource === "api" ? "key" : "session"}:${authenticatedUserId}`, limit)) {
      return tooMany();
    }
    // started now and checked before compiling, so it runs alongside reading the body and template
    const recentCount = countRecentGenerations(
      authenticatedUserId,
      logSource === "api" ? ["api"] : ["preview", "excel_batch"]
    );

    // 5. read body with a size limit
    const rawBody = await req.text();
    if (rawBody.length > MAX_BODY_SIZE) {
      return NextResponse.json(
        { error: "Request body too large", details: `Max size is ${MAX_BODY_SIZE} characters.` },
        { status: 413 }
      );
    }

    // template is either { id } (loaded from the database) or a full template model
    let body: { template?: Partial<TemplateModel>; data?: TemplateData; source?: string };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { data, source } = body;
    let template = body.template;

    // api key calls are always logged as "api". only browser sessions may mark a call as a batch
    if (logSource !== "api" && source === "excel_batch") {
      logSource = "excel_batch";
    }

    if (!template || typeof template !== "object" || Array.isArray(template)) {
      return NextResponse.json({ error: "template is required" }, { status: 400 });
    }

    // data is optional, but when given it must be named values, not a list or a single value
    if (data !== undefined && data !== null && (typeof data !== "object" || Array.isArray(data))) {
      return NextResponse.json(
        { error: "Invalid data", details: 'data must be an object of named values, like { "customer_name": "Acme" }.' },
        { status: 400 }
      );
    }

    if (data && hasTooManyRows(data)) {
      return NextResponse.json(
        { error: "Too many table rows", details: `Max ${MAX_TABLE_ROWS} rows per table.` },
        { status: 413 }
      );
    }

    // if template only contains id, resolve schema from database
    if (template.id && (!template.sections || !Array.isArray(template.sections))) {
      templateIdForLog = template.id;
      const { data: tplRecord, error: tplErr } = await getTemplateForUser(
        template.id,
        authenticatedUserId
      );

      if (tplErr || !tplRecord) {
        return NextResponse.json({ error: "Template not found" }, { status: 404 });
      }

      // verify that caller owns this template
      if (tplRecord.user_id && tplRecord.user_id !== authenticatedUserId) {
        return NextResponse.json(
          { error: "Forbidden: You do not have permission to access this template" },
          { status: 403 }
        );
      }

      template = templateRecordToModel(tplRecord);
    } else if (template.id) {
      // inline template from the editor or batch page: only log the id if this user owns it
      const { data: owned } = await getTemplateForUser(template.id, authenticatedUserId);
      if (owned) templateIdForLog = template.id;
    }

    if (!Array.isArray(template.sections)) {
      return NextResponse.json(
        { error: "template.sections is required when no template id is given" },
        { status: 400 }
      );
    }

    const recent = await recentCount;
    if (recent !== null && recent >= limit) {
      return tooMany();
    }

    // variables the template uses that the data does not have. they print as {{name}}, so the caller is told
    // "show only when" variables may be left out on purpose, so they are not listed
    const optionalVariables = new Set(templateDataNeeds(template as TemplateModel).optional);
    const missingVariables = templateVariableNames(template as TemplateModel).filter(
      (name) => !optionalVariables.has(name) && (!data || (data as TemplateData)[name] === undefined)
    );

    // compile to print-ready html: free designs place elements on one page, flow templates stack sections
    const htmlContent =
      template.layout === "canvas"
        ? await compileCanvasToHtml(template as TemplateModel, data || {})
        : await compileTemplateToHtml(template as TemplateModel, data || {});

    // worker communication (server-only worker url and secret token)
    const workerUrl = process.env.WORKER_URL || "http://localhost:4000";
    const workerSecret = process.env.WORKER_SECRET_TOKEN;

    if (!workerSecret) {
      console.error("server configuration error: WORKER_SECRET_TOKEN is not defined in environment.");
      return NextResponse.json(
        {
          error: "Internal server configuration error",
          details: "Worker authentication secret is not configured in server environment.",
        },
        { status: 500 }
      );
    }

    try {
      const workerResponse = await fetch(`${workerUrl}/generate-pdf`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-worker-secret": workerSecret,
        },
        body: JSON.stringify({
          htmlContent,
          pageSize: template.pageSize || "A4",
          orientation: template.orientation || "portrait",
          showPageNumbers: wantsPageNumbers(template as TemplateModel),
        }),
        // a free worker can take close to a minute to wake up; past that, give up instead of hanging
        signal: AbortSignal.timeout(WORKER_TIMEOUT_MS),
      });

      // the worker is busy: tell the caller to try again shortly. not logged, nothing was made
      if (workerResponse.status === 503) {
        await workerResponse.body?.cancel();
        return NextResponse.json(
          { error: "PDF service is busy", details: "Try again in a few seconds." },
          { status: 503, headers: { "Retry-After": workerResponse.headers.get("retry-after") || "5" } }
        );
      }

      if (!workerResponse.ok) {
        const errorText = await workerResponse.text();
        recordGenerationLog({
          userId: authenticatedUserId,
          templateId: templateIdForLog,
          source: logSource,
          status: "failed",
          durationMs: Date.now() - startTime,
          errorMessage: `Worker error ${workerResponse.status}: ${errorText}`,
        });
        return NextResponse.json(
          { error: `Worker rendering failed: ${errorText}` },
          { status: 502 }
        );
      }

      const pdfBuffer = await workerResponse.arrayBuffer();

      // asynchronously record audit trail in generation_logs
      recordGenerationLog({
        userId: authenticatedUserId,
        templateId: templateIdForLog,
        source: logSource,
        status: "success",
        durationMs: Date.now() - startTime,
      });

      return new NextResponse(pdfBuffer, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${encodeURIComponent(template.name || "document")}.pdf"`,
          ...(missingVariables.length > 0
            ? { "X-Missing-Variables": missingVariables.slice(0, 50).join(",") }
            : {}),
        },
      });
    } catch (workerErr) {
      console.error("worker connection error:", workerErr);
      recordGenerationLog({
        userId: authenticatedUserId,
        templateId: templateIdForLog,
        source: logSource,
        status: "failed",
        durationMs: Date.now() - startTime,
        errorMessage:
          workerErr instanceof DOMException && workerErr.name === "TimeoutError"
            ? "The PDF worker did not answer in time."
            : "Could not reach the PDF worker.",
      });
      return NextResponse.json(
        {
          error: "PDF rendering service temporarily unavailable.",
          details: "Could not establish connection to the rendering engine. Please try again shortly.",
        },
        { status: 503 }
      );
    }
  } catch (err) {
    console.error("template compilation error:", err);
    if (authenticatedUserId) {
      recordGenerationLog({
        userId: authenticatedUserId,
        templateId: templateIdForLog,
        source: logSource,
        status: "failed",
        durationMs: Date.now() - startTime,
        errorMessage: "The template could not be compiled.",
      });
    }
    return NextResponse.json(
      { error: "Internal compilation error", details: "Failed to compile document template." },
      { status: 500 }
    );
  }
}
