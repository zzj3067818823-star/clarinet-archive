import { useEffect, useRef } from "react";
import { KeyRound, X } from "lucide-react";

type Props = {
  open: boolean;
  deviceName: string;
  onClose: () => void;
  onConfirm: () => void;
};

export function DeactivationDialog({ open, deviceName, onClose, onConfirm }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])");
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="overlay deactivation-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="activation-dialog deactivation-dialog" role="dialog" aria-modal="true" aria-labelledby="deactivation-title" ref={dialogRef}>
        <div className="dialog-heading">
          <div><span className="mono-label">DEVICE ACCESS</span><h2 id="deactivation-title">取消此设备的激活？</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="关闭取消激活提示"><X size={20} /></button>
        </div>
        <div className="deactivation-content">
          <div className="activation-intro"><KeyRound size={24} /><p>当前设备：{deviceName}。取消后会恢复参观模式，文件、下载、收录和练习台等功能将暂停使用。</p></div>
          <p className="activation-help">这只会退出当前浏览器，不会影响其他已激活设备。之后可以再次输入激活码。</p>
          <div className="dialog-actions">
            <button className="button secondary" onClick={onClose}>保留激活</button>
            <button className="button primary" onClick={onConfirm}>确认取消激活</button>
          </div>
        </div>
      </div>
    </div>
  );
}
