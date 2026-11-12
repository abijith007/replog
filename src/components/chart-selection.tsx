"use client";
import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import ModalSurface from "./modal-surface";

/** Safari doesn't focus controls on pointer activation before a dialog opens. */
export function focusChartControl(target: HTMLElement | SVGElement) {
  target.focus({ preventScroll: true });
}

export function usePhoneLayout() {
  const [phone, setPhone] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 760px)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(max-width: 760px)");
    const refresh = () => setPhone(query.matches);
    refresh();
    query.addEventListener("change", refresh);
    return () => query.removeEventListener("change", refresh);
  }, []);
  return phone;
}

/** Native top-layer sheets keep a phone chart and its scroll position in place.
 * Desktop keeps an inline inspector. All dialogs share focus and scroll locking.
 */
export default function ChartSelection({
  title,
  onClose,
  closeLabel = "Close chart details",
  children,
  className = "",
}: {
  title: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  children: ReactNode;
  className?: string;
}) {
  const phone = usePhoneLayout();
  if (phone && onClose)
    return (
      <ModalSurface
        title={title}
        onClose={onClose}
        closeLabel={closeLabel}
        className={`chart-selection-panel chart-inspector ${className}`}
      >
        {children}
      </ModalSurface>
    );
  return (
    <div className={`chart-selection-panel ${className}`} aria-live="polite">
      <div className="chart-selection-heading">
        <strong>{title}</strong>
        {onClose && (
          <button
            type="button"
            className="icon-btn"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
