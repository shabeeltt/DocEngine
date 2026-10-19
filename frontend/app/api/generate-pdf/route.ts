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

    // verify bearer api key if provided
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      const rawKey = authHeader.replace(/^bearer\s+/i, "").trim();
      if (rawKey.startsWith("doc_live_")) {
        const keyHash = await hashApiKey(rawKey);
        const supabase = await createClient();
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
    }

    const body = await req.json();
    let { template, data } = body as {
      template: any;
      data: Record<string, any>;
    };

    if (!template) {
      return NextResponse.json({ error: "template is required" }, { status: 400 });
    }

    // if template only contains id, resolve from database
    if (template.id && (!template.sections || !Array.isArray(template.sections))) {
      const supabase = await createClient();
      const { data: tplRecord, error: tplErr } = await supabase
        .from("templates")
        .select("*")
        .eq("id", template.id)
        .single();

      if (tplErr || !tplRecord) {
        return NextResponse.json({ error: "Template not found" }, { status: 404 });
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

    const workerUrl = process.env.NEXT_PUBLIC_WORKER_URL || "http://localhost:4000";

    try {
      const workerResponse = await fetch(`${workerUrl}/generate-pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
      return NextResponse.json(
        {
          error: "Could not connect to PDF Worker service.",
          details: `Make sure the worker is running on ${workerUrl} (run 'npm run dev' inside the worker directory).`,
        },
        { status: 503 }
      );
    }
  } catch (err: any) {
    return NextResponse.json(
      { error: "Internal compilation error", details: err.message },
      { status: 500 }
    );
  }
}
