import { useEffect, useRef, useState } from "react";
import type { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import { BookOpen, Download, ExternalLink, FileQuestion, LoaderCircle, Minus, Plus, X } from "lucide-react";
import type { ScoreView } from "@contracts/score";
import { trpc } from "@/providers/trpc";
import { formatScoreTitle } from "@/lib/catalogue";
import { PdfScore } from "@/components/PdfScore";
import {
  downloadBlob,
  downloadResultMessage,
  getScoreBlob,
  getScoreFileKind,
  getScoreObjectUrl,
  isWeChatBrowser,
  openBlankTab,
  openFileInTab,
  type ScoreFileKind,
} from "@/lib/scoreFile";

type Props = { score: ScoreView; onClose: () => void; onNotify: (message: string) => void };

function MusicXmlScore({ data, extension }: { data: string | Blob; extension: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);

  useEffect(() => {
    let active = true;
    setReady(false);
    setError("");
    async function render() {
      try {
        const { OpenSheetMusicDisplay } = await import("opensheetmusicdisplay");
        if (!active || !containerRef.current) return;
        containerRef.current.innerHTML = "";
        const osmd = new OpenSheetMusicDisplay(containerRef.current, {
          autoResize: true,
          backend: "svg",
          drawTitle: true,
          drawComposer: true,
        });
        osmdRef.current = osmd;
        await osmd.load(data);
        if (!active) return;
        osmd.Zoom = zoomRef.current;
        osmd.render();
        setReady(true);
      } catch {
        if (active) setError("无法解析这份 MusicXML 文件。你仍可以下载或本地打开原文件。 ");
      }
    }
    void render();
    return () => { active = false; osmdRef.current = null; };
  }, [data, extension]);

  function changeZoom(next: number) {
    const value = Math.min(2, Math.max(0.6, next));
    setZoom(value);
    zoomRef.current = value;
    if (osmdRef.current) {
      osmdRef.current.Zoom = value;
      osmdRef.current.render();
    }
  }

  return (
    <div className="musicxml-viewer">
      <div className="reader-zoom" aria-label="乐谱缩放">
        <button className="icon-button" onClick={() => changeZoom(zoom - 0.1)} disabled={!ready || zoom <= 0.6} aria-label="缩小乐谱"><Minus size={18} /></button>
        <span>{Math.round(zoom * 100)}%</span>
        <button className="icon-button" onClick={() => changeZoom(zoom + 0.1)} disabled={!ready || zoom >= 2} aria-label="放大乐谱"><Plus size={18} /></button>
      </div>
      {!ready && !error && <p className="reader-status"><LoaderCircle className="spin" size={22} />正在排版乐谱…</p>}
      {error && <p className="reader-error" role="alert">{error}</p>}
      <div className="musicxml-canvas" ref={containerRef} aria-label="MusicXML 乐谱" />
    </div>
  );
}

export function ScoreViewer({ score, onClose, onNotify }: Props) {
  const [kind, setKind] = useState<ScoreFileKind>(getScoreFileKind(score));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"download" | "local" | null>(null);
  const [error, setError] = useState("");
  const [pdfData, setPdfData] = useState<Uint8Array | null>(null);
  const [musicData, setMusicData] = useState<string | Blob | null>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const { mutateAsync: resolveRemoteFile } = trpc.scores.fileUrl.useMutation();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (document.fullscreenElement || viewerRef.current?.querySelector(".reader-app.is-immersive, .reader-mode-menu, .tool-bag, .stage-hint.is-inking")) return;
        onClose();
      }
      if (event.key !== "Tab") return;
      const focusable = viewerRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    viewerRef.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const resolveRemoteUrl = async (download: boolean) => (await resolveRemoteFile({ id: score.id, download })).url;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const fileKind = getScoreFileKind(score);
        setKind(fileKind);
        if (fileKind === "other") return;
        const blob = await getScoreBlob(score, resolveRemoteUrl);
        if (!active) return;
        if (fileKind === "pdf") {
          setPdfData(new Uint8Array(await blob.arrayBuffer()));
        } else {
          const extension = score.fileName?.split(".").pop()?.toLowerCase() ?? "xml";
          setMusicData(extension === "mxl" ? blob : await blob.text());
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "暂时无法读取曲谱文件。");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [score, resolveRemoteFile]);

  async function download() {
    setBusy("download");
    setError("");
    try {
      const blob = await getScoreBlob(score, async (download) => (await resolveRemoteFile({ id: score.id, download })).url);
      const result = await downloadBlob(blob, score.fileName || `${score.title}.pdf`);
      if (result !== "cancelled") onNotify(downloadResultMessage(result));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "下载失败，请稍后重试。");
    } finally { setBusy(null); }
  }

  async function openLocally() {
    if (isWeChatBrowser()) {
      onNotify("微信不能直接打开本机文件。请先使用“查看文件”；需要原文件时，请用系统浏览器打开本站。 ");
      return;
    }
    const tab = openBlankTab();
    setBusy("local");
    setError("");
    try {
      const result = await getScoreObjectUrl(score, async (download) => (await resolveRemoteFile({ id: score.id, download })).url);
      openFileInTab(result.url, tab);
      if (result.objectUrl) window.setTimeout(() => URL.revokeObjectURL(result.url), 60 * 60 * 1000);
      onNotify("已在新标签页打开原文件");
    } catch (reason) {
      tab?.close();
      setError(reason instanceof Error ? reason.message : "本地打开失败，请允许浏览器打开新标签页。 ");
    } finally { setBusy(null); }
  }

  return (
    <div className="score-reader" role="dialog" aria-modal="true" aria-labelledby="reader-title" tabIndex={-1} ref={viewerRef}>
      <header className="reader-header">
        <div className="reader-heading"><BookOpen size={20} /><div><strong id="reader-title">{formatScoreTitle(score)}</strong><span>{score.composer}</span></div></div>
        <div className="reader-actions">
          <button className="button primary" onClick={() => void download()} disabled={busy !== null}><Download size={17} />{busy === "download" ? "正在处理…" : "下载文件"}</button>
          <button className="button secondary" onClick={() => void openLocally()} disabled={busy !== null}><ExternalLink size={17} />{busy === "local" ? "正在打开…" : "本地打开"}</button>
          <button className="icon-button" onClick={onClose} aria-label="关闭阅读器"><X size={22} /></button>
        </div>
      </header>
      <main className="reader-content">
        {error && <div className="reader-error" role="alert">{error}</div>}
        {loading && kind !== "other" && <div className="reader-loading"><LoaderCircle className="spin" size={30} /><p>正在打开曲谱…</p></div>}
        {!loading && kind === "pdf" && pdfData && <PdfScore data={pdfData} fileName={score.fileName || `${score.title}.pdf`} storageKey={`score-${score.id}`} />}
        {!loading && kind === "musicxml" && musicData && <MusicXmlScore data={musicData} extension={score.fileName?.split(".").pop()?.toLowerCase() ?? "xml"} />}
        {!loading && kind === "other" && <div className="reader-unsupported"><FileQuestion size={38} /><h2>此格式需要对应的乐谱软件</h2><p>MuseScore 文件暂不能在浏览器中排版。请下载后使用 MuseScore 打开；PDF、MusicXML 和 MXL 可直接在站内阅览。</p><button className="button primary" onClick={() => void download()}><Download size={17} />下载原文件</button></div>}
      </main>
    </div>
  );
}
