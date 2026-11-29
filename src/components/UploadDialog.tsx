import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, FileUp, Link2, LoaderCircle, ScanLine, Upload, X } from "lucide-react";
import { OPTIONS } from "@contracts/score";
import { trpc } from "@/providers/trpc";
import { saveOfflineScore } from "@/lib/offline";
import { EXAMPLE_SCORES } from "@/lib/examples";
import { recognizeScoreFile } from "@/lib/scoreRecognition";

type Props = { open: boolean; onClose: () => void; onSaved: (message: string) => void };
type Mode = "file" | "link";

const initial = {
  title: "",
  originalTitle: "",
  composer: "",
  catalogue: "",
  period: "古典",
  genre: "奏鸣曲",
  instrumentation: "单簧管与钢琴",
  clarinetType: "未特别注明",
  relation: "原作",
  difficulty: "未评定",
  fileRole: "完整乐谱",
  sourceName: "个人收录",
  sourceUrl: "",
  license: "",
  notes: "",
};

const requiredLabels: Partial<Record<keyof typeof initial, string>> = {
  title: "作品中文名",
  composer: "作曲家",
  sourceName: "来源名称",
  license: "版权或许可状态",
};

const acceptedExtensions = ["pdf", "xml", "musicxml", "mxl", "mscz", "mscx"];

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

