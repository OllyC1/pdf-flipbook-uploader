import type { Metadata } from "next";
import Link from "next/link";
import { FlipbookViewer } from "@/components/flipbook-viewer";
import { publicationFor } from "@/config/publication";
import { isAllowedPdfSource } from "@/lib/pdf-upload";
import { metadataForViewer, resolveViewerDocument } from "@/lib/viewer-document";

type ViewerSearchParams = Promise<{ src?: string | string[]; name?: string | string[] }>;

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: { searchParams: ViewerSearchParams }): Promise<Metadata> {
  const query = await searchParams;
  const source = typeof query.src === "string" ? query.src : "";
  const name = typeof query.name === "string" ? query.name : undefined;
  try {
    return metadataForViewer(await resolveViewerDocument(source, name));
  } catch {
    return { title: "PDF Flipbook", robots: { index: false, follow: false, noarchive: true } };
  }
}

export default async function ViewerPage({ searchParams }: { searchParams: ViewerSearchParams }) {
  const query = await searchParams;
  const source = typeof query.src === "string" ? query.src : "";
  if (!isAllowedPdfSource(source)) {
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

  const document = await resolveViewerDocument(
    source,
    typeof query.name === "string" ? query.name : undefined,
  ).catch(() => null);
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
