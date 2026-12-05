import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight, ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight,
  ChevronUp, Columns2, Eraser, Grid2X2, Highlighter, Maximize2, Minimize2, Minus, Pen,
  Pencil, PenTool, Plus, Redo2, ScrollText, Square, Trash2, Undo2, X,
} from "lucide-react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { PdfPage } from "./reader/PdfPage";
import { clampZoom, fittedPageWidth, movePage, pageGroup, pageGroupStart } from "@/lib/readerLogic";
import type { PageDirection, PagesPerView } from "@/lib/readerLogic";
import type { ReaderDocument, Stroke, StrokeMap, Tool } from "./reader/types";
import "./reader/reader.css";

type Props = { data: Uint8Array; fileName: string; storageKey: string };

const TOOLS: { id: Tool; name: string; description: string; icon: typeof Pen }[] = [
  { id: "ballpoint", name: "圆珠笔", description: "流畅清晰，适合日常标注", icon: Pen },
  { id: "pencil", name: "铅笔", description: "轻盈半透明，适合练习草稿", icon: Pencil },
  { id: "fountain", name: "钢笔", description: "随压感变化，突出呼吸与强弱", icon: PenTool },
  { id: "highlighter", name: "荧光笔", description: "宽而透明，不遮挡原始谱面", icon: Highlighter },
  { id: "eraser", name: "橡皮擦", description: "只擦除笔迹，不影响 PDF", icon: Eraser },
];
const COLORS = ["#20221f", "#f7f7f2", "#dc4c43", "#ef7d2f", "#e6b928", "#f2df35", "#159a79", "#287bc1", "#6658c7", "#cc5597", "#8a5a3b", "#858983"];

function readSavedStrokes(key: string): StrokeMap {
  try {
    const value = JSON.parse(localStorage.getItem(`clarinet-reader-ink:${key}`) ?? "{}") as StrokeMap;
    return value && typeof value === "object" ? value : {};
  } catch { return {}; }
}

