import { stateSchema, type AppState } from "./model";
import { mergeTrainingStates, sameState } from "./sync-merge";
import { uid } from "./id";
import { recoverWorkoutIdentities } from "./workout-persistence";
export type LocalUser = {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  avatarVersion?: string | null;
};
export type LocalProfile = {
  user: LocalUser;
  state: AppState;
  baseVersion: number;
  baseState?: AppState;
  pending: boolean;
  savedAt: string;
  syncedAt?: string;
};
let opening: Promise<IDBDatabase> | undefined;
function database() {
  if (!opening)
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("replog-device", 2);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("profiles"))
          request.result.createObjectStore("profiles", { keyPath: "user.id" });
        if (!request.result.objectStoreNames.contains("meta"))
          request.result.createObjectStore("meta");
        if (!request.result.objectStoreNames.contains("snapshots"))
          request.result.createObjectStore("snapshots", { keyPath: "key" });
      };
      request.onerror = () => {
        opening = undefined;
        reject(request.error ?? new Error("Device storage is unavailable."));
      };
      request.onblocked = () => {
        opening = undefined;
        reject(
          new Error("Close another RepLog tab to prepare device storage."),
        );
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close();
          opening = undefined;
        };
        resolve(request.result);
      };
    });
  return opening;
}
let tabId: string | undefined;
function currentTab() {
  if (!tabId) {
    try {
      tabId = sessionStorage.getItem("replog-tab") ?? uid();
      sessionStorage.setItem("replog-tab", tabId);
    } catch {
      tabId = uid();
    }
  }
  return tabId;
}
let writes: Promise<unknown> = Promise.resolve();
export type SyncRecovery = {
  createdAt: string;
  local: AppState;
  remote: AppState;
  version: number;
};

