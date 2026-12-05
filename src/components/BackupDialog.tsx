import { useEffect, useRef, useState } from "react";
import { Archive, Check, Download, FileArchive, FileUp, HardDrive, LoaderCircle, ShieldCheck, X } from "lucide-react";
import {
  createPersonalBackup,
  getPersonalBackupSummary,
  readPersonalBackup,
  restorePersonalBackup,
  type BackupSummary,
  type PreparedPersonalBackup,
} from "@/lib/backup";
import { downloadBlob, downloadResultMessage } from "@/lib/scoreFile";

type Props = {
  open: boolean;
  onClose: () => void;
  onRestored: () => void;
  onNotify: (message: string) => void;
};

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function SummaryGrid({ summary }: { summary: BackupSummary }) {
  return (
    <div className="backup-summary" aria-label="备份内容统计">
      <div><strong>{summary.scoreCount}</strong><span>个人曲谱</span></div>
      <div><strong>{summary.fileCount}</strong><span>曲谱原文件</span></div>
      <div><strong>{summary.practiceSessionCount}</strong><span>练习记录</span></div>
      <div><strong>{summary.annotationCount}</strong><span>标注曲谱</span></div>
    </div>
  );
}

export function BackupDialog({ open, onClose, onRestored, onNotify }: Props) {
  const [mode, setMode] = useState<"export" | "restore">("export");
  const [summary, setSummary] = useState<BackupSummary | null>(null);
  const [prepared, setPrepared] = useState<PreparedPersonalBackup | null>(null);
  const [selectedName, setSelectedName] = useState("");
  const [busy, setBusy] = useState<"summary" | "export" | "read" | "restore" | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [generatedBackup, setGeneratedBackup] = useState<{ url: string; fileName: string } | null>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    return () => { if (generatedBackup) URL.revokeObjectURL(generatedBackup.url); };
  }, [generatedBackup]);

  useEffect(() => {
    if (!open) { setGeneratedBackup(null); return; }
    setMode("export");
    setPrepared(null);
    setSelectedName("");
    setError("");
    setStatus("");
    setGeneratedBackup(null);
    setBusy("summary");
    void getPersonalBackupSummary()
      .then(setSummary)
      .catch(() => setError("暂时无法读取本机数据，请刷新页面后重试。"))
      .finally(() => setBusy(null));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
      if (event.key !== "Tab") return;
      const focusable = panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, busy, onClose]);

  if (!open) return null;

  async function exportBackup() {
    setBusy("export");
    setError("");
    setStatus("");
    try {
      const backup = await createPersonalBackup();
      const result = await downloadBlob(backup.blob, backup.fileName);
      if (result !== "cancelled") {
        onNotify(downloadResultMessage(result));
        setGeneratedBackup({ url: URL.createObjectURL(backup.blob), fileName: backup.fileName });
        setStatus([`已生成 ${backup.fileName}`, ...backup.warnings].join(" "));
        setSummary(backup.summary);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "备份生成失败，请稍后重试。");
    } finally { setBusy(null); }
  }

  async function selectBackup(file: File | undefined) {
    if (!file) return;
    setBusy("read");
    setError("");
    setStatus("");
    setPrepared(null);
    setSelectedName(file.name);
    try {
      const result = await readPersonalBackup(file);
      setPrepared(result);
      setStatus("压缩包校验通过。请核对内容，再确认合并恢复。");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法读取这个备份文件。");
    } finally { setBusy(null); }
  }

  async function restoreBackup() {
    if (!prepared) return;
    setBusy("restore");
    setError("");
    setStatus("");
    try {
      const result = await restorePersonalBackup(prepared);
      onRestored();
      setStatus(`恢复完成：新增 ${result.addedScores} 首曲谱、${result.addedSessions} 条练习记录和 ${result.addedAnnotations} 份标注；跳过 ${result.skippedScores} 首重复曲谱。`);
      setPrepared(null);
      setSelectedName("");
      setSummary(await getPersonalBackupSummary());
      onNotify("个人信息已合并恢复，原有数据未被清空");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "恢复失败，现有数据没有被清空。");
    } finally { setBusy(null); }
  }

  return (
    <div className="overlay backup-overlay" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <section className="upload-dialog backup-dialog" role="dialog" aria-modal="true" aria-labelledby="backup-title" tabIndex={-1} ref={panelRef}>
        <div className="dialog-heading">
          <div><span className="mono-label">PERSONAL DATA</span><h2 id="backup-title">个人信息备份</h2></div>
          <button className="icon-button" onClick={onClose} disabled={busy !== null} aria-label="关闭备份与恢复"><X size={21} /></button>
        </div>
        <div className="mode-tabs" role="tablist" aria-label="备份或恢复">
          <button className={mode === "export" ? "active" : ""} role="tab" aria-selected={mode === "export"} onClick={() => { setMode("export"); setError(""); setStatus(""); }} disabled={busy !== null}><Download size={17} />生成备份</button>
          <button className={mode === "restore" ? "active" : ""} role="tab" aria-selected={mode === "restore"} onClick={() => { setMode("restore"); setError(""); setStatus(""); }} disabled={busy !== null}><FileUp size={17} />上传并恢复</button>
        </div>

        <div className="backup-content">
          <div className="backup-includes">
            <Archive size={22} />
            <div><strong>曲谱文件和谱面标记一起保存</strong><p>包括自己上传的曲谱、从网页下载后收录的曲谱原文件，以及 PDF 标注、练习记录和收藏。</p></div>
          </div>

          {mode === "export" ? (
            <section className="backup-pane" aria-label="生成个人信息压缩包">
              {summary ? <SummaryGrid summary={summary} /> : <div className="backup-loading"><LoaderCircle className="spin" size={22} />正在统计本机数据…</div>}
              {summary && <p className="backup-size"><HardDrive size={16} />曲谱原文件合计约 {formatSize(summary.totalBytes)}，生成的 ZIP 还包含练习和标注数据。</p>}
              <button className="button primary backup-primary-action" onClick={() => void exportBackup()} disabled={busy !== null || !summary}>
                {busy === "export" ? <LoaderCircle className="spin" size={18} /> : <FileArchive size={18} />}
                {busy === "export" ? "正在生成压缩包…" : "生成个人信息压缩包"}
              </button>
              <p className="backup-help">手机支持时可从系统分享面板“存储到文件”；微信内若无法保存，请用系统浏览器打开本站。</p>
            </section>
          ) : (
            <section className="backup-pane" aria-label="上传个人信息压缩包并恢复">
              <label className={`dropzone backup-dropzone ${selectedName ? "has-file" : ""}`}>
                <input type="file" accept=".zip,application/zip" disabled={busy !== null} onChange={(event) => { const input = event.currentTarget; void selectBackup(input.files?.[0]).finally(() => { input.value = ""; }); }} />
                {busy === "read" ? <LoaderCircle className="spin" size={26} /> : <FileUp size={26} />}
                <strong>{selectedName || "选择个人信息 ZIP 压缩包"}</strong>
                <span>选择后先校验，不会立即覆盖或删除现有数据</span>
              </label>
              {prepared && <div className="backup-ready">
                <p>备份时间：{new Date(prepared.createdAt).toLocaleString("zh-CN")}</p>
                <SummaryGrid summary={prepared.summary} />
              </div>}
              <button className="button primary backup-primary-action" onClick={() => void restoreBackup()} disabled={!prepared || busy !== null}>
                {busy === "restore" ? <LoaderCircle className="spin" size={18} /> : <ShieldCheck size={18} />}
                {busy === "restore" ? "正在合并恢复…" : "上传个人信息压缩包并恢复"}
              </button>
              <p className="backup-help">采用合并恢复：重复曲谱自动跳过，ID 冲突会重新分配，现有曲谱不会被清空。</p>
            </section>
          )}

          {status && <div className="backup-feedback success" role="status"><Check size={18} /><div className="backup-success-content"><p>{status}</p>{generatedBackup && mode === "export" && <><a className="backup-file-link" href={generatedBackup.url} download={generatedBackup.fileName}><Download size={15} />再次下载压缩包</a><small>浏览器不允许网页直接打开本地文件夹，可在浏览器下载列表中查看保存位置。</small></>}</div></div>}
          {error && <div className="backup-feedback error" role="alert"><X size={18} /><p>{error}</p></div>}
          <div className="backup-privacy"><ShieldCheck size={16} /><span>备份仅在本机生成，不会上传服务器；激活码和设备绑定信息不会包含在压缩包中。</span></div>
        </div>
      </section>
    </div>
  );
}
