import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { ChevronLeft, ChevronRight, LoaderCircle, Minus, Plus } from "lucide-react";

type Props = { data: Uint8Array; fileName: string };

export function PdfScore({ data, fileName }: Props) {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState("");
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    let loadingTask: ReturnType<typeof import("pdfjs-dist")["getDocument"]> | null = null;
    setDocument(null);
    setError("");
    setRendering(true);
    async function load() {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        loadingTask = pdfjs.getDocument({ data: data.slice(), wasmUrl: `${import.meta.env.BASE_URL}pdfjs-wasm/` });
        const loaded = await loadingTask.promise;
        if (!active) { await loadingTask.destroy(); return; }
        setDocument(loaded);
        setPageNumber(1);
      } catch {
        if (active) {
          setError("无法在微信或当前浏览器中解析这份 PDF。请尝试下载后用 PDF 阅读器打开。");
          setRendering(false);
        }
      }
    }
    void load();
    return () => {
      active = false;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [data]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => setAvailableWidth(Math.max(0, Math.floor(stage.clientWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!document || !canvasRef.current || availableWidth < 40) return;
    let active = true;
    let task: RenderTask | null = null;
    setRendering(true);
    setError("");
    async function render() {
      try {
        const page = await document!.getPage(pageNumber);
        if (!active || !canvasRef.current) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (availableWidth / base.width) * zoom });
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Canvas unavailable");
        task = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
        });
        await task.promise;
        if (active) setRendering(false);
      } catch (reason) {
        if (!active || (reason instanceof Error && reason.name === "RenderingCancelledException")) return;
        setError("这一页暂时无法显示，请重试或下载原文件。");
        setRendering(false);
      }
    }
    void render();
    return () => { active = false; task?.cancel(); };
  }, [document, pageNumber, zoom, availableWidth]);

  const pageCount = document?.numPages ?? 0;
  return (
    <div className="pdf-score">
      <div className="pdf-controls" aria-label="PDF 阅读控制">
        <div className="pdf-page-controls">
          <button className="icon-button" onClick={() => setPageNumber((page) => Math.max(1, page - 1))} disabled={!document || rendering || pageNumber <= 1} aria-label="上一页"><ChevronLeft size={19} /></button>
          <span>{pageCount ? `${pageNumber} / ${pageCount} 页` : "正在读取"}</span>
          <button className="icon-button" onClick={() => setPageNumber((page) => Math.min(pageCount, page + 1))} disabled={!document || rendering || pageNumber >= pageCount} aria-label="下一页"><ChevronRight size={19} /></button>
        </div>
        <div className="reader-zoom" aria-label="乐谱缩放">
          <button className="icon-button" onClick={() => setZoom((value) => Math.max(0.6, value - 0.1))} disabled={!document || zoom <= 0.6} aria-label="缩小乐谱"><Minus size={18} /></button>
          <span>{Math.round(zoom * 100)}%</span>
          <button className="icon-button" onClick={() => setZoom((value) => Math.min(2, value + 0.1))} disabled={!document || zoom >= 2} aria-label="放大乐谱"><Plus size={18} /></button>
        </div>
      </div>
      {error && <p className="reader-error" role="alert">{error}</p>}
      <div className="pdf-stage" ref={stageRef}>
        {rendering && !error && <div className="reader-status"><LoaderCircle className="spin" size={22} />正在绘制乐谱…</div>}
        <canvas ref={canvasRef} className="pdf-page-canvas" aria-label={`${fileName}，第 ${pageNumber} 页`} />
      </div>
    </div>
  );
}
