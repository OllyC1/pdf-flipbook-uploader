import type { Metadata } from "next";
import Link from "next/link";
import { FlipbookViewer } from "@/components/flipbook-viewer";
import { publicationFor } from "@/config/publication";
import { blobUrlForShareId } from "@/lib/pdf-upload";
import { metadataForViewer, normalizePdfFilename, resolveViewerDocument } from "@/lib/viewer-document";

type ViewerParams = Promise<{ id: string; filename: string }>;

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: ViewerParams }): Promise<Metadata> {
  const { id, filename } = await params;
  const normalizedName = normalizePdfFilename(filename);
  const source = blobUrlForShareId(id, process.env.BLOB_STORE_ID, normalizedName);
  if (!source) return { title: "PDF Flipbook", robots: { index: false, follow: false, noarchive: true } };
  try {
    return metadataForViewer(await resolveViewerDocument(source, normalizedName));
  } catch {
    return { title: "PDF Flipbook", robots: { index: false, follow: false, noarchive: true } };
  }
}

export default async function NamedViewerPage({ params }: { params: ViewerParams }) {
  const { id, filename } = await params;
  const normalizedName = normalizePdfFilename(filename);
  const source = blobUrlForShareId(id, process.env.BLOB_STORE_ID, normalizedName);
  if (!source) return <InvalidViewer />;

  const document = await resolveViewerDocument(source, normalizedName).catch(() => null);
  if (!document) return <InvalidViewer />;
  return <FlipbookViewer config={publicationFor(
      document.source,
      document.filename,
      `${document.sizeLabel} PDF | Uploaded ${document.uploadedLabel}`,
      document.description,
      document.downloadUrl,
    )} />;
}

function InvalidViewer() {
  return (
    <main className="invalid-shell">
      <section className="invalid-panel">
        <h1>This flipbook link is invalid.</h1>
        <p>Upload the PDF again to create a new shareable URL.</p>
        <Link href="/">Upload a PDF</Link>
      </section>
    </main>
  );
}
