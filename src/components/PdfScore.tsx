import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight, ArrowUpDown, Check, ChevronDown, ChevronLeft, ChevronRight,
  ChevronUp, Columns2, Eraser, Grid2X2, Highlighter, Maximize2, Minimize2, Minus, Pen,
  Pencil, PenTool, Plus, Redo2, ScrollText, SlidersHorizontal, Square, Trash2, Undo2, X,
} from "lucide-react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { PdfPage } from "./reader/PdfPage";
import { clampZoom, fittedPageWidth, movePage, pageGroup, pageGroupStart } from "@/lib/readerLogic";
import type { FitMode, PageDirection, PagesPerView } from "@/lib/readerLogic";
import type { ReaderDocument, Stroke, StrokeMap, Tool } from "./reader/types";
import "./reader/reader.css";

type Props = { data: Uint8Array; fileName: string; storageKey: string };
type OpenMenu = "direction" | "layout" | "zoom" | null;

const TOOLS: { id: Tool; name: string; description: string; icon: typeof Pen }[] = [
  { id: "ballpoint", name: "圆珠笔", description: "流畅清晰，适合日常标注", icon: Pen },
  { id: "pencil", name: "铅笔", description: "轻盈半透明，适合练习草稿", icon: Pencil },
  { id: "fountain", name: "钢笔", description: "随压感变化，突出呼吸与强弱", icon: PenTool },
  { id: "highlighter", name: "荧光笔", description: "宽而透明，不遮挡原始谱面", icon: Highlighter },
  { id: "eraser", name: "橡皮擦", description: "只擦除笔迹，不影响 PDF", icon: Eraser },
];
const DIRECTIONS: { id: PageDirection; name: string; icon: typeof Pen }[] = [
  { id: "horizontal", name: "左右翻页", icon: ArrowLeftRight },
  { id: "vertical", name: "上下翻页", icon: ArrowUpDown },
  { id: "continuous", name: "上下连续", icon: ScrollText },
];
const PAGE_LAYOUTS: { id: PagesPerView; name: string; icon: typeof Pen }[] = [
  { id: 1, name: "单页", icon: Square },
  { id: 2, name: "双页", icon: Columns2 },
  { id: 4, name: "四页", icon: Grid2X2 },
];
const COLORS = ["#20221f", "#f7f7f2", "#dc4c43", "#ef7d2f", "#e6b928", "#f2df35", "#159a79", "#287bc1", "#6658c7", "#cc5597", "#8a5a3b", "#858983"];

function readSavedStrokes(key: string): StrokeMap {
  try {
    const value = JSON.parse(localStorage.getItem(`clarinet-reader-ink:${key}`) ?? "{}") as StrokeMap;
    return value && typeof value === "object" ? value : {};
  } catch { return {}; }
}

