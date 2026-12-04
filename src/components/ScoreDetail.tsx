import { useEffect, useRef, useState } from "react";
import { BookOpen, Bookmark, BookmarkCheck, Download, ExternalLink, FileText, FileUp, HardDrive, LoaderCircle, LockKeyhole, Play, Save, Trash2, X } from "lucide-react";
import type { ScoreView } from "@contracts/score";
import { trpc } from "@/providers/trpc";
import { Metronome } from "@/components/Metronome";
import { deleteOfflineScore } from "@/lib/offline";
import { PRACTICE_STATUS, type PracticePlan, type PracticeStatus } from "@/lib/practice";
import { formatScoreTitle } from "@/lib/catalogue";
import { downloadBlob, downloadResultMessage, getScoreBlob, getScoreFileKind, getScoreObjectUrl, isWeChatBrowser, openBlankTab, openFileInTab } from "@/lib/scoreFile";
import { useActivation } from "@/providers/activationContext";

type Props = {
  score: ScoreView | null;
  onClose: () => void;
  onView: (score: ScoreView) => void;
  favorite: boolean;
  onFavorite: () => void;
  onError: (message: string) => void;
  onOfflineDeleted: () => void;
  practicePlan?: PracticePlan;
  onSavePracticePlan: (plan: PracticePlan) => void;
  onStartPractice: () => void;
  onUploadDownloaded: (score: ScoreView) => void;
};

