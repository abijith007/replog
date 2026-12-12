"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";

const Account = createContext("guest");
export const useViewAccount = () => useContext(Account);
export function ViewMemoryProvider({
  accountId,
  children,
  className,
}: {
  accountId: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Account.Provider value={accountId}>
      <div className={className}>{children}</div>
    </Account.Provider>
  );
}

/** UI preferences are device-local and never enter workout sync or recovery data. */
export function useViewState<T>(
  key: string,
  initial: T | (() => T),
  persistent = false,
): [T, Dispatch<SetStateAction<T>>] {
  const account = useContext(Account);
  const storageKey = `replog-view:${account}:${key}`;
  const [value, setValue] = useState<T>(() => {
    const fallback =
      typeof initial === "function" ? (initial as () => T)() : initial;
    try {
      const raw = (persistent ? localStorage : sessionStorage).getItem(
        storageKey,
      );
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (
          fallback === null
            ? parsed === null || typeof parsed === "object"
            : typeof parsed === typeof fallback &&
              Array.isArray(parsed) === Array.isArray(fallback) &&
              parsed !== null
        )
          return parsed as T;
      }
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
    return fallback;
  });
  useEffect(() => {
    try {
      (persistent ? localStorage : sessionStorage).setItem(
        storageKey,
        JSON.stringify(value),
      );
    } catch {
      /* Keep the current UI usable without storage. */
    }
  }, [storageKey, persistent, value]);
  return [value, setValue];
}
