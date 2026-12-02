// Client-side helpers for talking to our own proxy routes.
// The Telnyx API key lives only in sessionStorage and is sent per-request
// via the x-telnyx-key header. It is never written to disk or cookies.

const KEY_STORAGE = "tam_api_key";
const SELECTION_STORAGE = "tam_selection";

export function getStoredKey(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(KEY_STORAGE);
}

export function storeKey(key: string) {
  sessionStorage.setItem(KEY_STORAGE, key);
}

export function clearKey() {
  sessionStorage.removeItem(KEY_STORAGE);
  sessionStorage.removeItem(SELECTION_STORAGE);
}

export function getStoredSelection<T>(): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SELECTION_STORAGE);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function storeSelection(sel: unknown) {
  sessionStorage.setItem(SELECTION_STORAGE, JSON.stringify(sel));
}

export function clearSelection() {
  sessionStorage.removeItem(SELECTION_STORAGE);
}

export class TelnyxError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** GET a Telnyx path (e.g. "ai/assistants") through our proxy. */
export async function tx(path: string, keyOverride?: string): Promise<any> {
  const key = keyOverride ?? getStoredKey();
  if (!key) throw new TelnyxError("No API key set", 401);
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const res = await fetch(`${base}/api/telnyx/${path}`, {
    headers: { "x-telnyx-key": key },
    cache: "no-store",
  });
  if (!res.ok) {
    let message = `Telnyx API error (${res.status})`;
    try {
      const body = await res.json();
      message =
        body?.errors?.[0]?.detail ??
        body?.errors?.[0]?.title ??
        body?.error ??
        message;
    } catch {
      // keep default message
    }
    throw new TelnyxError(message, res.status);
  }
  return res.json();
}

/** Run async tasks with bounded concurrency. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await fn(items[idx]);
    }
  }
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}