export function saveSyncRecovery(
  userId: string,
  recovery: SyncRecovery,
): Promise<void> {
  const job = writes
    .catch(() => {})
    .then(async () => {
      const db = await database();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("meta", "readwrite");
        tx.objectStore("meta").put(recovery, `sync-recovery:${userId}`);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error("Unable to save the recovery copy."));
        tx.onabort = () =>
          reject(tx.error ?? new Error("Recovery copy was interrupted."));
      });
    });
  writes = job;
  return job;
}
export async function readSyncRecovery(userId: string) {
  await writes.catch(() => {});
  return read<SyncRecovery>("meta", `sync-recovery:${userId}`);
}
export function saveLocalProfile(profile: LocalProfile): Promise<void> {
  const operation = async () => {
    const db = await database();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["snapshots", "meta"], "readwrite");
      const key = `${profile.user.id}:${currentTab()}`;
      tx.objectStore("snapshots").put({ ...profile, key });
      tx.objectStore("meta").put(key, "activeSnapshot");
      tx.objectStore("meta").put(key, `user:${profile.user.id}`);
      try {
        sessionStorage.setItem("replog-active-user", profile.user.id);
      } catch {}
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          tx.error ?? new Error("Your device could not save these changes."),
        );
      tx.onabort = () =>
        reject(
          tx.error ?? new Error("Your device could not save these changes."),
        );
    });
  };
  const job = writes.catch(() => {}).then(operation);
  writes = job;
  return job;
}
async function read<T>(
  store: string,
  key: IDBValidKey,
): Promise<T | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function readLocalProfile(
  userId?: string,
): Promise<LocalProfile | undefined> {
  await writes.catch(() => {});
  let id = userId;
  try {
    id ??= sessionStorage.getItem("replog-active-user") ?? undefined;
  } catch {}
  let value: LocalProfile | undefined;
  if (id)
    value = await read<LocalProfile>("snapshots", `${id}:${currentTab()}`);
  if (!value) {
    const key = id
      ? await read<string>("meta", `user:${id}`)
      : await read<string>("meta", "activeSnapshot");
    if (key) value = await read<LocalProfile>("snapshots", key);
  }
  if (!value) {
    id ??= await read<string>("meta", "active");
    if (id) value = await read<LocalProfile>("profiles", id);
  }
  if (
    !value ||
    (userId && value.user.id !== userId) ||
    !Number.isSafeInteger(value.baseVersion) ||
    value.baseVersion < 0
  )
    return;
  const baseline = value.baseState
    ? stateSchema.safeParse(value.baseState)
    : undefined;
  const recovered = recoverWorkoutIdentities(value.state);
  return {
    user: value.user,
    state: stateSchema.parse(recovered),
    baseVersion: value.baseVersion,
    ...(baseline?.success ? { baseState: baseline.data } : {}),
    pending: value.pending || recovered !== value.state,
    savedAt: value.savedAt,
    ...(value.syncedAt && Number.isFinite(Date.parse(value.syncedAt))
      ? { syncedAt: value.syncedAt }
      : {}),
  };
}
export async function pendingDeviceCopies(): Promise<LocalProfile[]> {
  await writes.catch(() => {});
  const db = await database();
  return new Promise((resolve, reject) => {
    const req = db.transaction("snapshots").objectStore("snapshots").getAll();
    req.onsuccess = () =>
      resolve(req.result.filter((r: LocalProfile) => r.pending));
    req.onerror = () => reject(req.error);
  });
}
export async function clearLocalProfiles() {
  await writes.catch(() => {});
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["profiles", "snapshots", "meta"], "readwrite");
    tx.objectStore("profiles").clear();
    tx.objectStore("snapshots").clear();
    tx.objectStore("meta").clear();
    tx.oncomplete = () => {
      try {
        sessionStorage.removeItem("replog-active-user");
      } catch {}
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}
export function reconcileProfile(
  remote: { state: AppState; version: number },
  local: LocalProfile | undefined,
  userId: string,
) {
  // A background save can reach the server just before the browser closes,
  // leaving its device copy pending even though those exact edits were saved.
  const acknowledged =
    local?.user.id === userId &&
    local.pending &&
    remote.version > local.baseVersion &&
    sameState(local.state, remote.state);
  const pending = local?.user.id === userId && local.pending && !acknowledged;
  if (pending) {
    const merged = mergeTrainingStates(
      local.baseState ??
        (local.baseVersion === remote.version ? remote.state : undefined),
      local.state,
      remote.state,
    );
    if (!merged.conflicts.length)
      return {
        state: merged.state,
        version: remote.version,
        pending: !sameState(merged.state, remote.state),
        conflict: false,
        baseState: remote.state,
      };
    return {
      state: local.state,
      version: local.baseVersion,
      pending: true,
      conflict: true,
    };
  }
  return pending
    ? {
        state: local.state,
        version: local.baseVersion,
        pending: true,
        conflict: local.baseVersion !== remote.version,
      }
    : {
        state: remote.state,
        version: remote.version,
        pending: false,
        conflict: false,
      };
}
async function cachedShellReady(): Promise<boolean> {
  try {
    const worker = (await navigator.serviceWorker.getRegistration("/"))?.active;
    if (!worker) return false;
    return await new Promise<boolean>((resolve) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => {
        channel.port1.close();
        resolve(false);
      }, 2000);
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(event.data?.ok === true);
      };
      worker.postMessage({ type: "OFFLINE_STATUS" }, [channel.port2]);
    });
  } catch {
    return false;
  }
}
function bounded<T>(operation: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    operation,
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error("Offline setup timed out")),
        milliseconds,
      );
    }),
  ]).finally(() => clearTimeout(timer));
}
export async function prepareOfflineShell(refresh = false): Promise<boolean> {
  if (!("serviceWorker" in navigator)) return false;
  try {
    const registrationAttempt = navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    void registrationAttempt.catch(() => {});
    if (!refresh && (await cachedShellReady())) return true;
    const registration = await bounded(registrationAttempt, 8000);
    const installing = registration.installing ?? registration.waiting;
    if (installing && installing.state !== "activated")
      await bounded(
        new Promise<void>((resolve, reject) => {
          const changed = () => {
            if (
              installing.state === "activated" ||
              installing.state === "redundant"
            ) {
              installing.removeEventListener("statechange", changed);
              if (installing.state === "activated") resolve();
              else reject(new Error("Offline worker unavailable"));
            }
          };
          installing.addEventListener("statechange", changed);
          changed();
        }),
        8000,
      );
    await bounded(navigator.serviceWorker.ready, 8000);
    const worker = registration.active ?? navigator.serviceWorker.controller;
    if (!worker) return false;
    await bounded(document.fonts.ready, 8000);
    const urls = [
      location.origin + "/",
      ...Array.from(
        document.querySelectorAll<HTMLScriptElement>("script[src]"),
      ).map((e) => e.src),
      ...Array.from(
        document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
      ).map((e) => e.href),
      ...performance.getEntriesByType("resource").map((e) => e.name),
    ];
    return await new Promise<boolean>((resolve) => {
      const channel = new MessageChannel();
      const timeout = setTimeout(() => {
        channel.port1.close();
        resolve(false);
      }, 30000);
      channel.port1.onmessage = (e) => {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(e.data?.ok === true);
      };
      worker.postMessage(
        { type: "PREPARE_OFFLINE", urls: [...new Set(urls)] },
        [channel.port2],
      );
    });
  } catch {
    return cachedShellReady();
  }
}
