"use client";

import { useEffect, useRef } from "react";
import type { Draft, Exercise } from "@/lib/model";
import { nextWorkoutExercise } from "@/lib/training-upgrades";

type Selection = { workoutId: string; exerciseId?: string };
type BridgeWindow = Window & {
  webkit?: {
    messageHandlers?: {
      replogLiveActivity?: { postMessage: (message: string) => void };
    };
  };
};

export function useIOSLiveActivity(
  ready: boolean,
  draft: Draft | null | undefined,
  exercises: Exercise[],
  selection: Selection | null,
  openWorkout: () => void,
) {
  const lastMessage = useRef<string | null>(null);
  const open = useRef(openWorkout);
  open.current = openWorkout;
  const exerciseId =
    selection?.workoutId === draft?.id ? selection?.exerciseId : undefined;
  const name = exercises.find(
    (exercise) =>
      exercise.id ===
      (exerciseId ??
        (draft ? nextWorkoutExercise(draft)?.exerciseId : undefined)),
  )?.name;
  const sets = draft?.exercises.flatMap((entry) => entry.sets) ?? [];
  const message = JSON.stringify(
    draft
      ? {
          id: draft.id,
          startedAt: Date.parse(draft.startedAt),
          exercise:
            name ??
            (sets.length && sets.every((set) => set.done)
              ? "All sets logged"
              : "Choose exercises"),
          completed: sets.filter((set) => set.done).length,
          total: sets.length,
        }
      : null,
  );

  useEffect(() => {
    const bridge = (window as BridgeWindow).webkit?.messageHandlers
      ?.replogLiveActivity;
    if (!ready || !bridge || message === lastMessage.current) return;
    bridge.postMessage(message);
    lastMessage.current = message;
  }, [ready, message]);

  useEffect(() => {
    if (
      !ready ||
      !draft?.id ||
      !(window as BridgeWindow).webkit?.messageHandlers?.replogLiveActivity
    )
      return;
    function resume() {
      if (window.location.hash !== "#live-workout") return;
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
      open.current();
    }
    resume();
    window.addEventListener("hashchange", resume);
    return () => window.removeEventListener("hashchange", resume);
  }, [ready, draft?.id]);
}
