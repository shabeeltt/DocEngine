import { NextRequest, NextResponse } from "next/server";
import { compileTemplateToHtml } from "../../utils/templateCompiler";
import { TemplateModel } from "../../utils/templateTypes";

// endpoint to compile template and request pdf rendering from worker
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { template, data } = body as {
      template: TemplateModel;
      data: Record<string, any>;
    };

    if (!template) {
      return NextResponse.json({ error: "template is required" }, { status: 400 });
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
