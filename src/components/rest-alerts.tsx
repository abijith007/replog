"use client";
import { useEffect, useRef, useState } from "react";
import type { AppState } from "@/lib/model";
import {
  enableRestSound,
  playRestSound,
  restAlertDue,
  restSoundReady,
} from "@/lib/rest-alerts";
const defaults = { sound: false, vibration: false, notification: false };
export function useRestAlerts(
  state: AppState | null,
  ownerId: string | undefined,
) {
  const latest = useRef(state);
  latest.current = state;
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!ownerId) return;
    let alive = true,
      memoryKey = "";
    const interval = setInterval(() => {
      const s = latest.current,
        d = s?.draft,
        options = s?.settings.restAlerts;
      if (!d || !options || d.pausedRest) return;
      const end = d.restEndsAt ?? 0,
        key = `replog-rest-alert:${ownerId}:${d.id}`;
      let fired = 0;
      try {
        fired = Number(sessionStorage.getItem(key));
      } catch {}
      if (
        memoryKey === `${key}:${end}` ||
        !restAlertDue(end, Date.now(), fired)
      )
        return;
      memoryKey = `${key}:${end}`;
      try {
        sessionStorage.setItem(key, String(end));
      } catch {}
      if (options.sound) playRestSound();
      if (options.vibration && navigator.vibrate)
        navigator.vibrate([180, 80, 180]);
      if (
        options.notification &&
        "Notification" in window &&
        Notification.permission === "granted"
      )
        void navigator.serviceWorker?.ready
          .then((reg) => {
            if (alive)
              return reg.showNotification("Rest complete", {
                body: "Ready for your next set.",
                icon: "/icon-192.png",
                tag: `replog-rest-${d.id}`,
                silent: !options.sound,
              });
          })
          .catch(() => {});
      if (options.sound || options.vibration || options.notification)
        setNotice("Rest complete. Ready for your next set.");
    }, 500);
    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [ownerId]);
  return { notice, dismiss: () => setNotice("") };
}
export default function RestAlertSettings({
  value,
  onChange,
}: {
  value: AppState["settings"]["restAlerts"];
  onChange: (value: NonNullable<AppState["settings"]["restAlerts"]>) => void;
}) {
  const options = value ?? defaults,
    [status, setStatus] = useState(""),
    [permission, setPermission] = useState(
      typeof Notification === "undefined"
        ? "unsupported"
        : Notification.permission,
    );
  return (
    <section className="card rest-alert-settings">
      <h3>Rest timer alerts</h3>
      <p>
        Get a gentle prompt when your rest ends. Browser or phone settings may
        delay alerts in the background; keep RepLog open for reliable timing.
      </p>
      <div className="preference-checks">
        {(["sound", "vibration", "notification"] as const).map((key) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={options[key]}
              disabled={
                key === "vibration" &&
                typeof navigator !== "undefined" &&
                !("vibrate" in navigator)
              }
              onChange={async (e) => {
                const checked = e.target.checked;
                if (key === "sound" && checked) {
                  const ready = await enableRestSound();
                  setStatus(
                    ready
                      ? "Sound enabled for this tab."
                      : "Sound is blocked in this browser. Try the test button.",
                  );
                }
                onChange({ ...options, [key]: checked });
              }}
            />
            <span>
              <strong>
                {key === "sound"
                  ? "Sound"
                  : key === "vibration"
                    ? "Vibration"
                    : "Browser notification"}
              </strong>
              <small>
                {key === "sound"
                  ? "Enable or test once in each new tab."
                  : key === "vibration"
                    ? "On supported phones."
                    : "Requires permission on this device."}
              </small>
            </span>
          </label>
        ))}
      </div>
      <div className="tool-actions">
        <button
          className="btn secondary"
          onClick={async () => {
            if (await enableRestSound()) {
              playRestSound();
              setStatus("Test sound played.");
            } else setStatus("Sound is unavailable.");
          }}
        >
          Test alert sound
        </button>
        <button
          className="btn secondary"
          disabled={permission === "unsupported" || permission === "denied"}
          onClick={async () => {
            if (!("Notification" in window)) return;
            const result = await Notification.requestPermission();
            setPermission(result);
            setStatus(
              result === "granted"
                ? "Notifications allowed on this device."
                : result === "denied"
                  ? "Notifications blocked. Change this site’s browser permissions to enable them."
                  : "Notification permission was not granted.",
            );
          }}
        >
          Allow notifications
        </button>
      </div>
      {permission === "denied" && (
        <small>
          Notifications are blocked in this browser’s site permissions.
        </small>
      )}
      {options.sound && !restSoundReady() && (
        <small>Use Test alert sound to enable audio in this tab.</small>
      )}
      {status && (
        <p role="status" className="tool-status">
          {status}
        </p>
      )}
    </section>
  );
}
