import { NextRequest, NextResponse } from "next/server";
import { compileTemplateToHtml } from "../../utils/templateCompiler";
import { TemplateModel } from "../../utils/templateTypes";
import { hashApiKey } from "../../utils/apiKeyHelpers";
import { createClient } from "../../utils/supabase/server";
import { validateApiKeyRecord, getTemplateForUser, recordGenerationLog } from "../../utils/supabase/admin";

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

    const body = await req.json();
    let { template, data, source } = body as {
      template: any;
      data: Record<string, any>;
      source?: "api" | "excel_batch" | "preview";
    };

    if (source && (source === "excel_batch" || source === "preview")) {
      logSource = source;
    }

    if (!template) {
      return NextResponse.json({ error: "template is required" }, { status: 400 });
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

      template = {
        name: tplRecord.name,
        pageSize: tplRecord.page_size || "A4",
        orientation: tplRecord.orientation || "portrait",
        fontFamily: tplRecord.schema_json?.fontFamily || "sans",
        primaryColor: tplRecord.schema_json?.primaryColor || "#2A3B5F",
        accentColor: tplRecord.schema_json?.accentColor || "#D98F56",
        sections: tplRecord.schema_json?.sections || [],
        sampleData: tplRecord.sample_data || {},
      };
    } else if (template.id) {
      templateIdForLog = template.id;
    }

    // compile structured sections to print-ready html with qr code
    const htmlContent = await compileTemplateToHtml(template, data || {});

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
        }),
      });

      if (!workerResponse.ok) {
        const errorText = await workerResponse.text();
        recordGenerationLog({
          userId: authenticatedUserId,
          templateId: templateIdForLog,
          source: logSource,
          status: "failed",
          durationMs: Date.now() - startTime,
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
        },
      });
    } catch (workerErr: any) {
      console.error("worker connection error:", workerErr);
      recordGenerationLog({
        userId: authenticatedUserId,
        templateId: templateIdForLog,
        source: logSource,
        status: "failed",
        durationMs: Date.now() - startTime,
      });
      return NextResponse.json(
        {
          error: "PDF rendering service temporarily unavailable.",
          details: "Could not establish connection to the rendering engine. Please try again shortly.",
        },
        { status: 503 }
      );
    }
  } catch (err: any) {
    console.error("template compilation error:", err);
    if (authenticatedUserId) {
      recordGenerationLog({
        userId: authenticatedUserId,
        templateId: templateIdForLog,
        source: logSource,
        status: "failed",
        durationMs: Date.now() - startTime,
      });
    }
    return NextResponse.json(
      { error: "Internal compilation error", details: "Failed to compile document template." },
      { status: 500 }
    );
  }
}