export function UploadDialog({ open, onClose, onSaved }: Props) {
  const [mode, setMode] = useState<Mode>("file");
  const [form, setForm] = useState(initial);
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [offlineOnly, setOfflineOnly] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [recognizing, setRecognizing] = useState(false);
  const [recognizedFields, setRecognizedFields] = useState<string[]>([]);
  const [recognitionNote, setRecognitionNote] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const recognitionId = useRef(0);
  const utils = trpc.useUtils();
  const upload = trpc.scores.upload.useMutation();
  const addLink = trpc.scores.addLink.useMutation();
  const pending = upload.isPending || addLink.isPending || recognizing;
  const missingRequired = (Object.keys(requiredLabels) as (keyof typeof initial)[]).filter((key) => !form[key].trim());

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
  const set = (key: keyof typeof initial, value: string) => {
    setForm((old) => ({ ...old, [key]: value }));
    setRecognizedFields((old) => old.filter((field) => field !== key));
  };
  const select = (key: keyof typeof OPTIONS, label: string) => (
    <label className="field" key={key}>
      <span>{label}</span>
      <select value={form[key]} onChange={(event) => set(key, event.target.value)}>
        {OPTIONS[key].map((option) => <option key={option}>{option}</option>)}
      </select>
    </label>
  );
  const fieldClass = (key: keyof typeof initial, wide = false) => `field ${wide ? "wide" : ""} ${missingRequired.includes(key) && file ? "needs-attention" : ""} ${recognizedFields.includes(key) ? "was-recognized" : ""}`;

  async function chooseFile(candidate: File | null) {
    const validationError = validateFile(candidate);
    const currentRecognition = ++recognitionId.current;
    setError(validationError);
    setFile(validationError ? null : candidate);
    setRecognizedFields([]);
    setRecognitionNote("");
    if (validationError || !candidate) { setRecognizing(false); return; }
    setRecognizing(true);
    try {
      const result = await recognizeScoreFile(candidate, EXAMPLE_SCORES);
      if (currentRecognition !== recognitionId.current) return;
      const entries = Object.entries(result.fields).filter((entry): entry is [keyof typeof initial, string] => {
        const [key, value] = entry;
        return key in initial && typeof value === "string" && Boolean(value.trim());
      });
      setForm((old) => ({ ...old, ...Object.fromEntries(entries) }));
      setRecognizedFields(entries.map(([key]) => key));
      const recognitionLabels: Record<string, string> = { title: "作品名", originalTitle: "原文标题", composer: "作曲家", catalogue: "作品号", license: "版权信息" };
      const labels = entries.map(([key]) => recognitionLabels[key] ?? "分类信息");
      setRecognitionNote(result.contentError
        ? "文件内容未能完整解析，已根据文件名和内置目录尽量填写。"
        : entries.length ? `已自动识别：${[...new Set(labels)].join("、")}。请核对后保存。` : "未能可靠识别作品信息，请手动完善带星号的内容。");
    } catch {
      if (currentRecognition === recognitionId.current) setRecognitionNote("未能自动识别这份文件，请手动完善带星号的内容。");
    } finally {
      if (currentRecognition === recognitionId.current) setRecognizing(false);
    }
  }

  function changeMode(nextMode: Mode) {
    recognitionId.current += 1;
    setRecognizing(false);
    setMode(nextMode);
    setError("");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (missingRequired.length) return setError(`请先完善带星号的信息：${missingRequired.map((key) => requiredLabels[key]).join("、")}。`);
    if (!confirmed) return setError("请先确认你有权保存或分享该内容，并已如实填写许可状态。");
    const savedLocally = offlineOnly;

    if (mode === "file") {
      const validationError = validateFile(file);
      if (validationError) return setError(validationError);
      try {
        if (offlineOnly) await saveOfflineScore({ ...form }, file!);
        else await upload.mutateAsync({ ...form, fileName: file!.name, mimeType: file!.type || "application/octet-stream", contentBase64: await toBase64(file!) });
      } catch (reason) {
        return setError(reason instanceof Error ? reason.message : "上传失败，请稍后重试。");
      }
    } else {
      if (!form.sourceUrl) return setError("收录来源链接时，必须填写有效的原页面地址。");
      try {
        if (offlineOnly) await saveOfflineScore({ ...form, fileRole: "来源目录" });
        else await addLink.mutateAsync({ ...form, fileRole: "来源目录" });
      } catch (reason) {
        return setError(reason instanceof Error ? reason.message : "保存失败，请稍后重试。");
      }
    }

    if (!savedLocally) await utils.scores.invalidate();
    onSaved(savedLocally ? `${mode === "file" ? "曲谱" : "来源条目"}已保存到本机，可离线使用` : mode === "file" ? "曲谱已上传并加入曲谱库" : "来源条目已加入公开曲谱库");
    setForm(initial);
    setFile(null);
    setConfirmed(false);
    setOfflineOnly(true);
    setRecognizedFields([]);
    setRecognitionNote("");
    onClose();
  }

  return (
    <div className="overlay" onMouseDown={(event) => event.target === event.currentTarget && !pending && onClose()}>
      <div className="upload-dialog" role="dialog" aria-modal="true" aria-labelledby="upload-title" tabIndex={-1} ref={dialogRef}>
        <div className="dialog-heading"><div><span className="mono-label">NEW ACQUISITION</span><h2 id="upload-title">收录一份曲谱</h2></div><button className="icon-button" onClick={onClose} disabled={pending} aria-label="关闭"><X size={20} /></button></div>
        <div className="mode-tabs" role="tablist" aria-label="收录方式">
          <button role="tab" aria-selected={mode === "file"} className={mode === "file" ? "active" : ""} onClick={() => changeMode("file")}><FileUp size={17} />上传文件</button>
          <button role="tab" aria-selected={mode === "link"} className={mode === "link" ? "active" : ""} onClick={() => changeMode("link")}><Link2 size={17} />收录来源链接</button>
        </div>
        <form onSubmit={submit} className="upload-form">
          {mode === "file" ? <>
            <label className={`dropzone ${file ? "has-file" : ""} ${dragging ? "is-dragging" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void chooseFile(event.dataTransfer.files?.[0] ?? null); }}>
              <Upload size={24} /><strong>{file ? file.name : "点击选择或拖入曲谱文件"}</strong><span>{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB · 支持 PDF、MusicXML、MXL、MuseScore` : "单文件不超过 20 MB"}</span>
              <input type="file" accept=".pdf,.xml,.musicxml,.mxl,.mscz,.mscx" onChange={(event) => void chooseFile(event.target.files?.[0] ?? null)} />
            </label>
            {file && <div className={`recognition-status ${missingRequired.length && !recognizing ? "has-missing" : ""}`} role="status">
              {recognizing ? <LoaderCircle className="spin" size={19} /> : missingRequired.length ? <AlertCircle size={19} /> : <CheckCircle2 size={19} />}
              <div><strong>{recognizing ? "正在自动识别带星号的信息…" : missingRequired.length ? `还需完善：${missingRequired.map((key) => requiredLabels[key]).join("、")}` : "带星号的信息已填写"}</strong><p>{recognizing ? "会读取文件名、PDF 首页和 MusicXML 元数据，并与内置目录核对。" : recognitionNote || "请核对自动填写的内容；不准确的地方可以直接修改。"}</p></div>
            </div>}
            {!file && <p className="recognition-hint"><ScanLine size={16} />选择文件后会自动识别必填信息；无法可靠识别的字段会提醒你补充。</p>}
          </> : <p className="form-note">适合收录 IMSLP 等网站的公开目录。这里保存作品信息和链接，不会自动复制原站文件。</p>}
          <div className="form-grid">
            <label className={fieldClass("title", true)}><span>作品中文名 *</span><input required value={form.title} onChange={(event) => set("title", event.target.value)} placeholder="例如：A 大调单簧管协奏曲" /></label>
            <label className="field wide"><span>原文标题</span><input value={form.originalTitle} onChange={(event) => set("originalTitle", event.target.value)} placeholder="Clarinet Concerto in A major" /></label>
            <label className={fieldClass("composer")}><span>作曲家 *</span><input required value={form.composer} onChange={(event) => set("composer", event.target.value)} /></label>
            <label className="field"><span>作品号</span><input value={form.catalogue} onChange={(event) => set("catalogue", event.target.value)} placeholder="K.622 / Op.73" /></label>
            {select("instrumentation", "演奏形式")}{select("genre", "体裁")}{select("period", "时期")}{select("clarinetType", "单簧管类型")}{select("relation", "原作关系")}{select("difficulty", "难度")}{mode === "file" && select("fileRole", "文件类型")}
            <label className={fieldClass("sourceName")}><span>来源名称 *</span><input required value={form.sourceName} onChange={(event) => set("sourceName", event.target.value)} placeholder="IMSLP / 个人收录" /></label>
            <label className="field wide"><span>来源链接 {mode === "link" ? "*" : ""}</span><input type="url" required={mode === "link"} value={form.sourceUrl} onChange={(event) => set("sourceUrl", event.target.value)} placeholder="https://" /></label>
            <label className={fieldClass("license", true)}><span>版权或许可状态 *</span><input required value={form.license} onChange={(event) => set("license", event.target.value)} placeholder="例如：CC BY-SA 4.0；公有领域；权利状态待确认" /></label>
            <label className="field wide"><span>版本与备注</span><textarea value={form.notes} onChange={(event) => set("notes", event.target.value)} placeholder="出版社、编辑者、分谱信息等" rows={3} /></label>
          </div>
          <label className="rights-check offline-choice"><input type="checkbox" checked={offlineOnly} onChange={(event) => setOfflineOnly(event.target.checked)} /><span><strong>仅保存在本机，支持离线使用。</strong>{mode === "file" ? "不上传到公开曲谱库；清除浏览器数据或更换设备前请先备份。" : "来源条目只保存到当前浏览器，不会写入公开曲谱库。"}</span></label>
          {!offlineOnly && <p className="form-note">将写入当前部署的公开曲谱库，需要可用的服务器、数据库及相应存储配置。</p>}
          <label className="rights-check"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>我确认有权保存或分享此内容，并理解仍需遵守对应作品的版权及许可条款。</span></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose} disabled={pending}>取消</button><button className="button primary" disabled={pending}>{pending ? <LoaderCircle className="spin" size={18} /> : <Upload size={18} />}{recognizing ? "正在识别…" : upload.isPending || addLink.isPending ? "正在保存…" : offlineOnly ? "保存到本机" : "保存到公开曲谱库"}</button></div>
        </form>
      </div>
    </div>
  );
}
