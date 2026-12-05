import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Point, Stroke, Tool } from "./types";

type Props = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  tool: Tool;
  color: string;
  penSize: number;
  annotating: boolean;
  strokes: Stroke[];
  onStroke: (page: number, stroke: Stroke) => void;
  lazy?: boolean;
  showPageNumber?: boolean;
};

function drawStroke(context: CanvasRenderingContext2D, stroke: Stroke, width: number, height: number) {
  if (!stroke.points.length) return;
  context.save();
  context.globalCompositeOperation = stroke.tool === "eraser" ? "destination-out" : "source-over";
  context.globalAlpha = stroke.tool === "highlighter" ? 0.25 : stroke.tool === "pencil" ? 0.62 : 0.96;
  context.strokeStyle = stroke.color;
  context.fillStyle = stroke.color;
  context.lineCap = stroke.tool === "highlighter" ? "butt" : "round";
  context.lineJoin = "round";
  const points = stroke.points.map((point) => ({ ...point, x: point.x * width, y: point.y * height }));
  const lineWidth = Math.max(1, stroke.size * width);
  if (points.length === 1) {
    context.beginPath();
    context.arc(points[0].x, points[0].y, lineWidth / 2, 0, Math.PI * 2);
    context.fill();
    context.restore();
    return;
  }
  if (stroke.tool === "fountain") {
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const point = points[index];
      context.beginPath();
      context.lineWidth = lineWidth * (0.7 + point.pressure * 0.65);
      context.moveTo(previous.x, previous.y);
      context.lineTo(point.x, point.y);
      context.stroke();
    }
  } else {
    context.beginPath();
    context.lineWidth = lineWidth * (stroke.tool === "highlighter" ? 1.8 : stroke.tool === "eraser" ? 2.6 : 1);
    context.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) context.lineTo(points[index].x, points[index].y);
    context.stroke();
  }
  context.restore();
}

export function PdfPage({ pdf, pageNumber, width, tool, color, penSize, annotating, strokes, onStroke, lazy = false, showPageNumber = true }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const currentStroke = useRef<Stroke | null>(null);
  const [visible, setVisible] = useState(!lazy);
  const [aspect, setAspect] = useState(1.414);
  const [error, setError] = useState("");
  const height = Math.round(width * aspect);

  useEffect(() => {
    if (!lazy || visible || !rootRef.current) return;
    const root = rootRef.current;
    const scroller = root.closest(".stage-scroll");
    const reveal = () => {
      const rect = root.getBoundingClientRect();
      if (rect.top < window.innerHeight + 700 && rect.bottom > -700) setVisible(true);
    };
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setVisible(true);
    }, { rootMargin: "700px 0px" });
    observer.observe(root);
    scroller?.addEventListener("scroll", reveal, { passive: true });
    window.addEventListener("resize", reveal);
    reveal();
    return () => {
      observer.disconnect();
      scroller?.removeEventListener("scroll", reveal);
      window.removeEventListener("resize", reveal);
    };
  }, [lazy, visible]);

  useEffect(() => {
    if (!visible || !pdfCanvasRef.current) return;
    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;
    setError("");
    void pdf.getPage(pageNumber).then((page) => {
      if (cancelled || !pdfCanvasRef.current) return;
      const base = page.getViewport({ scale: 1 });
      const scale = width / base.width;
      setAspect(base.height / base.width);
      const viewport = page.getViewport({ scale: scale * Math.min(window.devicePixelRatio || 1, 2) });
      const canvas = pdfCanvasRef.current;
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("当前浏览器无法创建 PDF 画布。");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const task = page.render({ canvasContext: context, viewport, canvas });
      renderTask = task;
      return task.promise;
    }).catch((reason: unknown) => {
      if (!cancelled && !String(reason).includes("RenderingCancelledException")) {
        setError(reason instanceof Error ? reason.message : "这一页暂时无法显示。");
      }
    });
    return () => { cancelled = true; renderTask?.cancel(); };
  }, [pdf, pageNumber, visible, width]);

  useEffect(() => {
    const canvas = inkCanvasRef.current;
    if (!canvas || !visible) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const context = canvas.getContext("2d");
    if (!context) return;
    const allStrokes = currentStroke.current ? [...strokes, currentStroke.current] : strokes;
    allStrokes.forEach((stroke) => drawStroke(context, stroke, canvas.width, canvas.height));
  }, [strokes, width, height, visible]);

  function pointFrom(event: React.PointerEvent<HTMLCanvasElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
      pressure: event.pressure || 0.5,
    };
  }

  function redraw() {
    const canvas = inkCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const allStrokes = currentStroke.current ? [...strokes, currentStroke.current] : strokes;
    allStrokes.forEach((stroke) => drawStroke(context, stroke, canvas.width, canvas.height));
  }

  function startStroke(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!annotating || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    currentStroke.current = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      tool,
      color,
      size: penSize / rect.width,
      points: [pointFrom(event)],
    };
    redraw();
  }

  function continueStroke(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!currentStroke.current) return;
    event.preventDefault();
    currentStroke.current.points.push(pointFrom(event));
    redraw();
  }

  function finishStroke(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!currentStroke.current) return;
    event.preventDefault();
    const stroke = currentStroke.current;
    currentStroke.current = null;
    onStroke(pageNumber, stroke);
  }

  return (
    <div className="pdf-page" id={`reader-page-${pageNumber}`} ref={rootRef} style={{ width, minHeight: height }} data-page={pageNumber}>
      {visible ? <>
        <canvas ref={pdfCanvasRef} className="pdf-canvas" style={{ width, height }} aria-label={`PDF 第 ${pageNumber} 页`} />
        <canvas
          ref={inkCanvasRef}
          className={`ink-canvas ${annotating ? "is-annotating" : ""}`}
          style={{ width, height }}
          aria-label={`第 ${pageNumber} 页标注层`}
          onPointerDown={startStroke}
          onPointerMove={continueStroke}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
        {error && <div className="page-error" role="alert">{error}</div>}
      </> : <div className="page-placeholder" style={{ height }}><span>第 {pageNumber} 页</span><small>滚动到附近时加载</small></div>}
      {showPageNumber && <span className="page-number">{pageNumber}</span>}
    </div>
  );
}
