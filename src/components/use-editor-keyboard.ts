"use client";
import { useEffect, useState, type RefObject } from "react";
export function useEditorKeyboard(root: RefObject<HTMLDivElement | null>) {
  const [active, setActive] = useState<HTMLInputElement | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    let timer: ReturnType<typeof setTimeout>;
    const viewport = window.visualViewport;
    const reveal = () => {
      const input = document.activeElement;
      const editable =
        input instanceof HTMLInputElement && node.contains(input);
      setActive(editable && input.closest(".correction-sets") ? input : null);
      const inset = viewport
        ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop)
        : 0;
      const open = Boolean(
        editable &&
        (viewport?.scale ?? 1) <= 1.05 &&
        innerWidth <= 760 &&
        inset > 120,
      );
      setKeyboard(open);
      node.style.setProperty(
        "--editor-keyboard-inset",
        `${open ? inset : 0}px`,
      );
      clearTimeout(timer);
      if (!editable || !open) return;
      timer = setTimeout(() => {
        if (document.activeElement !== input) return;
        const rect = input.getBoundingClientRect();
        const top = (viewport?.offsetTop ?? 0) + 60;
        const bottom =
          (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight) - 84;
        const delta =
          rect.bottom > bottom
            ? rect.bottom - bottom
            : rect.top < top
              ? rect.top - top
              : 0;
        if (delta) window.scrollBy({ top: delta, behavior: "instant" });
      }, 80);
    };
    node.addEventListener("focusin", reveal);
    node.addEventListener("focusout", reveal);
    viewport?.addEventListener("resize", reveal);
    viewport?.addEventListener("scroll", reveal);
    return () => {
      clearTimeout(timer);
      node.removeEventListener("focusin", reveal);
      node.removeEventListener("focusout", reveal);
      viewport?.removeEventListener("resize", reveal);
      viewport?.removeEventListener("scroll", reveal);
    };
  }, [root]);
  return { active, keyboard };
}
