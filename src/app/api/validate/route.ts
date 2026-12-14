import { del, head } from "@vercel/blob";
import { NextResponse } from "next/server";
import { MAX_PDF_BYTES, PDF_CONTENT_TYPE, hasPdfSignature, isAllowedPdfSource } from "@/lib/pdf-upload";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = await request.json() as { url?: unknown };
    if (typeof body.url !== "string" || !isAllowedPdfSource(body.url)) {
      throw new Error("Invalid PDF storage URL.");
    }

    const metadata = await head(body.url);
    const discard = async () => {
      if (new URL(body.url as string).pathname.startsWith("/uploads/")) await del(body.url as string).catch(() => undefined);
    };
    if (metadata.contentType !== PDF_CONTENT_TYPE || metadata.size <= 0 || metadata.size > MAX_PDF_BYTES) {
      await discard();
      throw new Error("The uploaded object is not an accepted PDF.");
    }

    const response = await fetch(body.url, { headers: { Range: "bytes=0-4" }, cache: "no-store" });
    if (!response.ok || !hasPdfSignature(new Uint8Array(await response.arrayBuffer()))) {
      await discard();
      throw new Error("The uploaded file is not a valid PDF.");
    }

    return NextResponse.json({ valid: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "PDF validation failed.";
    return NextResponse.json({ valid: false, error: message }, { status: 400 });
  }
}
