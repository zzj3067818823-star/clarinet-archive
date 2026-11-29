import { useEffect, useRef, useState } from "react";
import { CheckCircle2, KeyRound, LoaderCircle, LockKeyhole, X } from "lucide-react";

type Props = {
  open: boolean;
  onClose: () => void;
  onActivate: (code: string) => Promise<boolean>;
};

export function ActivationDialog({ open, onClose, onActivate }: Props) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setCode("");
    setError("");
    setPending(false);
    setSucceeded(false);
    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex="0"]');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    const previousOverflow = document.body.style.overflow;
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = previousOverflow; };
  }, [open, onClose, pending]);

  if (!open) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError("");
    if (!code.trim()) { setError("请输入你收到的激活码。"); return; }
    setPending(true);
    try {
      const valid = await onActivate(code);
      if (!valid) setError("激活码不正确，请核对后再试。字母不区分大小写，连字符可以省略。");
      else { setCode(""); setSucceeded(true); }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "暂时无法校验激活码，请稍后重试。");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="overlay activation-overlay" onMouseDown={(event) => event.target === event.currentTarget && !pending && onClose()}>
      <div className="activation-dialog" role="dialog" aria-modal="true" aria-labelledby="activation-title" tabIndex={-1} ref={dialogRef}>
        <div className="dialog-heading">
          <div><span className="mono-label">FULL ACCESS</span><h2 id="activation-title">{succeeded ? "激活成功" : "激活完整功能"}</h2></div>
          <button className="icon-button" onClick={onClose} disabled={pending} aria-label="关闭激活窗口"><X size={20} /></button>
        </div>
        {succeeded ? <div className="activation-success" role="status">
          <CheckCircle2 size={36} />
          <strong>全部功能已在此浏览器解锁</strong>
          <p>现在可以查看和下载文件、收录曲谱、收藏、使用练习台、节拍器及导出功能。</p>
          <button className="button primary" onClick={onClose}>开始使用</button>
        </div> : <form onSubmit={submit} className="activation-form">
          <div className="activation-intro"><LockKeyhole size={24} /><p>你目前可以浏览和搜索曲谱目录。输入激活码后，即可使用全部功能。</p></div>
          <label className="field"><span>激活码</span><input ref={inputRef} value={code} onChange={(event) => setCode(event.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false} disabled={pending} aria-describedby="activation-help" /></label>
          <p id="activation-help" className="activation-help">每个激活码可激活两台设备，手机、平板、电脑均可。同一设备重复激活不占用新名额；首次激活需要联网。清除浏览器数据后可能被识别为新设备。</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose} disabled={pending}>继续参观</button><button className="button primary" disabled={pending}>{pending ? <LoaderCircle className="spin" size={18} /> : <KeyRound size={18} />}{pending ? "正在校验…" : "立即激活"}</button></div>
        </form>}
      </div>
    </div>
  );
}
