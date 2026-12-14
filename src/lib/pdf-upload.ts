export const MAX_PDF_BYTES = 50 * 1024 * 1024;
export const PDF_CONTENT_TYPE = "application/pdf";

export function sanitizePdfName(filename: string): string {
  const withoutExtension = filename.replace(/\.pdf$/i, "");
  const normalized = withoutExtension
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return normalized || "document";
}

export function isAllowedUploadPath(pathname: string): boolean {
  return /^uploads\/[A-Za-z0-9_-]{22}(?:\/[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?\.pdf|\.pdf)$/.test(pathname);
}

export function isAllowedPdfSource(source: string): boolean {
  try {
    const url = new URL(source);
    return url.protocol === "https:"
      && url.hostname.endsWith(".public.blob.vercel-storage.com")
      && url.pathname.toLowerCase().endsWith(".pdf");
  } catch {
    return false;
  }
}

const SHARE_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export function isShareId(id: string): boolean {
  return SHARE_ID_PATTERN.test(id);
}

export function createShareId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function shareIdFromBlobUrl(source: string): string | null {
  const match = /\/uploads\/([A-Za-z0-9_-]{22})(?:\/[^/]+)?\.pdf$/.exec(new URL(source).pathname);
  return match ? match[1] : null;
}

export function blobUrlForShareId(id: string, storeId: string | undefined, filename?: string): string | null {
  if (!isShareId(id) || !storeId) return null;
  const host = storeId.replace(/^store_/i, "").toLowerCase();
  if (!/^[a-z0-9]+$/.test(host)) return null;
  const pathname = filename ? `${id}/${sanitizePdfName(filename)}.pdf` : `${id}.pdf`;
  return `https://${host}.public.blob.vercel-storage.com/uploads/${pathname}`;
}

export function hasPdfSignature(bytes: Uint8Array): boolean {
  return bytes.length >= 5
    && bytes[0] === 0x25
    && bytes[1] === 0x50
    && bytes[2] === 0x44
    && bytes[3] === 0x46
    && bytes[4] === 0x2d;
}
