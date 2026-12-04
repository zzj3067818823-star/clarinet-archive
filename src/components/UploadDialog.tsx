import { useEffect, useRef, useState } from "react";
import { AlertCircle, BookOpenCheck, CheckCircle2, FileUp, Link2, LoaderCircle, ScanLine, Upload, X } from "lucide-react";
import { OPTIONS, type ScoreView } from "@contracts/score";
import { trpc } from "@/providers/trpc";
import { saveOfflineScore } from "@/lib/offline";
import { EXAMPLE_SCORES } from "@/lib/examples";
import { recognizeScoreFile } from "@/lib/scoreRecognition";
import { formatScoreTitle } from "@/lib/catalogue";
import { createUploadForm, EMPTY_UPLOAD_FORM, type ScoreUploadForm } from "@/lib/uploadPrefill";

type Props = { open: boolean; onClose: () => void; onSaved: (message: string) => void; prefillScore?: ScoreView | null };
type Mode = "file" | "link";

const initial = EMPTY_UPLOAD_FORM;
type ScoreForm = ScoreUploadForm;
type QueueItem = {
  key: string;
  file: File;
  form: ScoreForm;
  recognizedFields: (keyof ScoreForm)[];
  recognitionNote: string;
  recognizing: boolean;
};

const requiredLabels: Partial<Record<keyof ScoreForm, string>> = {
  title: "作品中文名",
  composer: "作曲家",
  sourceName: "来源名称",
};
const requiredKeys = Object.keys(requiredLabels) as (keyof ScoreForm)[];
const acceptedExtensions = ["pdf", "xml", "musicxml", "mxl", "mscz", "mscx"];
let nextFileKey = 0;

function missingRequiredFor(form: ScoreForm) {
  return requiredKeys.filter((key) => !form[key].trim());
}

function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsDataURL(file);
  });
}

function validateFile(candidate: File | null) {
  if (!candidate) return "请选择一个曲谱文件。";
  if (candidate.size === 0) return "不能导入空文件。";
  if (candidate.size > 20 * 1024 * 1024) return "文件不能超过 20 MB。";
  const extension = candidate.name.split(".").pop()?.toLowerCase() ?? "";
  if (!acceptedExtensions.includes(extension)) return "仅支持 PDF、MusicXML、MXL 和 MuseScore 文件。";
  return "";
}

