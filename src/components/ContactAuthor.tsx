import { useEffect, useRef, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { useActivation } from "@/providers/activationContext";

const WECHAT_ID = "ZZJ15824968622";

export function ContactAuthor() {
  const { activated } = useActivation();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLButtonElement>("button")?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = panelRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), [tabindex=\"0\"]");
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
    };
  }, [open]);

  if (activated) return null;

  function closePanel() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <>
      <section className="contact-author-bar" aria-label="联系作者">
        <div className="contact-author-icon" aria-hidden="true"><MessageCircle size={23} /></div>
        <div className="contact-author-copy">
          <strong className="contact-long">曲谱、激活与使用问题，联系作者</strong>
          <strong className="contact-short">联系作者</strong>
          <span>微信扫码添加，也可以直接记下微信号</span>
        </div>
        <button
          ref={triggerRef}
          className="contact-author-trigger"
          aria-expanded={open}
          aria-controls="contact-author-panel"
          onClick={() => setOpen(true)}
        >
          <MessageCircle size={20} />
          <span>微信联系作者</span>
        </button>
      </section>

      {open && (
        <div className="contact-popover-overlay" onMouseDown={(event) => event.target === event.currentTarget && closePanel()}>
          <div
            id="contact-author-panel"
            className="contact-author-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-author-title"
            ref={panelRef}
          >
            <div className="contact-panel-accent" />
            <div className="contact-panel-heading">
              <div>
                <span className="mono-label">AUTHOR SUPPORT · WECHAT</span>
                <h2 id="contact-author-title">联系作者</h2>
              </div>
              <button className="icon-button" onClick={closePanel} aria-label="关闭联系作者窗口"><X size={22} /></button>
            </div>
            <p className="contact-panel-intro">曲谱、激活与使用问题，都可以微信沟通</p>
            <div className="contact-qr-frame">
              <img src={`${import.meta.env.BASE_URL}wechat-qr.png`} alt="作者微信二维码，扫码添加好友" width="232" height="342" />
            </div>
            <p className="contact-wechat-id">微信号：<strong>{WECHAT_ID}</strong></p>
            <p className="contact-scan-hint">
              <span aria-hidden="true" />
              手机扫码添加，或记下微信号
            </p>
          </div>
        </div>
      )}
    </>
  );
}
