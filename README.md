# Public PDF Flipbook Uploader

A standalone Next.js application that accepts PDF uploads and returns a shareable public URL. The viewer renders the original PDF pages with PDF.js and supplies simple left/right page turns through react-pageflip.

## User flow

1. Open the public upload page; no account or sign-in is required.
2. Choose a PDF up to 50 MB.
3. The browser validates the PDF signature, uploads directly to a dedicated public Vercel Blob store, and asks the server to verify the stored object.
4. Copy or open the generated `/v/{id}/{filename}` URL.

Each viewer URL preserves the original display filename and publishes document title, file size, upload date, Open Graph, and Twitter Card metadata for sharing. The viewer includes Share and Download PDF actions. The download is the original PDF file; the page-flip interaction belongs to the web viewer URL.

Viewer URLs also preserve page-number hash links. Desktop uses a two-page spread; mobile uses one page. One-finger horizontal swipes turn pages, while two-finger gestures are reserved for native pinch zoom.

## Safety controls

- PDF filename, MIME type, size, and `%PDF-` signature validation
- Server-issued upload URLs expire after ten minutes
- Unique object names, overwrite prevention, and a 50 MB server-enforced limit
- Lightweight per-instance throttling for token requests
- Public files are intentionally accessible to anyone with their URLs
- Search-engine indexing is disabled for application pages

Because uploads are intentionally anonymous, storage usage and traffic should be monitored in Vercel. Platform-level WAF rate limiting can be added if usage grows.

## Local development

```powershell
npm install
vercel link
vercel blob create-store pdf-flipbook-files --access public --yes
vercel env pull
npm run dev
```

The Blob connection supplies `BLOB_READ_WRITE_TOKEN` to the server. Short-lived, restricted client tokens are generated for direct browser uploads; the read-write token never reaches the browser. Do not commit `.env.local` or `.vercel`.

## Checks

```powershell
npm run lint
npm run typecheck
npm test
npm run build
```

Browser QA is in `qa/runtime-check.mjs`. It uploads two PDFs, verifies distinct URLs, filenames, sharing metadata, download links, and page rendering, rejects invalid PDF content, and tests pinch-versus-swipe behavior.

## Deployment

The Vercel project and Blob store are dedicated to this application and have no Git integration. Anonymous access must be verified after deployment. Do not deploy to production without explicit approval.
