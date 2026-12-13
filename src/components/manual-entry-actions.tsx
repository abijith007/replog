import { Pencil, Plus, Trash2 } from "lucide-react";
import type { AppState } from "@/lib/model";
import { hasManualEntry } from "@/lib/manual-workouts";

export default function ManualEntryActions({
  draft,
  onOpen,
  onDiscard,
  primary = false,
}: {
  draft: AppState["manualDraft"];
  onOpen: () => void;
  onDiscard: () => void;
  primary?: boolean;
}) {
  if (!hasManualEntry(draft))
    return (
      <button
        className={primary ? "btn primary" : "btn secondary"}
        onClick={onOpen}
      >
        <Plus size={16} /> Log workout
      </button>
    );
  return (
    <span className="manual-draft-actions">
      <button className="btn secondary" onClick={onOpen} title={draft.name}>
        <Pencil size={15} /> Resume draft
      </button>
      <button
        className="icon-btn"
        onClick={onDiscard}
        aria-label="Discard draft"
        title="Discard draft"
        aria-haspopup="dialog"
      >
        <Trash2 size={16} />
      </button>
    </span>
  );
}
