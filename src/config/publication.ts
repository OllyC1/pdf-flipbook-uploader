export type PublicationConfig = {
  pdfSource: string;
  filename: string;
  fileMetadata: string;
  shareDescription: string;
  downloadUrl: string;
  pageTurnDuration: number;
  initialPage: number;
};

export function publicationFor(
  pdfSource: string,
  filename = "Document.pdf",
  fileMetadata = "PDF document",
  shareDescription = "Open this document as an interactive PDF flipbook.",
  downloadUrl = pdfSource,
): PublicationConfig {
  return { pdfSource, filename, fileMetadata, shareDescription, downloadUrl, pageTurnDuration: 680, initialPage: 1 };
}
