import { NextRequest, NextResponse } from "next/server";
import { compileTemplateToHtml } from "../../utils/templateCompiler";
import { TemplateModel } from "../../utils/templateTypes";
import { hashApiKey } from "../../utils/apiKeyHelpers";
import { createClient } from "../../utils/supabase/server";

// endpoint to compile template and request pdf rendering from worker
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    let authenticatedUserId: string | null = null;
    const supabase = await createClient();

    // 1. verify bearer api key if provided
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      const rawKey = authHeader.replace(/^bearer\s+/i, "").trim();
      if (!rawKey.startsWith("doc_live_")) {
        return NextResponse.json(
          { error: "Invalid API key format. Expected doc_live_..." },
          { status: 401 }
        );
      }

      const keyHash = await hashApiKey(rawKey);
      const { data: keyRecord } = await supabase
        .from("api_keys")
        .select("id, user_id")
        .eq("key_hash", keyHash)
        .single();

      if (!keyRecord) {
        return NextResponse.json({ error: "Invalid API secret key" }, { status: 401 });
      }

      authenticatedUserId = keyRecord.user_id;

      // update last used timestamp asynchronously
      supabase
        .from("api_keys")
        .update({ last_used_at: new Date().toISOString() })
        .eq("id", keyRecord.id)
        .then(() => {});
    }

    // 2. if no api key was used, verify active user session cookie
    if (!authenticatedUserId) {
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
    let { template, data } = body as {
      template: any;
      data: Record<string, any>;
    };

    if (!template) {
      return NextResponse.json({ error: "template is required" }, { status: 400 });
    }

    // if template only contains id, resolve schema from database
    if (template.id && (!template.sections || !Array.isArray(template.sections))) {
      const { data: tplRecord, error: tplErr } = await supabase
        .from("templates")
        .select("*")
        .eq("id", template.id)
        .single();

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
        primaryColor: "#2A3B5F",
        accentColor: "#D98F56",
        sections: tplRecord.schema_json?.sections || [],
        sampleData: tplRecord.sample_data || {},
      };
    }

    // compile structured sections to print-ready html with qr code
    const htmlContent = await compileTemplateToHtml(template, data || {});

    // worker communication (server-only worker url and secret token)
    const workerUrl = process.env.WORKER_URL || process.env.NEXT_PUBLIC_WORKER_URL || "http://localhost:4000";
    const workerSecret = process.env.WORKER_SECRET_TOKEN;

    try {
      const workerResponse = await fetch(`${workerUrl}/generate-pdf`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(workerSecret ? { "x-worker-secret": workerSecret } : {}),
        },
        body: JSON.stringify({ htmlContent }),
      });

      if (!workerResponse.ok) {
        const errorText = await workerResponse.text();
        return NextResponse.json(
          { error: `Worker rendering failed: ${errorText}` },
          { status: 502 }
        );
      }

      const pdfBuffer = await workerResponse.arrayBuffer();

      return new NextResponse(pdfBuffer, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${encodeURIComponent(template.name || "document")}.pdf"`,
        },
      });
    } catch (workerErr: any) {
      console.error("worker connection error:", workerErr);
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
    return NextResponse.json(
      { error: "Internal compilation error", details: "Failed to compile document template." },
      { status: 500 }
    );
  }
}
