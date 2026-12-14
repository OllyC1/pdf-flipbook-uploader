"use client";

import { forwardRef, memo, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

type Props = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  activePage: number;
  aspectRatio: number;
};

const PdfPageInner = forwardRef<HTMLDivElement, Props>(function PdfPage(
  { pdf, pageNumber, activePage, aspectRatio },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"idle" | "rendering" | "ready" | "error">("idle");
  const shouldRender = Math.abs(pageNumber - activePage) <= 4 || pageNumber <= 2;

  useEffect(() => {
    if (!shouldRender || !canvasRef.current || state === "ready") return;
    let cancelled = false;
    let renderTask: ReturnType<Awaited<ReturnType<typeof pdf.getPage>>["render"]> | undefined;

    const render = async () => {
      setState("rendering");
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const cssWidth = Math.min(920, Math.max(520, window.innerWidth * 0.48));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const scale = (cssWidth / baseViewport.width) * dpr;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const canvasContext = canvas.getContext("2d");
        if (!canvasContext) throw new Error("Canvas is unavailable");
        renderTask = page.render({ canvasContext, viewport });
        await renderTask.promise;
        if (!cancelled) setState("ready");
      } catch (error) {
        if (!cancelled && (error as Error).name !== "RenderingCancelledException") setState("error");
      }
    };

    void render();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdf, pageNumber, shouldRender, state]);

  return (
    <div ref={ref} className="pdf-page" data-density="soft" style={{ aspectRatio }} aria-label={`Page ${pageNumber}`}>
      <div className="page-surface">
        {state !== "ready" && (
          <div className="page-placeholder" aria-live="polite">
            {state === "error" ? "Page could not be rendered" : <span className="mini-loader" />}
          </div>
        )}
        <canvas ref={canvasRef} className={state === "ready" ? "is-ready" : ""} />
      </div>
    </div>
  );
});

export const PdfPage = memo(PdfPageInner);
