"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

let openModals = 0;
let previousOverflow = "";
export default function ModalSurface({
  title,
  subtitle,
  children,
  onClose,
  wide = false,
  className = "",
  footer,
  canClose = true,
  closeLabel = "Close dialog",
  focusableBody = false,
}: {
  title: ReactNode;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  className?: string;
  footer?: ReactNode;
  canClose?: boolean;
  closeLabel?: string;
  focusableBody?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    const opener =
      document.activeElement instanceof HTMLElement ||
      document.activeElement instanceof SVGElement
        ? document.activeElement
        : null;
    if (openModals === 0) {
      previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
    }
    openModals++;
    d?.showModal();
    return () => {
      const x = window.scrollX,
        y = window.scrollY;
      d?.close();
      openModals = Math.max(0, openModals - 1);
      if (openModals === 0)
        document.documentElement.style.overflow = previousOverflow;
      const parent = document.querySelector("dialog[open]");
      if (opener?.isConnected && (!parent || parent.contains(opener)))
        opener.focus({ preventScroll: true });
      else if (!parent) {
        const main = document.querySelector("main");
        main?.setAttribute("tabindex", "-1");
        main?.focus({ preventScroll: true });
      }
      window.scrollTo({ left: x, top: y, behavior: "instant" });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={["modal", wide && "wide", className].filter(Boolean).join(" ")}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (canClose) onClose();
      }}
      onClick={(e) => {
        if (canClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-head">
        <div>
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button
          className="icon-btn"
          aria-label={closeLabel}
          disabled={!canClose}
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <div className="modal-body" tabIndex={focusableBody ? 0 : undefined}>{children}</div>
      {footer && <div className="modal-footer">{footer}</div>}
    </dialog>
  );
}
