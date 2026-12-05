import { NextResponse } from "next/server";
import { downloadChecklistExport } from "@/lib/export/service";
import { getPrisma } from "@/lib/foundations/db";
import { applySecurityHeaders } from "@/lib/foundations/headers";
import { errorResponse, getOrCreateRequestId } from "@/lib/foundations/http";
import { authenticateRequest } from "@/lib/identity/service";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ exportId: string }>;
}

export async function GET(request: Request, context: RouteContext): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  const db = getPrisma();
  try {
    const { exportId } = await context.params;
    const actor = await authenticateRequest(request, { db, requestId });
    const file = await downloadChecklistExport(actor, exportId, { db, requestId });

    const response = new NextResponse(new Uint8Array(file.bytes), {
      status: 200,
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Content-Length": String(file.bytes.byteLength),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "X-Export-Sha256": file.checksumSha256,
        "x-request-id": requestId,
      },
    });
    applySecurityHeaders(response.headers);
    return response;
  } catch (error) {
    return errorResponse(error, { requestId, event: "export.download.error" });
  }
}