export function UploadDialog({ open, onClose, onSaved, prefillScore = null }: Props) {
  const [mode, setMode] = useState<Mode>("file");
  const [linkForm, setLinkForm] = useState(() => createUploadForm(prefillScore));
  const [items, setItems] = useState<QueueItem[]>([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [offlineOnly, setOfflineOnly] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const utils = trpc.useUtils();
  const upload = trpc.scores.upload.useMutation();
  const addLink = trpc.scores.addLink.useMutation();
  const currentItem = items.find((item) => item.key === selectedKey) ?? null;
  const recognizing = items.some((item) => item.recognizing);
  const pending = saving || recognizing || addLink.isPending || upload.isPending;
  const form = mode === "file" ? currentItem?.form ?? initial : linkForm;
  const recognizedFields = mode === "file" ? currentItem?.recognizedFields ?? [] : [];
  const missingRequired = mode === "file" && !currentItem ? [] : missingRequiredFor(form);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, pending, onClose]);

  if (!open) return null;

  function updateItem(key: string, patch: Partial<QueueItem>) {
    setItems((old) => old.map((item) => item.key === key ? { ...item, ...patch } : item));
  }

  function set(key: keyof ScoreForm, value: string) {
    if (mode === "file") {
      setItems((old) => old.map((item) => item.key === selectedKey ? {
        ...item,
        form: { ...item.form, [key]: value },
        recognizedFields: item.recognizedFields.filter((field) => field !== key),
      } : item));
    } else {
      setLinkForm((old) => ({ ...old, [key]: value }));
    }
  }

  function select(key: keyof typeof OPTIONS, label: string) {
    return (
      <label className="field" key={key}>
        <span>{label}</span>
        <select value={form[key]} onChange={(event) => set(key, event.target.value)}>
          {OPTIONS[key].map((option) => <option key={option}>{option}</option>)}
        </select>
      </label>
    );
  }

  function fieldClass(key: keyof ScoreForm, wide = false) {
    const showMissing = mode === "link" || Boolean(currentItem);
    return `field ${wide ? "wide" : ""} ${showMissing && missingRequired.includes(key) ? "needs-attention" : ""} ${recognizedFields.includes(key) ? "was-recognized" : ""}`;
  }

  async function chooseFiles(candidates: File[]) {
    if (pending || !candidates.length) return;
    const additions: QueueItem[] = [];
    const rejected: string[] = [];
    for (const file of candidates) {
      const validationError = validateFile(file);
      if (validationError) {
        rejected.push(`${file.name}：${validationError}`);
        continue;
      }
      additions.push({
        key: `${Date.now()}-${nextFileKey++}`,
        file,
        form: createUploadForm(prefillScore),
        recognizedFields: [],
        recognitionNote: "等待自动识别…",
        recognizing: true,
      });
    }
    if (additions.length) {
      setItems((old) => [...old, ...additions]);
      setSelectedKey(additions[0].key);
    }
    setError(rejected.join("\n"));

    // Parse one file at a time to avoid loading several large PDFs into memory together.
    for (const item of additions) {
      updateItem(item.key, { recognitionNote: "正在读取文件名、曲谱内容和内置目录…" });
      try {
        const result = await recognizeScoreFile(item.file, EXAMPLE_SCORES);
        const entries = Object.entries(result.fields).filter((entry): entry is [keyof ScoreForm, string] => {
          const [key, value] = entry;
          return key in initial && typeof value === "string" && Boolean(value.trim());
        });
        const recognitionLabels: Record<string, string> = { title: "作品名", originalTitle: "原文标题", composer: "作曲家", catalogue: "作品号", license: "版权信息" };
        const labels = entries.map(([key]) => recognitionLabels[key] ?? "分类信息");
        setItems((old) => old.map((queued) => {
          if (queued.key !== item.key) return queued;
          // Detail-page metadata is the user's chosen catalogue entry. Recognition
          // may fill its blanks, but must not replace it with weaker PDF metadata.
          const applicableEntries = prefillScore
            ? entries.filter(([key]) => !queued.form[key].trim())
            : entries;
          return {
            ...queued,
            form: { ...queued.form, ...Object.fromEntries(applicableEntries) },
            recognizedFields: applicableEntries.map(([key]) => key),
            recognizing: false,
            recognitionNote: result.contentError
              ? "文件内容未能完整解析，已根据文件名和内置目录尽量填写。"
              : prefillScore
                ? applicableEntries.length ? "已保留当前作品信息，并自动补充空白项。请核对后保存。" : "已保留当前作品与来源信息，请核对后保存。"
                : entries.length ? `已自动识别：${[...new Set(labels)].join("、")}。请核对后保存。` : "未能可靠识别作品信息，请手动完善带星号的内容。",
          };
        }));
      } catch {
        updateItem(item.key, { recognizing: false, recognitionNote: "未能自动识别这份文件，请手动完善带星号的内容。" });
      }
    }
  }

  function removeItem(key: string) {
    if (pending) return;
    const remaining = items.filter((item) => item.key !== key);
    setItems(remaining);
    if (selectedKey === key) setSelectedKey(remaining[0]?.key ?? "");
    setError("");
  }

  function changeMode(nextMode: Mode) {
    if (pending) return;
    setMode(nextMode);
    setError("");
  }

  function resetAndClose() {
    setLinkForm(createUploadForm(prefillScore));
    setItems([]);
    setSelectedKey("");
    setConfirmed(false);
    setOfflineOnly(true);
    setError("");
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError("");

    if (mode === "link") {
      const linkMissing = missingRequiredFor(linkForm);
      if (linkMissing.length) return setError(`请先完善带星号的信息：${linkMissing.map((key) => requiredLabels[key]).join("、")}。`);
      if (!linkForm.sourceUrl) return setError("收录来源链接时，必须填写有效的原页面地址。");
      if (!confirmed) return setError("请先确认你有权保存或分享该内容，并理解对应作品的版权及许可条款。");
      setSaving(true);
      try {
        if (offlineOnly) await saveOfflineScore({ ...linkForm, fileRole: "来源目录" });
        else await addLink.mutateAsync({ ...linkForm, fileRole: "来源目录" });
        if (!offlineOnly) await utils.scores.invalidate();
        onSaved(offlineOnly ? "来源条目已保存到本机，可离线使用" : "来源条目已加入公开曲谱库");
        resetAndClose();
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "保存失败，请稍后重试。");
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!items.length) return setError("请先选择一份或多份曲谱文件。");
    const invalidItem = items.find((item) => validateFile(item.file));
    if (invalidItem) {
      setSelectedKey(invalidItem.key);
      return setError(`${invalidItem.file.name}：${validateFile(invalidItem.file)}`);
    }
    const incompleteItem = items.find((item) => missingRequiredFor(item.form).length);
    if (incompleteItem) {
      const missing = missingRequiredFor(incompleteItem.form);
      setSelectedKey(incompleteItem.key);
      return setError(`${incompleteItem.file.name}：请先完善 ${missing.map((key) => requiredLabels[key]).join("、")}。`);
    }
    if (!confirmed) return setError("请先确认你有权保存或分享本批内容，并理解对应作品的版权及许可条款。");

    setSaving(true);
    let savedCount = 0;
    const failures: { key: string; fileName: string; message: string }[] = [];
    for (const item of items) {
      try {
        if (offlineOnly) {
          await saveOfflineScore({ ...item.form }, item.file);
        } else {
          await upload.mutateAsync({
            ...item.form,
            fileName: item.file.name,
            mimeType: item.file.type || "application/octet-stream",
            contentBase64: await toBase64(item.file),
          });
        }
        savedCount += 1;
      } catch (reason) {
        failures.push({
          key: item.key,
          fileName: item.file.name,
          message: reason instanceof Error ? reason.message : "保存失败，请稍后重试。",
        });
      }
    }

    if (savedCount) {
      if (!offlineOnly) await utils.scores.invalidate();
      onSaved(offlineOnly ? `${savedCount} 份曲谱已保存到本机，可离线使用` : `${savedCount} 份曲谱已上传并加入曲谱库`);
    }
    if (failures.length) {
      const failedKeys = new Set(failures.map((failure) => failure.key));
      setItems((old) => old.filter((item) => failedKeys.has(item.key)));
      setSelectedKey(failures[0].key);
      setError([
        `${savedCount ? `已保存 ${savedCount} 份；` : ""}${failures.length} 份未保存，请检查后可重试：`,
        ...failures.map((failure) => `${failure.fileName}：${failure.message}`),
      ].join("\n"));
      setSaving(false);
      return;
    }
    resetAndClose();
    setSaving(false);
  }

  const saveCount = mode === "file" && items.length > 1 ? ` ${items.length} 份` : "";

  return (
    <div className="overlay" onMouseDown={(event) => event.target === event.currentTarget && !pending && onClose()}>
      <div className="upload-dialog" role="dialog" aria-modal="true" aria-labelledby="upload-title" tabIndex={-1} ref={dialogRef}>
        <div className="dialog-heading"><div><span className="mono-label">NEW ACQUISITION</span><h2 id="upload-title">收录曲谱</h2></div><button className="icon-button" onClick={onClose} disabled={pending} aria-label="关闭"><X size={20} /></button></div>
        <div className="mode-tabs" role="tablist" aria-label="收录方式">
          <button role="tab" aria-selected={mode === "file"} className={mode === "file" ? "active" : ""} onClick={() => changeMode("file")} disabled={pending}><FileUp size={17} />上传文件</button>
          <button role="tab" aria-selected={mode === "link"} className={mode === "link" ? "active" : ""} onClick={() => changeMode("link")} disabled={pending}><Link2 size={17} />收录来源链接</button>
        </div>
        <form onSubmit={submit} className="upload-form">
          {prefillScore && <div className="upload-prefill-notice" role="status">
            <BookOpenCheck size={22} />
            <div><strong>正在收录：{formatScoreTitle(prefillScore)}</strong><p>已带入作品、作曲家与来源信息。请选择刚下载到设备的曲谱文件，核对后保存，无需返回首页重新填写。</p></div>
          </div>}
          {mode === "file" ? <>
            <label className={`dropzone ${items.length ? "has-file" : ""} ${dragging ? "is-dragging" : ""}`} aria-disabled={pending} onDragOver={(event) => { event.preventDefault(); if (!pending) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void chooseFiles(Array.from(event.dataTransfer.files)); }}>
              <Upload size={24} /><strong>{items.length ? `继续添加曲谱（已选 ${items.length} 份）` : "点击选择或拖入曲谱文件（可多选）"}</strong><span>每份不超过 20 MB · 支持 PDF、MusicXML、MXL、MuseScore</span>
              <input type="file" multiple disabled={pending} accept=".pdf,.xml,.musicxml,.mxl,.mscz,.mscx" onChange={(event) => { void chooseFiles(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
            </label>
            {items.length > 0 && <div className="upload-queue" aria-label="待保存曲谱列表">
              <div className="queue-heading"><strong>本批 {items.length} 份曲谱</strong><span>点击文件名，逐项核对或修改</span></div>
              <div className="queue-list">
                {items.map((item) => {
                  const missing = missingRequiredFor(item.form);
                  return <div className={`queue-row ${item.key === selectedKey ? "active" : ""}`} key={item.key}>
                    <button type="button" className="queue-select" onClick={() => setSelectedKey(item.key)} disabled={saving} aria-pressed={item.key === selectedKey}>
                      <span className="queue-file-icon">{item.recognizing ? <LoaderCircle className="spin" size={17} /> : missing.length ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}</span>
                      <span className="queue-file-copy"><strong>{item.file.name}</strong><small>{item.recognizing ? item.recognitionNote : missing.length ? `需补充：${missing.map((key) => requiredLabels[key]).join("、")}` : "已就绪 · 请核对信息"}</small></span>
                    </button>
                    <button type="button" className="queue-remove" onClick={() => removeItem(item.key)} disabled={pending} aria-label={`移除 ${item.file.name}`}><X size={16} /></button>
                  </div>;
                })}
              </div>
            </div>}
            {currentItem && <div className={`recognition-status ${missingRequired.length && !currentItem.recognizing ? "has-missing" : ""}`} role="status">
              {currentItem.recognizing ? <LoaderCircle className="spin" size={19} /> : missingRequired.length ? <AlertCircle size={19} /> : <CheckCircle2 size={19} />}
              <div><strong>{currentItem.recognizing ? "正在自动识别带星号的信息…" : missingRequired.length ? `还需完善：${missingRequired.map((key) => requiredLabels[key]).join("、")}` : "必填信息已填写"}</strong><p>{currentItem.recognizing ? "多份文件会按顺序识别，减少手机内存占用。识别期间可点击其他文件名查看队列。" : currentItem.recognitionNote || "请核对自动填写的内容；不准确的地方可以直接修改。"}</p></div>
            </div>}
            {!items.length && <p className="recognition-hint"><ScanLine size={16} />可一次选择多份文件；每份都会独立识别，无法可靠识别的字段会提醒你补充。</p>}
          </> : <p className="form-note">适合收录 IMSLP 等网站的公开目录。这里保存作品信息和链接，不会自动复制原站文件。</p>}
          {(mode === "link" || currentItem) && <fieldset className="upload-fields" disabled={saving || (mode === "file" && Boolean(currentItem?.recognizing))}>
            <div className="form-grid">
              <label className={fieldClass("title", true)}><span>作品中文名 *</span><input required value={form.title} onChange={(event) => set("title", event.target.value)} placeholder="例如：A 大调单簧管协奏曲" /></label>
              <label className="field wide"><span>原文标题</span><input value={form.originalTitle} onChange={(event) => set("originalTitle", event.target.value)} placeholder="Clarinet Concerto in A major" /></label>
              <label className={fieldClass("composer")}><span>作曲家 *</span><input required value={form.composer} onChange={(event) => set("composer", event.target.value)} /></label>
              <label className="field"><span>作品号</span><input value={form.catalogue} onChange={(event) => set("catalogue", event.target.value)} placeholder="K.622 / Op.73" /></label>
              {select("instrumentation", "演奏形式")}{select("genre", "体裁")}{select("period", "时期")}{select("clarinetType", "单簧管类型")}{select("relation", "原作关系")}{select("difficulty", "难度")}{mode === "file" && select("fileRole", "文件类型")}
              <label className={fieldClass("sourceName")}><span>来源名称 *</span><input required value={form.sourceName} onChange={(event) => set("sourceName", event.target.value)} placeholder="IMSLP / 个人收录" /></label>
              <label className="field wide"><span>来源链接 {mode === "link" ? "*" : ""}</span><input type="url" required={mode === "link"} value={form.sourceUrl} onChange={(event) => set("sourceUrl", event.target.value)} placeholder="https://" /></label>
              <label className={fieldClass("license", true)}><span>版权或许可状态（选填）</span><input value={form.license} onChange={(event) => set("license", event.target.value)} placeholder="例如：CC BY-SA 4.0；公有领域；权利状态待确认" /></label>
              <label className="field wide"><span>版本与备注</span><textarea value={form.notes} onChange={(event) => set("notes", event.target.value)} placeholder="出版社、编辑者、分谱信息等" rows={3} /></label>
            </div>
          </fieldset>}
          <label className="rights-check offline-choice"><input type="checkbox" disabled={saving} checked={offlineOnly} onChange={(event) => setOfflineOnly(event.target.checked)} /><span><strong>仅保存在本机，支持离线使用。</strong>{mode === "file" ? "不上传到公开曲谱库；清除浏览器数据或更换设备前请先备份。" : "来源条目只保存到当前浏览器，不会写入公开曲谱库。"}</span></label>
          {!offlineOnly && <p className="form-note">将写入当前部署的公开曲谱库，需要可用的服务器、数据库及相应存储配置。</p>}
          <label className="rights-check"><input type="checkbox" disabled={saving} checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>我确认有权保存或分享此内容，并理解仍需遵守对应作品的版权及许可条款。</span></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose} disabled={pending}>取消</button><button className="button primary" disabled={pending}>{pending ? <LoaderCircle className="spin" size={18} /> : <Upload size={18} />}{recognizing ? "正在逐份识别…" : saving ? "正在逐份保存…" : offlineOnly ? `保存${saveCount}到本机` : `保存${saveCount}到公开曲谱库`}</button></div>
        </form>
      </div>
    </div>
  );
}
