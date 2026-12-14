import type { Metadata } from "next";
import Link from "next/link";
import { FlipbookViewer } from "@/components/flipbook-viewer";
import { publicationFor } from "@/config/publication";
import { blobUrlForShareId } from "@/lib/pdf-upload";
import { metadataForViewer, resolveViewerDocument } from "@/lib/viewer-document";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const source = blobUrlForShareId(id, process.env.BLOB_STORE_ID);
  if (!source) return { title: "PDF Flipbook", robots: { index: false, follow: false, noarchive: true } };
  try {
    return metadataForViewer(await resolveViewerDocument(source, "PDF Document.pdf"));
  } catch {
    return { title: "PDF Flipbook", robots: { index: false, follow: false, noarchive: true } };
  }
}

export default async function ShortViewerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const source = blobUrlForShareId(id, process.env.BLOB_STORE_ID);
  if (!source) {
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

  const document = await resolveViewerDocument(source, "PDF Document.pdf").catch(() => null);
  if (!document) {
    return (
      <main className="invalid-shell">
        <section className="invalid-panel">
          <h1>This PDF is unavailable.</h1>
          <p>Upload the PDF again to create a new shareable URL.</p>
          <Link href="/">Upload a PDF</Link>
        </section>
      </main>
    );
  }
  return <FlipbookViewer config={publicationFor(
      document.source,
      document.filename,
      `${document.sizeLabel} PDF | Uploaded ${document.uploadedLabel}`,
      document.description,
      document.downloadUrl,
    )} />;
}
