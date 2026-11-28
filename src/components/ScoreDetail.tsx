import { useEffect, useRef, useState } from "react";
import { Bookmark, BookmarkCheck, Download, FileText, HardDrive, LoaderCircle, Play, Save, Trash2, X } from "lucide-react";
import type { ScoreView } from "@contracts/score";
import { trpc } from "@/providers/trpc";
import { deleteOfflineScore, getOfflineBlob } from "@/lib/offline";
import { PRACTICE_STATUS, type PracticePlan, type PracticeStatus } from "@/lib/practice";
import { formatScoreTitle } from "@/lib/catalogue";

type Props = {
  score: ScoreView | null;
  onClose: () => void;
  favorite: boolean;
  onFavorite: () => void;
  onError: (message: string) => void;
  onOfflineDeleted: () => void;
  practicePlan?: PracticePlan;
  onSavePracticePlan: (plan: PracticePlan) => void;
  onStartPractice: () => void;
};

export function ScoreDetail({ score, onClose, favorite, onFavorite, onError, onOfflineDeleted, practicePlan, onSavePracticePlan, onStartPractice }: Props) {
  const [loading, setLoading] = useState<"view" | "download" | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [practiceStatus, setPracticeStatus] = useState<PracticeStatus>(practicePlan?.status ?? "not_started");
  const [targetMinutes, setTargetMinutes] = useState(practicePlan?.targetMinutes ?? 120);
  const detailRef = useRef<HTMLElement>(null);
  const fileUrl = trpc.scores.fileUrl.useMutation();

  useEffect(() => {
    if (!score) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab") return;
      const focusable = detailRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    detailRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [score, onClose]);

  if (!score) return null;
  const isPdf = score.mimeType === "application/pdf" || score.fileName?.toLowerCase().endsWith(".pdf");

  function downloadFile(url: string) {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = score!.fileName || "score.pdf";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  async function openFile(download: boolean) {
    setLoading(download ? "download" : "view");
    try {
      let url: string;
      let isObjectUrl = false;
      if (score!.id < 0) {
        const blob = await getOfflineBlob(score!.id);
        if (!blob) throw new Error("本机文件不存在，可能已被清除");
        url = URL.createObjectURL(blob);
        isObjectUrl = true;
      } else {
        const result = await fileUrl.mutateAsync({ id: score!.id, download });
        url = result.url;
      }
      if (download) downloadFile(url);
      else setPreviewUrl(url);
      if (isObjectUrl) window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : "暂时无法打开文件");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="overlay detail-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="detail-panel" role="dialog" aria-modal="true" aria-labelledby="detail-title" tabIndex={-1} ref={detailRef}>
        <div className="detail-top"><span className="mono-label">SCORE / {score.id < 0 ? "LOCAL" : String(score.id).padStart(4, "0")}</span><button className="icon-button" onClick={onClose} aria-label="关闭详情"><X size={20} /></button></div>
        <div className="detail-title"><p>{score.composer}</p><h2 id="detail-title">{formatScoreTitle(score)}</h2></div>
        <div className="tag-row"><span>{score.instrumentation}</span><span>{score.period}</span><span>{score.relation}</span></div>
        <dl className="metadata-grid">
          <div><dt>作曲家</dt><dd>{score.composer}</dd></div>
          <div><dt>作品号</dt><dd>{score.catalogue || "—"}</dd></div>
          <div><dt>单簧管类型</dt><dd>{score.clarinetType}</dd></div>
          <div><dt>难度</dt><dd>{score.difficulty}</dd></div>
          <div><dt>体裁</dt><dd>{score.genre}</dd></div>
          <div><dt>文件类型</dt><dd>{score.fileRole}</dd></div>
        </dl>
        <section className="detail-section detail-practice" aria-labelledby="detail-practice-title">
          <div className="detail-practice-heading"><div><span className="mono-label">PRACTICE PLAN</span><h3 id="detail-practice-title">练习计划</h3></div>{practicePlan && <span>已加入练习台</span>}</div>
          <div className="detail-practice-controls">
            <label><span>练习阶段</span><select value={practiceStatus} onChange={(event) => setPracticeStatus(event.target.value as PracticeStatus)}>{Object.entries(PRACTICE_STATUS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
            <label><span>每周目标（分钟）</span><input type="number" min="0" max="10080" step="5" value={targetMinutes} onChange={(event) => setTargetMinutes(Number(event.target.value))} /></label>
          </div>
          <div className="detail-practice-actions">
            <button className="button secondary" onClick={() => onSavePracticePlan({ scoreId: score.id, title: score.title, composer: score.composer, status: practiceStatus, targetMinutes: Math.min(10080, Math.max(0, Math.round(targetMinutes) || 0)), updatedAt: new Date().toISOString() })}><Save size={17} />保存计划</button>
            <button className="button primary" onClick={onStartPractice}><Play size={17} fill="currentColor" />开始练习</button>
          </div>
        </section>
        <section className="detail-section"><h3>文件与来源</h3><div className="source-box"><FileText size={22} /><div><strong>{score.fileName || `${score.sourceName} 来源目录`}</strong><p>{score.fileSize !== null ? `${score.fileSize < 1024 * 1024 ? `${Math.max(1, Math.round(score.fileSize / 1024))} KB` : `${(score.fileSize / 1024 / 1024).toFixed(2)} MB`} · ${score.id < 0 ? "仅保存在本机，可离线打开" : score.mimeType}` : "本项目仅保存目录信息，未复制原站文件"}</p></div></div>
          <div className="file-actions">
            {score.fileKey && <>{isPdf && <button className="button primary" onClick={() => openFile(false)} disabled={loading !== null}>{loading === "view" ? <LoaderCircle className="spin" size={17} /> : <FileText size={17} />}{previewUrl ? "刷新预览" : "查看文件"}</button>}<button className={`button ${isPdf ? "secondary" : "primary"}`} onClick={() => openFile(true)} disabled={loading !== null}>{loading === "download" ? <LoaderCircle className="spin" size={17} /> : <Download size={17} />}下载文件</button></>}
            {score.sourceUrl && <a className="button secondary" href={score.sourceUrl} target="_blank" rel="noreferrer">访问原始来源</a>}
          </div>
          {previewUrl && <div className="file-preview"><div><strong>{score.fileName}</strong><button className="icon-button" onClick={() => setPreviewUrl(null)} aria-label="关闭文件预览"><X size={17} /></button></div><iframe src={previewUrl} title={`${score.title}文件预览`} /></div>}
          {!isPdf && score.fileKey && <p className="format-note">该格式请在下载后使用对应的乐谱软件打开。</p>}
          {score.id < 0 && <button className="offline-delete" onClick={async () => { if (!window.confirm("从本机删除这份曲谱？此操作无法撤销。")) return; await deleteOfflineScore(score.id); onOfflineDeleted(); onClose(); }}><Trash2 size={16} />从本机删除</button>}
        </section>
        {score.id < 0 && <section className="detail-section offline-status"><HardDrive size={18} /><p>这是本机副本，不会自动同步。清除浏览器数据前，请先用下载功能备份原文件。</p></section>}
        <section className="detail-section"><h3>版权与许可</h3><p>{score.license}</p><p className="muted-copy">下载、表演或再分发前，请核对具体版本的原始版权说明。本条目中的许可信息由收录者填写。</p></section>
        {score.notes && <section className="detail-section"><h3>版本备注</h3><p>{score.notes}</p></section>}
        <button className={`favorite-wide ${favorite ? "is-favorite" : ""}`} onClick={onFavorite}>{favorite ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}{favorite ? "已收藏到我的曲单" : "收藏到我的曲单"}</button>
      </aside>
    </div>
  );
}
