"use client";
import { useEffect, useRef } from "react";

/** Open a prepared release only after the owner has durably saved its data. */
export default function AppUpdate({
  onSave,
  canReload,
}: {
  onSave: () => Promise<boolean>;
  canReload: () => boolean;
}) {
  const owner = useRef({ onSave, canReload });
  owner.current = { onSave, canReload };
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let checking = false;
    let applying = false;
    let lastCheck = 0;
    let lastAttempt = 0;
    let lastInteraction = Date.now();
    let interactionVersion = 0;
    let pending: string | null = null;
    let stopped = false;
    const currentRelease = document
      .querySelector('meta[name="replog-release"]')
      ?.getAttribute("content");
    const safe = () =>
      !stopped &&
      document.visibilityState === "visible" &&
      Date.now() - lastInteraction >= 2000 &&
      owner.current.canReload() &&
      !document.querySelector('dialog[open], [role="dialog"]') &&
      !document.activeElement?.matches(
        'input, select, textarea, [contenteditable="true"]',
      );
    const apply = async () => {
      if (!pending || applying || !safe() || Date.now() - lastAttempt < 15000)
        return;
      applying = true;
      lastAttempt = Date.now();
      // A keypress or navigation during persistence must cancel the reload.
      const interaction = interactionVersion;
      try {
        if (
          (await owner.current.onSave()) &&
          safe() &&
          interaction === interactionVersion
        ) {
          location.reload();
          return;
        }
      } catch {
        // Keep the current working app if device storage is unavailable.
      }
      applying = false;
    };
    const received = (event: MessageEvent) => {
      if (
        event.data?.type === "REPLOG_UPDATE_READY" &&
        typeof event.data.release === "string" &&
        currentRelease &&
        event.data.release !== currentRelease
      ) {
        pending = event.data.release;
        void apply();
      }
    };
    const check = async () => {
      if (
        stopped ||
        checking ||
        document.visibilityState !== "visible" ||
        Date.now() - lastCheck < 30000
      )
        return;
      checking = true;
      lastCheck = Date.now();
      try {
        const registration = await navigator.serviceWorker.getRegistration("/");
        if (!stopped)
          registration?.active?.postMessage({ type: "CHECK_APP_UPDATE" });
      } catch {
      } finally {
        checking = false;
      }
    };
    const returned = () => {
      if (document.visibilityState !== "visible") return;
      lastCheck = 0;
      lastAttempt = 0;
      void check();
      void apply();
    };
    const interacted = () => {
      lastInteraction = Date.now();
      interactionVersion++;
    };
    navigator.serviceWorker.addEventListener("message", received);
    navigator.serviceWorker.addEventListener("controllerchange", returned);
    window.addEventListener("focus", returned);
    window.addEventListener("pageshow", returned);
    window.addEventListener("online", returned);
    document.addEventListener("visibilitychange", returned);
    document.addEventListener("pointerdown", interacted, true);
    document.addEventListener("keydown", interacted, true);
    document.addEventListener("input", interacted, true);
    const interval = setInterval(check, 300000);
    const idle = setInterval(apply, 1000);
    void check();
    return () => {
      stopped = true;
      clearInterval(interval);
      clearInterval(idle);
      navigator.serviceWorker.removeEventListener("message", received);
      navigator.serviceWorker.removeEventListener("controllerchange", returned);
      window.removeEventListener("focus", returned);
      window.removeEventListener("pageshow", returned);
      window.removeEventListener("online", returned);
      document.removeEventListener("visibilitychange", returned);
      document.removeEventListener("pointerdown", interacted, true);
      document.removeEventListener("keydown", interacted, true);
      document.removeEventListener("input", interacted, true);
    };
  }, []);
  return null;
}
