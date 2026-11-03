/** A sleeping home server must not leave the phone waiting on an unbounded fetch. */
export function serverFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeout = 8000,
) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (init.signal?.aborted) controller.abort();
  else init.signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeout);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", abort);
  });
}
