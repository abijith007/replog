"use client";
import { useEffect, useRef, useState, type SetStateAction } from "react";
import { uid, type Routine } from "@/lib/model";
import { readRoutineDraft, serializeRoutineDraft } from "@/lib/routine-drafts";
import { useViewAccount } from "./view-memory";

export function useRoutineDraft(base: Routine | undefined, variation: boolean) {
  const account = useViewAccount();
  const key = `replog-routine-draft:${account}:${variation ? "variation" : "routine"}:${base?.id ?? "new"}`;
  const [initial] = useState(() => {
    let stored = null;
    try {
      stored = readRoutineDraft(localStorage.getItem(key), base);
    } catch {
      /* Private browsing can deny storage. */
    }
    const original: Routine = base
      ? structuredClone(base)
      : {
          id: uid(),
          name: "",
          description: "",
          color: "#f4dacb",
          days: [],
          exercises: [],
        };
    if (!base && stored) original.id = stored.draft.id;
    return { original, stored };
  });
  const [routine, setRoutine] = useState<Routine>(() =>
    initial.stored && !initial.stored.stale
      ? initial.stored.draft
      : initial.original,
  );
  const latest = useRef(routine);
  const [stale, setStale] = useState(
    initial.stored?.stale ? initial.stored.draft : null,
  );
  const [status, setStatus] = useState<"saved" | "memory">(
    initial.stored ? "saved" : "memory",
  );
  const dirty = JSON.stringify(routine) !== JSON.stringify(initial.original);
  function clear() {
    try {
      localStorage.removeItem(key);
    } catch {
      /* The open form remains usable. */
    }
  }
  function change(next: SetStateAction<Routine>) {
    const value = typeof next === "function" ? next(latest.current) : next;
    latest.current = value;
    setRoutine(value);
    if (JSON.stringify(value) === JSON.stringify(initial.original)) {
      clear();
      return;
    }
    try {
      const serialized = serializeRoutineDraft(value, base);
      if (!readRoutineDraft(serialized, base))
        throw new Error("Draft cannot be stored safely");
      localStorage.setItem(key, serialized);
      setStatus("saved");
    } catch {
      setStatus("memory");
    }
  }
  useEffect(() => {
    if (!dirty || status === "saved") return;
    const protect = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty, status]);
  return {
    routine,
    change,
    dirty,
    status,
    stale,
    clear,
    restore: () => {
      if (stale) change(stale);
      setStale(null);
    },
    discardStale: () => {
      clear();
      setStale(null);
    },
  };
}