export function ScoreDetail({ score, onClose, onView, favorite, onFavorite, onError, onOfflineDeleted, practicePlan, onSavePracticePlan, onStartPractice, onUploadDownloaded }: Props) {
  const [loading, setLoading] = useState<"download" | "local" | null>(null);
  const [practiceStatus, setPracticeStatus] = useState<PracticeStatus>(practicePlan?.status ?? "not_started");
  const [targetMinutes, setTargetMinutes] = useState<number>(practicePlan?.targetMinutes ?? 120);
  const { activated, requestActivation } = useActivation();
  const detailRef = useRef<HTMLElement>(null);
  const remoteFile = trpc.scores.fileUrl.useMutation();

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
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    detailRef.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [score, onClose]);

  if (!score) return null;
  const fileKind = getScoreFileKind(score);
  const resolveRemoteUrl = async (download: boolean) => (await remoteFile.mutateAsync({ id: score.id, download })).url;

  function runActivated(action: () => void) {
    if (!activated) { requestActivation(); return; }
    action();
  }

  async function download() {
    if (!activated) { requestActivation(); return; }
    setLoading("download");
    try {
      const blob = await getScoreBlob(score!, resolveRemoteUrl);
      const result = await downloadBlob(blob, score!.fileName || `${score!.title}.pdf`);
      if (result !== "cancelled") onError(`${downloadResultMessage(result)}。记得使用本页下方“上传已下载谱子”，把文件加入本机曲谱库。`);
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : "下载失败，请稍后重试。");
    } finally { setLoading(null); }
  }

  async function openLocally() {
    if (!activated) { requestActivation(); return; }
    if (isWeChatBrowser()) {
      onError("微信不能直接打开本机文件。请先使用“查看文件”；需要原文件时，请用系统浏览器打开本站。");
      return;
    }
    const tab = openBlankTab();
    setLoading("local");
    try {
      const result = await getScoreObjectUrl(score!, resolveRemoteUrl);
      openFileInTab(result.url, tab);
      if (result.objectUrl) window.setTimeout(() => URL.revokeObjectURL(result.url), 60 * 60 * 1000);
      onError("已在新标签页打开原文件");
    } catch (reason) {
      tab?.close();
      onError(reason instanceof Error ? reason.message : "本地打开失败，请允许浏览器打开新标签页。");
    } finally { setLoading(null); }
  }

  const accessNotice = (text: string) => <div className="detail-access-notice"><LockKeyhole size={18} /><span>{text}</span><button type="button" onClick={requestActivation}>输入激活码</button></div>;

  return (
    <div className="overlay detail-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="detail-panel" role="dialog" aria-modal="true" aria-labelledby="detail-title" tabIndex={-1} ref={detailRef}>
        <div className="detail-top"><span className="mono-label">SCORE / {score.id < 0 ? "LOCAL" : String(score.id).padStart(4, "0")}</span><button className="icon-button" onClick={onClose} aria-label="关闭详情"><X size={20} /></button></div>
        <div className="detail-title"><p>{score.composer}</p><h2 id="detail-title">{formatScoreTitle(score)}</h2></div>
        <div className="tag-row"><span>{score.instrumentation}</span><span>{score.period}</span><span>{score.relation}</span></div>
        {!activated && accessNotice("当前只能查看作品信息，完整功能需激活后使用。")}
        <dl className="metadata-grid">
          <div><dt>作曲家</dt><dd>{score.composer}</dd></div>
          <div><dt>作品号</dt><dd>{score.catalogue || "—"}</dd></div>
          <div><dt>单簧管类型</dt><dd>{score.clarinetType}</dd></div>
          <div><dt>难度</dt><dd>{score.difficulty}</dd></div>
          <div><dt>体裁</dt><dd>{score.genre}</dd></div>
          <div><dt>文件类型</dt><dd>{score.fileRole}</dd></div>
        </dl>
        <section className="detail-section detail-files"><h3>文件与来源</h3><div className="source-box"><FileText size={22} /><div><strong>{score.fileName || `${score.sourceName} 来源目录`}</strong><p>{score.fileSize !== null ? `${score.fileSize < 1024 * 1024 ? `${Math.max(1, Math.round(score.fileSize / 1024))} KB` : `${(score.fileSize / 1024 / 1024).toFixed(2)} MB`} · ${score.id < 0 ? "仅保存在本机，可离线打开" : score.mimeType}` : "本项目仅保存目录信息，未复制原站文件"}</p></div></div>
          <div className="file-actions">
            {score.fileKey && <>
              <button className="button primary" aria-disabled={!activated} onClick={() => runActivated(() => onView(score))}><BookOpen size={17} />查看文件</button>
              <button className="button secondary" aria-disabled={!activated} onClick={() => void download()} disabled={loading !== null}>{loading === "download" ? <LoaderCircle className="spin" size={17} /> : <Download size={17} />}{loading === "download" ? "正在处理…" : "下载文件"}</button>
              <button className="button secondary" aria-disabled={!activated} onClick={() => void openLocally()} disabled={loading !== null}>{loading === "local" ? <LoaderCircle className="spin" size={17} /> : <ExternalLink size={17} />}{loading === "local" ? "正在打开…" : "本地打开"}</button>
            </>}
            {score.sourceUrl && (activated
              ? <a className="button secondary" href={score.sourceUrl} target="_blank" rel="noreferrer">访问原始来源</a>
              : <button className="button secondary" aria-disabled="true" onClick={requestActivation}><LockKeyhole size={17} />访问原始来源（需激活）</button>)}
          </div>
          {score.fileKey && <p className="format-note">{!activated ? "激活后可查看、下载或在本地打开文件。" : fileKind === "other" ? "此格式请下载后使用对应的乐谱软件打开。" : isWeChatBrowser() ? "微信内可直接查看；下载请点右上角“···”并选择“在浏览器打开”。手机系统支持时，也可通过分享面板存储文件。" : "查看文件在站内阅读；本地打开会在设备的新标签页中显示原文件。"}</p>}
          {score.id < 0 && <button className="offline-delete" aria-disabled={!activated} onClick={() => runActivated(async () => { if (!window.confirm("从本机删除这份曲谱？此操作无法撤销。")) return; await deleteOfflineScore(score.id); onOfflineDeleted(); onClose(); })}><Trash2 size={16} />从本机删除</button>}
        </section>
        {score.id > 0 && <section className="detail-section downloaded-upload-section" aria-labelledby="downloaded-upload-title">
          <div className="downloaded-upload-copy"><FileUp size={22} /><div><h3 id="downloaded-upload-title">已经下载了这份谱子？</h3><p>记得在这里上传，把它加入你的本机曲谱库。当前作品与来源信息会自动带入，无需返回首页重新填写。</p></div></div>
          <button className="button primary" aria-disabled={!activated} onClick={() => runActivated(() => onUploadDownloaded(score))}><FileUp size={18} />上传已下载谱子</button>
          <small>选择一次设备中的文件即可；上传前仍可核对或修改自动识别的信息。</small>
        </section>}
        {score.id < 0 && score.fileKey && (activated ? <div className="detail-metronome"><Metronome compact /></div> : accessNotice("节拍器需激活后使用。"))}
        <section className="detail-section detail-practice" aria-labelledby="detail-practice-title">
          <div className="detail-practice-heading"><div><span className="mono-label">PRACTICE PLAN</span><h3 id="detail-practice-title">练习计划</h3></div>{practicePlan && <span>已加入练习台</span>}</div>
          <div className="detail-practice-controls">
            <label><span>练习阶段</span><select disabled={!activated} value={practiceStatus} onChange={(event) => setPracticeStatus(event.target.value as PracticeStatus)}>{Object.entries(PRACTICE_STATUS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
            <label><span>每周目标（分钟）</span><input disabled={!activated} type="number" min="0" max="10080" step="5" value={targetMinutes} onChange={(event) => setTargetMinutes(Number(event.target.value))} /></label>
          </div>
          <div className="detail-practice-actions">
            <button className="button secondary" aria-disabled={!activated} onClick={() => runActivated(() => onSavePracticePlan({ scoreId: score.id, title: score.title, composer: score.composer, status: practiceStatus, targetMinutes: Math.min(10080, Math.max(0, Math.round(targetMinutes) || 0)), updatedAt: new Date().toISOString() }))}><Save size={17} />保存计划</button>
            <button className="button primary" aria-disabled={!activated} onClick={() => runActivated(onStartPractice)}><Play size={17} fill="currentColor" />开始练习</button>
          </div>
        </section>
        {score.id < 0 && <section className="detail-section offline-status"><HardDrive size={18} /><p>这是本机副本，不会随网址同步到微信或其他设备。若要在手机查看，请在手机上重新收录同一文件；清除浏览器数据前请先备份。</p></section>}
        <section className="detail-section"><h3>版权与许可</h3><p>{score.license}</p><p className="muted-copy">下载、表演或再分发前，请核对具体版本的原始版权说明。本条目中的许可信息由收录者填写。</p></section>
        {score.notes && <section className="detail-section"><h3>版本备注</h3><p>{score.notes}</p></section>}
        <button className={`favorite-wide ${favorite ? "is-favorite" : ""}`} aria-disabled={!activated} onClick={() => runActivated(onFavorite)}>{favorite ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}{favorite ? "已收藏到我的曲单" : "收藏到我的曲单"}</button>
      </aside>
    </div>
  );
}
