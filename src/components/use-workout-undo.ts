"use client";
import { useEffect, useState } from "react";
import type { Draft } from "@/lib/model";
import { sameState } from "@/lib/sync-merge";

type Change = { before: Draft; after: Draft; label: string; group?: string };

/** Keep edits local to this open session and never overwrite an intervening change. */
export function useWorkoutUndo(draft: Draft, save: (next: Draft) => void) {
  const [history, setHistory] = useState<Change[]>([]);
  useEffect(() => setHistory([]), [draft.id]);
  const last = history.at(-1);
  const available = last && sameState(last.after, draft) ? last : undefined;
  function change(next: Draft, label = "Workout edited", group?: string) {
    if (sameState(next, draft)) return;
    setHistory((old) => {
      const previous = old.at(-1);
      const continuous = previous && sameState(previous.after, draft);
      const join =
        continuous && group && group !== "swap" && previous.group === group;
      return [
        ...(continuous ? (join ? old.slice(0, -1) : old) : []),
        { before: join ? previous.before : draft, after: next, label, group },
      ].slice(-20);
    });
    save(next);
  }
  function undo() {
    if (!available) return;
    save(available.before);
    setHistory((old) => old.slice(0, -1));
  }
  return { change, undo, available };
}
