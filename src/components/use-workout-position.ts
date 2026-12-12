"use client";
import { useState } from "react";
import type { Draft } from "@/lib/model";
import {
  readWorkoutPosition,
  resolveWorkoutPosition,
  type WorkoutPosition,
} from "@/lib/workout-resume";
import { useViewAccount } from "./view-memory";

/** Cursor state is account- and session-scoped; it never modifies logged values. */
export function useWorkoutPosition(
  draft: Draft | null | undefined,
  enabled = true,
) {
  const account = useViewAccount();
  const key = `replog-workout-position:${account}:${draft?.id ?? "none"}`;
  const read = () => {
    try {
      return enabled
        ? readWorkoutPosition(localStorage.getItem(key), draft)
        : null;
    } catch {
      return null;
    }
  };
  const [saved, setSaved] = useState(() => ({ key, value: read() }));
  const position = draft
    ? resolveWorkoutPosition(draft, saved.key === key ? saved.value : read())
    : null;
  function remember(value: Omit<WorkoutPosition, "workoutId">) {
    if (!enabled || !draft) return;
    const next = resolveWorkoutPosition(draft, {
      ...value,
      workoutId: draft.id,
    });
    if (!next) return;
    setSaved({ key, value: next });
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Live logging stays usable without UI storage. */
    }
  }
  return { position, remember };
}
