import { useCallback, useEffect, useRef, useState } from "react";
import { Columns2, FileUp, Maximize2, PenLine, Sparkles, X } from "lucide-react";

const ANNOUNCEMENT_ID = "reader-2026-12-05";
const STORAGE_KEY = `clarinet-update-dismissed-${ANNOUNCEMENT_ID}`;

function shouldShowAnnouncement() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "true";
  } catch {
    return true;
  }
}

const updates = [
  {
    icon: PenLine,
    title: "文具袋标注",
    description: "圆珠笔、铅笔、钢笔、荧光笔和橡皮擦，多种颜色随手标记。",
  },
  {
    icon: Columns2,
    title: "翻页与多页阅读",
    description: "左右、上下、上下连续翻页，自由组合单页、双页和四页。",
  },
  {
    icon: Maximize2,
    title: "缩放与全屏",
    description: "双击或双指缩放，全屏自适应阅读，适配手机、平板和电脑。",
  },
  {
    icon: FileUp,
    title: "下载后快速收录",
    description: "在曲谱详情页使用“上传已下载谱子”，将文件收入自己的曲谱库。",
  },
];

export function UpdateAnnouncement() {
  const [open, setOpen] = useState(shouldShowAnnouncement);
  const [dontRemind, setDontRemind] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const dismissRef = useRef<() => void>(() => undefined);

  const dismiss = useCallback(() => {
    if (dontRemind) {
      try {
        localStorage.setItem(STORAGE_KEY, "true");
      } catch {
        // The dialog can still close when browser storage is unavailable.
      }
    }
    setOpen(false);
  }, [dontRemind]);

  dismissRef.current = dismiss;

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLButtonElement>("button")?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismissRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])");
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

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="overlay update-announcement-overlay" onMouseDown={(event) => event.target === event.currentTarget && dismiss()}>
      <section
        className="update-announcement"
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-announcement-title"
        aria-describedby="update-announcement-intro"
        ref={dialogRef}
      >
        <div className="update-announcement-accent" />
        <header className="update-announcement-heading">
          <div>
            <span className="mono-label">UPDATE · 2026.12.05</span>
            <h2 id="update-announcement-title">新版谱子阅读器来了</h2>
          </div>
          <button className="icon-button" onClick={dismiss} aria-label="关闭更新公告"><X size={22} /></button>
        </header>
        <p id="update-announcement-intro" className="update-announcement-intro">
          <Sparkles size={18} aria-hidden="true" />
          这次更新，让读谱、标注和整理都更顺手。
        </p>
        <div className="update-announcement-grid">
          {updates.map(({ icon: Icon, title, description }) => (
            <article className="update-announcement-item" key={title}>
              <Icon size={22} aria-hidden="true" />
              <div><h3>{title}</h3><p>{description}</p></div>
            </article>
          ))}
        </div>
        <footer className="update-announcement-footer">
          <label className="update-dont-remind">
            <input type="checkbox" checked={dontRemind} onChange={(event) => setDontRemind(event.target.checked)} />
            <span>不再提醒</span>
          </label>
          <button className="button primary" onClick={dismiss}>我知道了</button>
        </footer>
        <p className="update-announcement-note">勾选“不再提醒”后，本次公告将不在此浏览器自动弹出。</p>
      </section>
    </div>
  );
}