export function PdfScore({ data, fileName, storageKey }: Props) {
  const [document, setDocument] = useState<ReaderDocument | null>(null);
  const documentRef = useRef<ReaderDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [direction, setDirection] = useState<PageDirection>("horizontal");
  const [pagesPerView, setPagesPerView] = useState<PagesPerView>(1);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [fullScreen, setFullScreen] = useState(false);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [inkActive, setInkActive] = useState(false);
  const [tool, setTool] = useState<Tool>("ballpoint");
  const [color, setColor] = useState(COLORS[0]);
  const [penSize, setPenSize] = useState(3);
  const [strokes, setStrokes] = useState<StrokeMap>({});
  const [redoStrokes, setRedoStrokes] = useState<StrokeMap>({});
  const [saved, setSaved] = useState(true);
  const [stageSize, setStageSize] = useState({ width: 760, height: 700 });
  const [documentAspect, setDocumentAspect] = useState(1.414);
  const appRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    let task: PDFDocumentLoadingTask | null = null;
    let loaded: PDFDocumentProxy | null = null;
    setLoading(true);
    setError("");
    setDocument(null);
    async function load() {
      try {
        const pdfjs = await import("pdfjs-dist");
        if (!active) return;
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        task = pdfjs.getDocument({ data: data.slice(), wasmUrl: `${import.meta.env.BASE_URL}pdfjs-wasm/` });
        const pdf = await task.promise;
        loaded = pdf;
        if (!active) { void pdf.loadingTask.destroy(); return; }
        const firstPage = await pdf.getPage(1);
        const firstViewport = firstPage.getViewport({ scale: 1 });
        if (!active) return;
        setDocumentAspect(firstViewport.height / firstViewport.width);
        if (documentRef.current && documentRef.current.pdf !== pdf) void documentRef.current.pdf.loadingTask.destroy();
        const next = { pdf, name: fileName, key: storageKey };
        documentRef.current = next;
        setDocument(next);
        setPage(1);
        setStrokes(readSavedStrokes(storageKey));
        setRedoStrokes({});
        setSaved(true);
      } catch (reason) {
        if (active && !String(reason).includes("AbortException")) {
          setError(reason instanceof Error ? reason.message : "无法读取这份 PDF，请尝试下载后用其他阅读器打开。");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
      if (task) void task.destroy();
      if (loaded && documentRef.current?.pdf !== loaded) void loaded.loadingTask.destroy();
    };
  }, [data, fileName, storageKey]);

  useEffect(() => () => { void documentRef.current?.pdf.loadingTask.destroy(); }, []);

  useEffect(() => {
    if (!document) return;
    setSaved(false);
    try {
      localStorage.setItem(`clarinet-reader-ink:${document.key}`, JSON.stringify(strokes));
      setSaved(true);
    } catch { setSaved(false); }
  }, [strokes, document]);

  useEffect(() => {
    const stage = stageRef.current;
    const scroller = scrollRef.current;
    if (!stage || !scroller) return;
    const updateSize = () => setStageSize({ width: stage.clientWidth, height: scroller.clientHeight });
    const observer = new ResizeObserver(updateSize);
    observer.observe(stage);
    observer.observe(scroller);
    updateSize();
    return () => observer.disconnect();
  }, [document, bagOpen, inkActive]);

  const totalPages = document?.pdf.numPages ?? 0;
  const continuous = direction === "continuous";
  const columns = pagesPerView === 4 ? 2 : pagesPerView;
  const gap = pagesPerView === 1 ? 0 : 16;
  const pageWidth = fittedPageWidth({
    stageWidth: stageSize.width,
    stageHeight: stageSize.height,
    pagesPerView,
    zoom,
    continuous,
    aspect: documentAspect,
    fitHeight: window.innerWidth >= 1024,
  });
  const visiblePages = continuous
    ? Array.from({ length: totalPages }, (_, index) => index + 1)
    : pageGroup(page, pagesPerView, totalPages);
  const currentStrokes = strokes[page] ?? [];
  const currentRedo = redoStrokes[page] ?? [];

  const goToPage = useCallback((target: number) => {
    if (!totalPages) return;
    const next = Math.min(totalPages, Math.max(1, target));
    setPage(next);
    if (continuous) {
      window.setTimeout(() => window.document.getElementById(`reader-page-${next}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
    }
  }, [continuous, totalPages]);

  const changePage = useCallback((delta: number) => {
    const start = continuous ? page : pageGroupStart(page, pagesPerView);
    goToPage(movePage(start, delta, totalPages, pagesPerView, continuous));
  }, [continuous, goToPage, page, pagesPerView, totalPages]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setBagOpen(false);
        setInkActive(false);
        setFullScreen(false);
        setFallbackFullscreen(false);
        return;
      }
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (["ArrowRight", "ArrowDown", "PageDown"].includes(event.key)) { event.preventDefault(); changePage(1); }
      if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key)) { event.preventDefault(); changePage(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [changePage]);

  useEffect(() => {
    const syncFullscreen = () => {
      const active = Boolean(window.document.fullscreenElement);
      setFullScreen(active);
      if (!active) setFallbackFullscreen(false);
    };
    window.document.addEventListener("fullscreenchange", syncFullscreen);
    return () => window.document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  useEffect(() => {
    if (!fallbackFullscreen) return;
    const previousOverflow = window.document.body.style.overflow;
    window.document.body.style.overflow = "hidden";
    return () => { window.document.body.style.overflow = previousOverflow; };
  }, [fallbackFullscreen]);

  async function toggleFullscreen() {
    const doc = window.document;
    if (doc.fullscreenElement) { await doc.exitFullscreen(); return; }
    if (fullScreen) { setFullScreen(false); setFallbackFullscreen(false); return; }
    try {
      if (!appRef.current?.requestFullscreen) throw new Error("Fullscreen API unavailable");
      await appRef.current.requestFullscreen();
      setFullScreen(true);
      setFallbackFullscreen(false);
    } catch {
      setFullScreen(true);
      setFallbackFullscreen(true);
    }
  }

  function selectDirection(next: PageDirection) {
    setDirection(next);
    setPage(pageGroupStart(page, pagesPerView));
    scrollRef.current?.scrollTo({ top: 0, left: 0 });
  }

  function selectPagesPerView(next: PagesPerView) {
    setPagesPerView(next);
    setPage(pageGroupStart(page, next));
  }

  function addStroke(pageNumber: number, stroke: Stroke) {
    setStrokes((old) => ({ ...old, [pageNumber]: [...(old[pageNumber] ?? []), stroke] }));
    setRedoStrokes((old) => ({ ...old, [pageNumber]: [] }));
  }

  function undo() {
    if (!currentStrokes.length) return;
    const last = currentStrokes[currentStrokes.length - 1];
    setStrokes((old) => ({ ...old, [page]: currentStrokes.slice(0, -1) }));
    setRedoStrokes((old) => ({ ...old, [page]: [...(old[page] ?? []), last] }));
  }

  function redo() {
    if (!currentRedo.length) return;
    const last = currentRedo[currentRedo.length - 1];
    setStrokes((old) => ({ ...old, [page]: [...currentStrokes, last] }));
    setRedoStrokes((old) => ({ ...old, [page]: currentRedo.slice(0, -1) }));
  }

  function clearPage() {
    if (!currentStrokes.length || !window.confirm(`清除第 ${page} 页的全部笔迹？原始 PDF 不会受影响。`)) return;
    setStrokes((old) => ({ ...old, [page]: [] }));
    setRedoStrokes((old) => ({ ...old, [page]: [] }));
  }

  function trackContinuousPage() {
    if (!continuous || !scrollRef.current) return;
    const top = scrollRef.current.getBoundingClientRect().top;
    const pages = [...scrollRef.current.querySelectorAll<HTMLElement>(".pdf-page")];
    const nearest = pages.reduce((best, element) => Math.abs(element.getBoundingClientRect().top - top) <= Math.abs(best.getBoundingClientRect().top - top) ? element : best, pages[0]);
    if (nearest) setPage(Number(nearest.dataset.page));
  }

  return (
    <div className="pdf-score">
      <div className={`reader-app ${fallbackFullscreen ? "is-immersive" : ""}`} ref={appRef}>
        <section className="reader-controls" aria-label="阅读设置">
          <div className="control-group direction-group" aria-label="翻页方向">
            <span className="control-label">翻页方向</span>
            <button className={direction === "horizontal" ? "active" : ""} onClick={() => selectDirection("horizontal")} aria-pressed={direction === "horizontal"}><ArrowLeftRight size={17} />左右翻页</button>
            <button className={direction === "vertical" ? "active" : ""} onClick={() => selectDirection("vertical")} aria-pressed={direction === "vertical"}><ArrowUpDown size={17} />上下翻页</button>
            <button className={direction === "continuous" ? "active" : ""} onClick={() => selectDirection("continuous")} aria-pressed={direction === "continuous"}><ScrollText size={17} />上下连续</button>
          </div>
          <div className="control-group layout-group" aria-label="多页展示">
            <span className="control-label">多页展示</span>
            <button className={pagesPerView === 1 ? "active" : ""} onClick={() => selectPagesPerView(1)} aria-pressed={pagesPerView === 1}><Square size={16} />单页</button>
            <button className={pagesPerView === 2 ? "active" : ""} onClick={() => selectPagesPerView(2)} aria-pressed={pagesPerView === 2}><Columns2 size={16} />双页</button>
            <button className={pagesPerView === 4 ? "active" : ""} onClick={() => selectPagesPerView(4)} aria-pressed={pagesPerView === 4}><Grid2X2 size={16} />四页</button>
          </div>
          <div className="zoom-control">
            <button onClick={() => setZoom((value) => clampZoom(value - 0.1))} disabled={zoom <= 0.5} aria-label="缩小"><Minus size={17} /></button>
            <button className="zoom-value" onClick={() => setZoom(1)} title="恢复 100%">{Math.round(zoom * 100)}%</button>
            <button onClick={() => setZoom((value) => clampZoom(value + 0.1))} disabled={zoom >= 2} aria-label="放大"><Plus size={17} /></button>
          </div>
          <button className={`fullscreen-toggle ${fullScreen ? "active" : ""}`} onClick={() => void toggleFullscreen()} aria-pressed={fullScreen} aria-label={fullScreen ? "退出全屏" : "全屏阅读"} title={fullScreen ? "退出全屏（Esc）" : "全屏自适应阅读"}>
            {fullScreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}<span>{fullScreen ? "退出全屏" : "全屏阅读"}</span>
          </button>
          <button className={`bag-toggle ${bagOpen || inkActive ? "active" : ""}`} onClick={() => { const next = !bagOpen; setBagOpen(next); if (next) setInkActive(true); }} aria-expanded={bagOpen}><PenTool size={18} />文具袋{bagOpen ? <X size={16} /> : <span>5</span>}</button>
        </section>

        {error && <div className="reader-error" role="alert"><span>{error}</span><button onClick={() => setError("")} aria-label="关闭错误提示"><X size={17} /></button></div>}

        <main className={`reader-workbench ${bagOpen ? "bag-is-open" : ""}`}>
          <section className="reader-stage" ref={stageRef} aria-label="曲谱阅读区">
            <div className="page-navigation">
              <button onClick={() => changePage(-1)} disabled={page <= 1} aria-label="上一组页面">{direction === "horizontal" ? <ChevronLeft size={19} /> : <ChevronUp size={19} />}上一页</button>
              <label><span className="sr-only">当前页码</span><input type="number" min={1} max={totalPages} value={page} onChange={(event) => goToPage(Number(event.target.value))} /><span>/ {totalPages || "—"} 页</span></label>
              <button onClick={() => changePage(1)} disabled={page >= totalPages} aria-label="下一组页面">下一页{direction === "horizontal" ? <ChevronRight size={19} /> : <ChevronDown size={19} />}</button>
            </div>
            <div className={`stage-scroll ${continuous ? "is-continuous" : ""}`} ref={scrollRef} onScroll={trackContinuousPage}>
              {loading ? <div className="reader-loading"><span className="loading-line" /><strong>正在打开曲谱…</strong><small>首次加载 PDF 渲染组件需要片刻</small></div> : document && <div
                className={`page-grid ${direction === "vertical" ? "turn-vertical" : direction === "horizontal" ? "turn-horizontal" : ""}`}
                key={continuous ? "continuous" : pageGroupStart(page, pagesPerView)}
                style={{ gridTemplateColumns: `repeat(${columns}, ${pageWidth}px)`, gap }}
              >
                {visiblePages.map((pageNumber) => <PdfPage
                  key={`${document.key}:${pageNumber}`}
                  pdf={document.pdf}
                  pageNumber={pageNumber}
                  width={pageWidth}
                  tool={tool}
                  color={color}
                  penSize={penSize}
                  annotating={inkActive}
                  strokes={strokes[pageNumber] ?? []}
                  onStroke={addStroke}
                  lazy={continuous}
                />)}
              </div>}
            </div>
            <div className="stage-hint"><span>{inkActive ? "正在标注：可直接在谱面书写" : "打开文具袋即可在谱面上书写"}</span><span>{saved ? "笔迹已保存在此浏览器" : "笔迹暂未保存"}</span>{inkActive && <button className="finish-inking" onClick={() => { setInkActive(false); setBagOpen(false); }}>完成标注</button>}</div>
          </section>

          {bagOpen && <aside className="tool-bag" aria-label="文具袋">
            <div className="bag-heading"><div><span>ANNOTATION KIT</span><h2>文具袋</h2></div><button onClick={() => setBagOpen(false)} aria-label="收起文具袋"><X size={19} /></button></div>
            <p className="bag-intro">选择文具后，直接在谱面上书写。手机端选中文具后会收起文具袋，笔迹按页独立保存。</p>
            <div className="tool-list">
              {TOOLS.map(({ id, name, description, icon: Icon }) => <button key={id} className={tool === id ? "active" : ""} onClick={() => { setTool(id); setInkActive(true); if (window.matchMedia("(max-width: 900px)").matches) setBagOpen(false); }} aria-pressed={tool === id}><Icon size={21} /><span><strong>{name}</strong><small>{description}</small></span>{tool === id && <i>已选</i>}</button>)}
            </div>
            <fieldset className="color-picker"><legend>丰富颜色</legend><div>{COLORS.map((value, index) => <button key={value} className={color === value ? "active" : ""} style={{ background: value }} onClick={() => setColor(value)} aria-label={`选择颜色 ${index + 1}`} aria-pressed={color === value} />)}</div></fieldset>
            <label className="pen-size"><span>笔迹粗细 <strong>{penSize.toFixed(1)} mm</strong></span><input type="range" min="1" max="12" step="0.5" value={penSize} onChange={(event) => setPenSize(Number(event.target.value))} /></label>
            <div className="ink-actions"><button onClick={undo} disabled={!currentStrokes.length}><Undo2 size={17} />撤销</button><button onClick={redo} disabled={!currentRedo.length}><Redo2 size={17} />重做</button><button onClick={clearPage} disabled={!currentStrokes.length}><Trash2 size={17} />清除本页</button></div>
            <p className="privacy-note">标注仅保存在当前浏览器，不会写回原始 PDF；清除浏览器数据会删除保存的笔迹。</p>
          </aside>}
        </main>
      </div>
    </div>
  );
}
