import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_PDF_BYTES,
  blobUrlForShareId,
  createShareId,
  shareIdFromBlobUrl,
  hasPdfSignature,
  isAllowedPdfSource,
  isAllowedUploadPath,
  sanitizePdfName,
} from "../src/lib/pdf-upload.ts";

test("sanitizes PDF filenames for storage", () => {
  assert.equal(sanitizePdfName("Nimasa strategic plan. .pdf"), "nimasa-strategic-plan");
  assert.equal(sanitizePdfName("Résumé 2027.PDF"), "resume-2027");
});

test("accepts only bounded PDF upload paths", () => {
  assert.equal(isAllowedUploadPath(`uploads/${createShareId()}.pdf`), true);
  assert.equal(isAllowedUploadPath(`uploads/${createShareId()}/nimasa-strategic-plan.pdf`), true);
  assert.equal(isAllowedUploadPath("uploads/123e4567-document.pdf"), false);
  const id = createShareId();
  assert.equal(id.length, 22);
  const url = blobUrlForShareId(id, "store_pikIQxMm5jrtRNqN");
  assert.equal(url, `https://pikiqxmm5jrtrnqn.public.blob.vercel-storage.com/uploads/${id}.pdf`);
  assert.equal(shareIdFromBlobUrl(url!), id);
  const namedUrl = blobUrlForShareId(id, "store_pikIQxMm5jrtRNqN", "Nimasa strategic plan. .pdf");
  assert.equal(namedUrl, `https://pikiqxmm5jrtrnqn.public.blob.vercel-storage.com/uploads/${id}/nimasa-strategic-plan.pdf`);
  assert.equal(shareIdFromBlobUrl(namedUrl!), id);
  assert.equal(blobUrlForShareId("../x", "store_abc"), null);
  assert.equal(isAllowedUploadPath("uploads/../../document.pdf"), false);
  assert.equal(isAllowedUploadPath("documents/file.exe"), false);
});

test("accepts only public Vercel Blob PDF sources", () => {
  assert.equal(isAllowedPdfSource("https://abc.public.blob.vercel-storage.com/uploads/file.pdf"), true);
  assert.equal(isAllowedPdfSource("http://abc.public.blob.vercel-storage.com/uploads/file.pdf"), false);
  assert.equal(isAllowedPdfSource("https://example.com/file.pdf"), false);
});

test("detects the PDF file signature", () => {
  assert.equal(hasPdfSignature(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])), true);
  assert.equal(hasPdfSignature(new TextEncoder().encode("hello")), false);
  assert.equal(MAX_PDF_BYTES, 50 * 1024 * 1024);
});
