"use client";
import { RotateCcw, X } from "lucide-react";

export default function EntryUndo({
  message,
  onUndo,
  onDismiss,
}: {
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="entry-undo" role="status">
      <span>{message}</span>
      <button type="button" className="text-btn" onClick={onUndo}>
        <RotateCcw size={14} /> Undo
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Dismiss undo"
        onClick={onDismiss}
      >
        <X size={14} />
      </button>
    </div>
  );
}
