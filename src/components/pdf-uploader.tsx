"use client";

import { upload } from "@vercel/blob/client";
import { useState, type FormEvent } from "react";
import { MAX_PDF_BYTES, PDF_CONTENT_TYPE, createShareId, hasPdfSignature, sanitizePdfName, shareIdFromBlobUrl } from "@/lib/pdf-upload";

type UploadResult = { viewerUrl: string; filename: string };

async function validateLocalPdf(file: File): Promise<string | null> {
  if (!file.name.toLowerCase().endsWith(".pdf")) return "Choose a file ending in .pdf.";
  if (file.type && file.type !== PDF_CONTENT_TYPE) return "Only PDF files are accepted.";
  if (file.size === 0) return "The selected PDF is empty.";
  if (file.size > MAX_PDF_BYTES) return "The PDF must be 50 MB or smaller.";
  const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  return hasPdfSignature(header) ? null : "The selected file is not a valid PDF.";
}

export function PdfUploader() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<UploadResult | null>(null);
  const [copied, setCopied] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFile) return;
    const localError = await validateLocalPdf(selectedFile);
    if (localError) {
      setError(localError);
      return;
    }

    try {
      setUploading(true);
      setError("");
      setProgress(0);
      const shareId = createShareId();
      const pathname = `uploads/${shareId}/${sanitizePdfName(selectedFile.name)}.pdf`;
      const blob = await upload(pathname, selectedFile, {
        access: "public",
        contentType: PDF_CONTENT_TYPE,
        handleUploadUrl: "/api/upload",
        multipart: selectedFile.size > 10 * 1024 * 1024,
        onUploadProgress: ({ percentage }) => setProgress(Math.round(percentage)),
      });

      const validationResponse = await fetch("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: blob.url }),
      });
      const validation = await validationResponse.json() as { valid?: boolean; error?: string };
      if (!validationResponse.ok || !validation.valid) {
        throw new Error(validation.error || "The uploaded file could not be verified as a PDF.");
      }

      const returnedShareId = shareIdFromBlobUrl(blob.url);
      if (!returnedShareId || returnedShareId !== shareId) throw new Error("The upload did not return a shareable ID.");
      const viewer = new URL(`/v/${shareId}/${encodeURIComponent(selectedFile.name)}`, window.location.origin);
      setResult({ viewerUrl: viewer.toString(), filename: selectedFile.name });
      setProgress(100);
    } catch (uploadError) {
      setProgress(0);
      setError(uploadError instanceof Error ? uploadError.message : "The upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const reset = () => {
    setSelectedFile(null);
    setProgress(0);
    setResult(null);
    setCopied(false);
    setError("");
  };

  const copyUrl = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.viewerUrl);
      setCopied(true);
    } catch {
      setError("Select the URL and copy it manually.");
    }
  };

  return (
    <main className="upload-shell">
      <section className="upload-panel" aria-labelledby="upload-title">
        <header className="upload-header">
          <p className="eyebrow">Public PDF flipbook</p>
          <h1 id="upload-title">Upload a PDF. Get a shareable URL.</h1>
          <p>Anyone with the generated link can open the original PDF as a simple flipbook. No sign-in is required.</p>
        </header>

        {!result ? (
          <form className="upload-form" onSubmit={onSubmit}>
            <label className="file-picker" htmlFor="pdf-file">
              <span>{selectedFile ? selectedFile.name : "Choose a PDF"}</span>
              <small>PDF only · maximum 50 MB</small>
            </label>
            <input
              id="pdf-file"
              name="file"
              type="file"
              accept="application/pdf,.pdf"
              disabled={uploading}
              onChange={(event) => {
                setSelectedFile(event.target.files?.[0] || null);
                setError("");
              }}
              required
            />
            {uploading ? (
              <div className="progress-block" aria-live="polite">
                <div className="progress-row"><span>Uploading and verifying…</span><strong>{progress}%</strong></div>
                <progress value={progress} max={100} />
              </div>
            ) : null}
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            <button className="primary-button" type="submit" disabled={!selectedFile || uploading}>
              {uploading ? "Creating flipbook…" : "Create flipbook URL"}
            </button>
          </form>
        ) : (
          <section className="upload-result" aria-live="polite">
            <p className="success-label">Flipbook ready</p>
            <h2>{result.filename}</h2>
            <label htmlFor="viewer-url">Shareable URL</label>
            <input id="viewer-url" className="result-url" value={result.viewerUrl} readOnly onFocus={(event) => event.currentTarget.select()} />
            <div className="result-actions">
              <a className="primary-button open-link" href={result.viewerUrl}>Open flipbook</a>
              <button className="secondary-button" type="button" onClick={copyUrl}>{copied ? "Copied" : "Copy URL"}</button>
            </div>
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            <button className="text-button" type="button" onClick={reset}>Upload another PDF</button>
          </section>
        )}
      </section>
    </main>
  );
}
