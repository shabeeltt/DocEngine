import { connection } from "next/server";

// tells the console whether the pdf worker answers. the worker address stays on the server.
// calling it also wakes a sleeping worker, so it is warm by the time someone makes a pdf
export async function GET() {
  // always run on request, never prerendered or cached
  await connection();

  const workerUrl = process.env.WORKER_URL || "http://localhost:4000";
  const noStore = { headers: { "Cache-Control": "no-store" } };

  try {
    const response = await fetch(`${workerUrl}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const body = await response.json().catch(() => ({}));
    // "unconfigured" means the worker runs but has no secret, so it cannot make pdfs
    return Response.json({ online: response.ok && body.status === "online" }, noStore);
  } catch {
    return Response.json({ online: false }, noStore);
  }
}
