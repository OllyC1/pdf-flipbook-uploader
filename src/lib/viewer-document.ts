import { head } from "@vercel/blob";
import type { Metadata } from "next";
import { cache } from "react";
import { MAX_PDF_BYTES, PDF_CONTENT_TYPE, isAllowedPdfSource } from "@/lib/pdf-upload";

export type ViewerDocument = {
  source: string;
  filename: string;
  size: number;
  sizeLabel: string;
  uploadedLabel: string;
  downloadUrl: string;
  description: string;
};

export function normalizePdfFilename(value?: string): string {
  let decoded = value || "Document.pdf";
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep the original value when it is not valid URI-encoded text.
  }
  const leaf = decoded
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .split(/[\\/]/)
    .pop()
    ?.trim() || "Document.pdf";
  const base = leaf.replace(/\.pdf$/i, "").trim().replace(/[.\s]+$/, "") || "Document";
  return `${base.slice(0, 176)}.pdf`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const resolveViewerDocument = cache(async (source: string, requestedName?: string): Promise<ViewerDocument> => {
  if (!isAllowedPdfSource(source)) throw new Error("Invalid PDF source.");
  const metadata = await head(source);
  if (metadata.contentType !== PDF_CONTENT_TYPE || metadata.size <= 0 || metadata.size > MAX_PDF_BYTES) {
    throw new Error("The PDF is unavailable.");
  }
  const storedName = decodeURIComponent(metadata.pathname.split("/").pop() || "Document.pdf");
  const filename = normalizePdfFilename(requestedName || storedName);
  const sizeLabel = formatFileSize(metadata.size);
  const uploadedLabel = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/London",
  }).format(metadata.uploadedAt);
  return {
    source,
    filename,
    size: metadata.size,
    sizeLabel,
    uploadedLabel,
    downloadUrl: metadata.downloadUrl,
    description: `Open ${filename} as an interactive PDF flipbook. ${sizeLabel} PDF uploaded ${uploadedLabel}. Download available.`,
  };
});

export function metadataForViewer(document: ViewerDocument): Metadata {
  const title = `${document.filename} | PDF Flipbook`;
  return {
    title,
    description: document.description,
    applicationName: "PDF Flipbook",
    category: "document",
    openGraph: {
      type: "website",
      title,
      description: document.description,
      siteName: "PDF Flipbook",
    },
    twitter: {
      card: "summary",
      title,
      description: document.description,
    },
    other: {
      "document:file_name": document.filename,
      "document:file_size": String(document.size),
      "document:file_type": PDF_CONTENT_TYPE,
    },
    robots: { index: false, follow: false, noarchive: true },
  };
}
