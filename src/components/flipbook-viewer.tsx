"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { PublicationConfig } from "@/config/publication";
import { clampPage, hashForPage, pageFromHash } from "@/lib/page-navigation";
import { PdfPage } from "./pdf-page";

const HTMLFlipBook = dynamic(() => import("react-pageflip"), { ssr: false });

type FlipRef = {
  pageFlip: () => {
    flip: (page: number, corner?: string) => void;
    turnToPage: (page: number) => void;
  };
};
type Uint8ArrayWithToHex = Uint8Array & { toHex?: () => string };

export function FlipbookViewer({ config }: { config: PublicationConfig }) {
  const flipRef = useRef<FlipRef | null>(null);
  const touchGesture = useRef({ startX: 0, startY: 0, pinching: false });
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(config.initialPage);
  const [pageInput, setPageInput] = useState(String(config.initialPage));
  const [aspectRatio, setAspectRatio] = useState(0.707);
  const [mobile, setMobile] = useState(false);
  const [error, setError] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const totalPages = pdf?.numPages ?? 0;

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const prototype = Uint8Array.prototype as Uint8ArrayWithToHex;
        if (!prototype.toHex) {
          prototype.toHex = function toHex() {
            return Array.from(this, (byte) => byte.toString(16).padStart(2, "0")).join("");
          };
        }
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const document = await pdfjs.getDocument(config.pdfSource).promise;
        if (!active) return;
        const first = await document.getPage(1);
        const viewport = first.getViewport({ scale: 1 });
        const initial = pageFromHash(window.location.hash, document.numPages, config.initialPage);
        setAspectRatio(viewport.width / viewport.height);
        setPdf(document);
        setPage(initial);
        setPageInput(String(initial));
      } catch (loadError) {
        console.error("PDF load failed", loadError);
        if (active) setError("The PDF could not be opened.");
      }
    };
    void load();
    return () => { active = false; };
  }, [config.initialPage, config.pdfSource]);

  useEffect(() => {
    const resize = () => setMobile(window.matchMedia("(max-width: 760px)").matches);
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const goTo = useCallback((requested: number, history: "push" | "replace" = "push") => {
    if (!totalPages) return;
    const next = clampPage(requested, totalPages);
    const book = flipRef.current?.pageFlip();
    if (Math.abs(next - page) > 2) book?.turnToPage(next - 1);
    else book?.flip(next - 1, next >= page ? "top" : "bottom");
    setPage(next);
    setPageInput(String(next));
    const hash = hashForPage(next);
    if (window.location.hash !== hash) window.history[history === "push" ? "pushState" : "replaceState"]({ page: next }, "", hash);
  }, [page, totalPages]);

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length > 1) {
      touchGesture.current.pinching = true;
      return;
    }
    const touch = event.touches[0];
    touchGesture.current = { startX: touch.clientX, startY: touch.clientY, pinching: false };
  };

  const onTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length > 1) touchGesture.current.pinching = true;
  };

  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const gesture = touchGesture.current;
    if (gesture.pinching) {
      if (event.touches.length === 0) gesture.pinching = false;
      return;
    }
    const touch = event.changedTouches[0];
    if (!touch || event.touches.length > 0) return;
    const deltaX = touch.clientX - gesture.startX;
    const deltaY = touch.clientY - gesture.startY;
    if (Math.abs(deltaX) >= 55 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      goTo(page + (deltaX < 0 ? 1 : -1));
    }
  };

  const onTouchCancel = () => {
    touchGesture.current.pinching = false;
  };

  useEffect(() => {
    const onHistory = () => goTo(pageFromHash(window.location.hash, totalPages, 1), "replace");
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "ArrowRight") goTo(page + 1);
      if (event.key === "ArrowLeft") goTo(page - 1);
    };
    window.addEventListener("popstate", onHistory);
    window.addEventListener("hashchange", onHistory);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onHistory);
      window.removeEventListener("hashchange", onHistory);
      window.removeEventListener("keydown", onKey);
    };
  }, [goTo, page, totalPages]);

  const pages = useMemo(() => Array.from({ length: totalPages }, (_, index) => index + 1), [totalPages]);
  const width = 720;
  const height = Math.round(width / aspectRatio);

  const share = async () => {
    const data = { title: config.filename, text: config.shareDescription, url: window.location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(window.location.href);
        setShareStatus("Link copied");
        window.setTimeout(() => setShareStatus(""), 1800);
      }
    } catch (shareError) {
      if ((shareError as Error).name !== "AbortError") setShareStatus("Could not share");
    }
  };

  if (error) return <main className="viewer-shell"><div className="status"><p>{error}</p><button onClick={() => location.reload()}>Try again</button></div></main>;

  return (
    <main className="viewer-shell">
      <header className="viewer-toolbar">
        <div className="document-details">
          <strong className="document-name" title={config.filename}>{config.filename}</strong>
          <span>{config.fileMetadata}</span>
        </div>
        <div className="viewer-actions">
          <button type="button" onClick={share}>{shareStatus || "Share"}</button>
          <a href={config.downloadUrl} download={config.filename}>Download PDF</a>
        </div>
      </header>
      {!pdf ? <div className="status" role="status">Loading PDF…</div> : (
        <>
          <div
            className="book-viewport"
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onTouchCancel={onTouchCancel}
          >
            <button className="nav-button previous" onClick={() => goTo(page - 1)} disabled={page <= 1} aria-label="Previous page">‹</button>
            <HTMLFlipBook
              ref={flipRef as never}
              width={width}
              height={height}
              size="stretch"
              minWidth={280}
              maxWidth={width}
              minHeight={Math.round(280 / aspectRatio)}
              maxHeight={height}
              showCover
              mobileScrollSupport
              usePortrait={mobile}
              flippingTime={config.pageTurnDuration}
              maxShadowOpacity={0.45}
              drawShadow
              showPageCorners
              autoSize
              startPage={page - 1}
              onFlip={(event: { data: number }) => {
                const current = event.data + 1;
                setPage(current);
                setPageInput(String(current));
                const hash = hashForPage(current);
                if (window.location.hash !== hash) window.history.pushState({ page: current }, "", hash);
              }}
              className="flipbook"
              style={{}}
              startZIndex={0}
              clickEventForward
              useMouseEvents={!mobile}
              swipeDistance={24}
              disableFlipByClick={false}
            >
              {pages.map((pageNumber) => <PdfPage key={pageNumber} pdf={pdf} pageNumber={pageNumber} activePage={page} aspectRatio={aspectRatio} />)}
            </HTMLFlipBook>
            <button className="nav-button next" onClick={() => goTo(page + 1)} disabled={page >= totalPages} aria-label="Next page">›</button>
          </div>
          <form className="page-control" onSubmit={(event) => { event.preventDefault(); goTo(Number(pageInput)); }}>
            <input aria-label="Page number" inputMode="numeric" value={pageInput} onChange={(event) => setPageInput(event.target.value.replace(/\D/g, ""))} onBlur={() => setPageInput(String(page))} />
            <span>/ {totalPages}</span>
          </form>
        </>
      )}
    </main>
  );
}
