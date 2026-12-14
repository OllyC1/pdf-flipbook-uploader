import { del } from "@vercel/blob";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { MAX_PDF_BYTES, PDF_CONTENT_TYPE, hasPdfSignature, isAllowedUploadPath } from "@/lib/pdf-upload";

export const runtime = "nodejs";

type RateBucket = { count: number; resetAt: number };
const rateBuckets = new Map<string, RateBucket>();

function checkRateLimit(request: Request): void {
  const now = Date.now();
  const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return;
  }
  if (bucket.count >= 10) throw new Error("Too many upload attempts. Please wait ten minutes and try again.");
  bucket.count += 1;
}

async function hasStoredPdfSignature(url: string): Promise<boolean> {
  const response = await fetch(url, { headers: { Range: "bytes=0-4" }, cache: "no-store" });
  if (!response.ok) return false;
  return hasPdfSignature(new Uint8Array(await response.arrayBuffer()));
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = await request.json() as HandleUploadBody;
    const response = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        checkRateLimit(request);
        if (!isAllowedUploadPath(pathname)) throw new Error("Invalid PDF upload path.");
        return {
          allowedContentTypes: [PDF_CONTENT_TYPE],
          maximumSizeInBytes: MAX_PDF_BYTES,
          validUntil: Date.now() + 10 * 60 * 1000,
          addRandomSuffix: false,
          allowOverwrite: false,
          cacheControlMaxAge: 30 * 24 * 60 * 60,
        };
      },
      onUploadCompleted: async ({ blob }) => {
        if (blob.contentType !== PDF_CONTENT_TYPE || !(await hasStoredPdfSignature(blob.url))) {
          await del(blob.url);
        }
      },
    });

    return NextResponse.json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload authorization failed.";
    const status = message.startsWith("Too many upload attempts") ? 429 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
