"use client";

import { useEffect, useState } from "react";
import { useViewState } from "./view-memory";

export function useScreenAwake(live: boolean) {
  const [enabled, setEnabled] = useViewState(
    "keep-workout-screen-awake",
    false,
    true,
  );
  const [active, setActive] = useState(false);
  const supported = typeof navigator !== "undefined" && "wakeLock" in navigator;

  useEffect(() => {
    setActive(false);
    if (!live || !enabled || !supported) return;

    let stopped = false;
    let requesting = false;
    let lock: WakeLockSentinel | null = null;
    const visible = () => document.visibilityState === "visible";

    async function request() {
      if (stopped || !visible() || requesting || (lock && !lock.released))
        return;
      requesting = true;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped || !visible()) {
          await next.release();
          return;
        }
        lock = next;
        setActive(!next.released);
        next.addEventListener(
          "release",
          () => {
            if (!stopped && lock === next) setActive(false);
          },
          { once: true },
        );
      } catch {
        if (!stopped) setActive(false);
      } finally {
        requesting = false;
      }
    }

    function syncVisibility() {
      if (visible()) {
        void request();
        return;
      }
      const previous = lock;
      lock = null;
      setActive(false);
      void previous?.release().catch(() => {});
    }
    document.addEventListener("visibilitychange", syncVisibility);
    void request();
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", syncVisibility);
      void lock?.release().catch(() => {});
    };
  }, [live, enabled, supported]);

  return { enabled, setEnabled, active, supported };
}