function touchDistance(touches: React.TouchList) {
  return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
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
  const [fitMode, setFitMode] = useState<FitMode>(() => window.innerWidth >= 1024 ? "page" : "width");
  const [fullScreen, setFullScreen] = useState(false);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [chromeActivity, setChromeActivity] = useState(0);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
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
  const [actualPageWidth, setActualPageWidth] = useState(612);
  const appRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);
  const lastMouseActivity = useRef(0);

  const showChrome = useCallback(() => {
    setChromeVisible(true);
    setChromeActivity((value) => value + 1);
  }, []);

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
        setActualPageWidth(firstViewport.width);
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
    if (!stage || !scroller || !document) return;
    const updateSize = () => setStageSize({ width: stage.clientWidth, height: scroller.clientHeight });
    const observer = new ResizeObserver(updateSize);
    observer.observe(stage);
    observer.observe(scroller);
    updateSize();
    return () => observer.disconnect();
  }, [document]);

  useEffect(() => {
    const closeMenu = (event: PointerEvent) => {
      if (openMenu && !controlsRef.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    window.addEventListener("pointerdown", closeMenu);
    return () => window.removeEventListener("pointerdown", closeMenu);
  }, [openMenu]);

  useEffect(() => {
    if (!fullScreen) { setChromeVisible(true); return; }
    if (!chromeVisible || bagOpen || openMenu) return;
    const timer = window.setTimeout(() => setChromeVisible(false), 3200);
    return () => window.clearTimeout(timer);
  }, [fullScreen, chromeVisible, chromeActivity, bagOpen, openMenu]);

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
    fitMode,
    actualWidth: actualPageWidth,
  });
  const visiblePages = continuous
    ? Array.from({ length: totalPages }, (_, index) => index + 1)
    : pageGroup(page, pagesPerView, totalPages);
  const currentStrokes = strokes[page] ?? [];
  const currentRedo = redoStrokes[page] ?? [];
  const currentTool = TOOLS.find((item) => item.id === tool) ?? TOOLS[0];
  const CurrentToolIcon = currentTool.icon;
  const directionName = DIRECTIONS.find((item) => item.id === direction)?.name;
  const layoutName = PAGE_LAYOUTS.find((item) => item.id === pagesPerView)?.name;
  const fitName = fitMode === "width" ? "适宽" : fitMode === "page" ? "适页" : `${Math.round(zoom * 100)}%`;

  const goToPage = useCallback((target: number) => {
    if (!totalPages) return;
    const next = Math.min(totalPages, Math.max(1, target));
    setPage(next);
    if (continuous) {
      window.setTimeout(() => window.document.getElementById(`reader-page-${next}`)?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      }), 0);
    }
  }, [continuous, totalPages]);

  const changePage = useCallback((delta: number) => {
    const start = continuous ? page : pageGroupStart(page, pagesPerView);
    goToPage(movePage(start, delta, totalPages, pagesPerView, continuous));
  }, [continuous, goToPage, page, pagesPerView, totalPages]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (openMenu) setOpenMenu(null);
        else if (bagOpen) setBagOpen(false);
        else if (inkActive) setInkActive(false);
        else {
          setFullScreen(false);
          setFallbackFullscreen(false);
        }
        return;
      }
      if (openMenu || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (["ArrowRight", "ArrowDown", "PageDown"].includes(event.key)) { event.preventDefault(); changePage(1); }
      if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key)) { event.preventDefault(); changePage(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bagOpen, changePage, inkActive, openMenu]);

  useEffect(() => {
    const syncFullscreen = () => {
      const active = Boolean(window.document.fullscreenElement);
      setFullScreen(active);
      if (!active) setFallbackFullscreen(false);
      showChrome();
    };
    window.document.addEventListener("fullscreenchange", syncFullscreen);
    return () => window.document.removeEventListener("fullscreenchange", syncFullscreen);
  }, [showChrome]);

  useEffect(() => {
    if (!fallbackFullscreen) return;
    const previousOverflow = window.document.body.style.overflow;
    window.document.body.style.overflow = "hidden";
    return () => { window.document.body.style.overflow = previousOverflow; };
  }, [fallbackFullscreen]);

  async function toggleFullscreen() {
    const doc = window.document;
    setOpenMenu(null);
    setBagOpen(false);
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
    showChrome();
  }

  function toggleMenu(next: Exclude<OpenMenu, null>) {
    setOpenMenu((current) => current === next ? null : next);
    setBagOpen(false);
    showChrome();
  }

  function selectDirection(next: PageDirection) {
    setDirection(next);
    setPage(pageGroupStart(page, pagesPerView));
    setOpenMenu(null);
    scrollRef.current?.scrollTo({ top: 0, left: 0 });
  }

  function selectPagesPerView(next: PagesPerView) {
    setPagesPerView(next);
    setPage(pageGroupStart(page, next));
    setOpenMenu(null);
  }

  function selectFitMode(next: FitMode) {
    setFitMode(next);
    setZoom(1);
    setOpenMenu(null);
    scrollRef.current?.scrollTo({ top: 0, left: 0 });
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

  function startPinch(event: React.TouchEvent<HTMLDivElement>) {
    if (inkActive || event.touches.length !== 2) return;
    pinchRef.current = { distance: touchDistance(event.touches), zoom };
  }

  function movePinch(event: React.TouchEvent<HTMLDivElement>) {
    const pinch = pinchRef.current;
    if (!pinch || inkActive || event.touches.length !== 2 || !pinch.distance) return;
    event.preventDefault();
    setZoom(clampZoom(pinch.zoom * touchDistance(event.touches) / pinch.distance));
  }

  function finishPinch(event: React.TouchEvent<HTMLDivElement>) {
    if (event.touches.length < 2) pinchRef.current = null;
  }

  function handleMouseMove() {
    if (!fullScreen || Date.now() - lastMouseActivity.current < 450) return;
    lastMouseActivity.current = Date.now();
    showChrome();
  }

  return (
    <div className="pdf-score">
      <div
        className={`reader-app ${fallbackFullscreen ? "is-immersive" : ""} ${fullScreen && !chromeVisible ? "chrome-hidden" : ""}`}
        ref={appRef}
        onPointerDownCapture={() => { if (fullScreen) showChrome(); }}
        onMouseMove={handleMouseMove}
      >
        <section className="reader-controls" aria-label="阅读设置" ref={controlsRef}>
          <div className="reader-mode direction-mode">
            <button className={`mode-trigger ${openMenu === "direction" ? "active" : ""}`} onClick={() => toggleMenu("direction")} aria-expanded={openMenu === "direction"} aria-controls="direction-options">
              <ArrowLeftRight size={17} /><span className="mode-name">翻页方向</span><span className="mode-current">{directionName}</span><ChevronDown className="mode-chevron" size={15} />
            </button>
            {openMenu === "direction" && <div className="reader-mode-menu" id="direction-options" role="group" aria-label="选择翻页方向">
              <strong>翻页方向</strong>
              {DIRECTIONS.map(({ id, name, icon: Icon }) => <button key={id} className={direction === id ? "active" : ""} onClick={() => selectDirection(id)} aria-pressed={direction === id}><Icon size={18} /><span>{name}</span>{direction === id && <Check size={17} />}</button>)}
            </div>}
          </div>

          <div className="reader-mode layout-mode">
            <button className={`mode-trigger ${openMenu === "layout" ? "active" : ""}`} onClick={() => toggleMenu("layout")} aria-expanded={openMenu === "layout"} aria-controls="layout-options">
              <Columns2 size={17} /><span className="mode-name">多页展示</span><span className="mode-current">{layoutName}</span><ChevronDown className="mode-chevron" size={15} />
            </button>
            {openMenu === "layout" && <div className="reader-mode-menu" id="layout-options" role="group" aria-label="选择多页展示">
              <strong>多页展示</strong>
              {PAGE_LAYOUTS.map(({ id, name, icon: Icon }) => <button key={id} className={pagesPerView === id ? "active" : ""} onClick={() => selectPagesPerView(id)} aria-pressed={pagesPerView === id}><Icon size={18} /><span>{name}</span>{pagesPerView === id && <Check size={17} />}</button>)}
            </div>}
          </div>

          <div className="zoom-control reader-mode">
            <button onClick={() => setZoom((value) => clampZoom(value - 0.1))} disabled={zoom <= 0.5} aria-label="缩小"><Minus size={17} /></button>
            <button className={`zoom-value ${openMenu === "zoom" ? "active" : ""}`} onClick={() => toggleMenu("zoom")} aria-expanded={openMenu === "zoom"} aria-controls="zoom-options" title="选择缩放方式">{fitName}{fitMode !== "actual" && zoom !== 1 ? ` ${Math.round(zoom * 100)}%` : ""}</button>
            <button onClick={() => setZoom((value) => clampZoom(value + 0.1))} disabled={zoom >= 2} aria-label="放大"><Plus size={17} /></button>
            {openMenu === "zoom" && <div className="reader-mode-menu zoom-menu" id="zoom-options" role="group" aria-label="选择缩放方式">
              <strong>谱面缩放</strong>
              <button className={fitMode === "width" ? "active" : ""} onClick={() => selectFitMode("width")} aria-pressed={fitMode === "width"}><ArrowLeftRight size={18} /><span>适应宽度</span>{fitMode === "width" && <Check size={17} />}</button>
              <button className={fitMode === "page" ? "active" : ""} onClick={() => selectFitMode("page")} aria-pressed={fitMode === "page"}><Square size={18} /><span>适应整页</span>{fitMode === "page" && <Check size={17} />}</button>
              <button className={fitMode === "actual" ? "active" : ""} onClick={() => selectFitMode("actual")} aria-pressed={fitMode === "actual"}><SlidersHorizontal size={18} /><span>实际大小 100%</span>{fitMode === "actual" && <Check size={17} />}</button>
              <div className="zoom-menu-steps"><button onClick={() => setZoom((value) => clampZoom(value - 0.1))} disabled={zoom <= 0.5} aria-label="在缩放菜单中缩小"><Minus size={17} /></button><span>{Math.round(zoom * 100)}%</span><button onClick={() => setZoom((value) => clampZoom(value + 0.1))} disabled={zoom >= 2} aria-label="在缩放菜单中放大"><Plus size={17} /></button></div>
              <small>也可以双击谱面，或用双指缩放</small>
            </div>}
          </div>

          <button className={`fullscreen-toggle ${fullScreen ? "active" : ""}`} onClick={() => void toggleFullscreen()} aria-pressed={fullScreen} aria-label={fullScreen ? "退出全屏" : "全屏阅读"} title={fullScreen ? "退出全屏（Esc）" : "全屏自适应阅读"}>
            {fullScreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}<span>{fullScreen ? "退出全屏" : "全屏阅读"}</span>
          </button>
          <button className={`bag-toggle ${bagOpen || inkActive ? "active" : ""}`} onClick={() => { const next = !bagOpen; setBagOpen(next); setOpenMenu(null); if (next) setInkActive(true); }} aria-expanded={bagOpen} aria-label={bagOpen ? "收起文具袋" : "打开文具袋"}><PenTool size={18} /><span>文具袋</span>{bagOpen && <X size={15} />}</button>
        </section>

        {error && <div className="reader-error" role="alert"><span>{error}</span><button onClick={() => setError("")} aria-label="关闭错误提示"><X size={17} /></button></div>}

        <main className={`reader-workbench ${bagOpen ? "bag-is-open" : ""}`}>
          <section className="reader-stage" ref={stageRef} aria-label="曲谱阅读区">
            <div className="page-navigation">
              <button onClick={() => changePage(-1)} disabled={page <= 1} aria-label="上一组页面">{direction === "horizontal" ? <ChevronLeft size={19} /> : <ChevronUp size={19} />}<span>上一页</span></button>
              <label><span className="sr-only">当前页码</span><input type="number" min={1} max={totalPages} value={page} onChange={(event) => goToPage(Number(event.target.value))} /><span>/ {totalPages || "—"} 页</span></label>
              <button onClick={() => changePage(1)} disabled={page >= totalPages} aria-label="下一组页面"><span>下一页</span>{direction === "horizontal" ? <ChevronRight size={19} /> : <ChevronDown size={19} />}</button>
            </div>
            <div
              className={`stage-scroll ${continuous ? "is-continuous" : ""}`}
              ref={scrollRef}
              onScroll={trackContinuousPage}
              onDoubleClick={() => { if (!inkActive) setZoom((value) => clampZoom(value > 1 ? 1 : value + 0.35)); }}
              onTouchStart={startPinch}
              onTouchMove={movePinch}
              onTouchEnd={finishPinch}
              onTouchCancel={finishPinch}
            >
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
                  showPageNumber={continuous}
                />)}
              </div>}
            </div>
            <div className={`stage-hint ${inkActive ? "is-inking" : ""}`}>
              {inkActive ? <>
                <button className="current-tool" onClick={() => setBagOpen(true)} aria-label={`当前文具：${currentTool.name}，点击更换`}><CurrentToolIcon size={17} /><span>{currentTool.name}</span>{tool !== "eraser" && <i style={{ background: color }} />}</button>
                <span className="ink-save-state">{saved ? "仅保存本机" : "暂未保存"}</span>
                <div className="quick-ink-actions"><button onClick={undo} disabled={!currentStrokes.length} aria-label="撤销上一笔"><Undo2 size={17} /></button><button onClick={redo} disabled={!currentRedo.length} aria-label="重做上一笔"><Redo2 size={17} /></button></div>
                <button className="finish-inking" onClick={() => { setInkActive(false); setBagOpen(false); }}>完成标注</button>
              </> : <><span>打开文具袋即可标注</span><span title="笔迹仅保存在当前设备、当前浏览器，清除浏览器数据会丢失">笔迹仅保存在本机浏览器</span></>}
            </div>
          </section>

          {bagOpen && <aside className="tool-bag" aria-label="文具袋">
            <div className="bag-heading"><div><span>ANNOTATION KIT</span><h2>文具袋</h2></div><button onClick={() => setBagOpen(false)} aria-label="收起文具袋"><X size={19} /></button></div>
            <p className="bag-intro">选择文具后，直接在谱面上书写。书写时单指用于落笔，退出标注后再滑动翻页。</p>
            <div className="tool-list">
              {TOOLS.map(({ id, name, description, icon: Icon }) => <button key={id} className={tool === id ? "active" : ""} onClick={() => { setTool(id); setInkActive(true); if (window.matchMedia("(max-width: 900px)").matches) setBagOpen(false); }} aria-pressed={tool === id}><Icon size={21} /><span><strong>{name}</strong><small>{description}</small></span>{tool === id && <i>已选</i>}</button>)}
            </div>
            <fieldset className="color-picker"><legend>丰富颜色</legend><div>{COLORS.map((value, index) => <button key={value} className={color === value ? "active" : ""} style={{ background: value }} onClick={() => setColor(value)} aria-label={`选择颜色 ${index + 1}`} aria-pressed={color === value} />)}</div></fieldset>
            <label className="pen-size"><span>笔迹粗细 <strong>{penSize.toFixed(1)} mm</strong></span><input type="range" min="1" max="12" step="0.5" value={penSize} onChange={(event) => setPenSize(Number(event.target.value))} /></label>
            <div className="ink-actions"><button onClick={undo} disabled={!currentStrokes.length}><Undo2 size={17} />撤销</button><button onClick={redo} disabled={!currentRedo.length}><Redo2 size={17} />重做</button><button onClick={clearPage} disabled={!currentStrokes.length}><Trash2 size={17} />清除本页</button></div>
            <p className="privacy-note">标注仅保存在当前设备、当前浏览器，不会写回原始 PDF，也不会同步到其他设备；清除浏览器数据会删除笔迹。</p>
          </aside>}
        </main>

        {fullScreen && !chromeVisible && <button className="reader-chrome-toggle" onClick={showChrome}><SlidersHorizontal size={17} />显示工具</button>}
      </div>
    </div>
  );
}
