import type { Person } from "./types";

export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const TOKEN = "mempact.token";
const USER = "mempact.user";

export const session = {
  get token() {
    try { return localStorage.getItem(TOKEN); } catch { return null; }
  },
  get user(): Person | null {
    try { const u = localStorage.getItem(USER); return u ? JSON.parse(u) : null; } catch { return null; }
  },
  save(token: string, user: Person) {
    try { localStorage.setItem(TOKEN, token); localStorage.setItem(USER, JSON.stringify(user)); } catch {}
  },
  clear() {
    try { localStorage.removeItem(TOKEN); localStorage.removeItem(USER); } catch {}
  },
};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API + path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(session.token ? { Authorization: `Bearer ${session.token}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(0, "Can't reach the Mempact API. Is it running on " + API + "?");
  }
  if (!res.ok) {
    let detail = res.statusText;
    try { const j = await res.json(); detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail); } catch {}
    if (res.status === 401) session.clear();
    throw new ApiError(res.status, detail);
  }
  return res.json();
}

/** POST/PUT that answers with server-sent events. Calls onEvent for each event. */
export async function stream(
  path: string,
  body: unknown,
  onEvent: (e: any) => void,
  method: "POST" | "PUT" = "POST",
  signal?: AbortSignal,
) {
  const res = await fetch(API + path, {
    method,
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token ?? ""}` },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    let detail = res.statusText;
    try { const j = await res.json(); detail = typeof j.detail === "string" ? j.detail : "Request failed"; } catch {}
    throw new ApiError(res.status, detail);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let i;
    while ((i = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, i);
      buffer = buffer.slice(i + 2);
      const line = chunk.split("\n").find((l) => l.startsWith("data: "));
      if (line) onEvent(JSON.parse(line.slice(6)));
    }
  }
}

export type FlagResult = { flags: number; flagged_by_me: boolean; message: string };

/** Flag a fact, or take your flag back. One flag per person. */
export function toggleFlag(id: string, flagged: boolean, reason: string) {
  return flagged
    ? api<FlagResult>(`/api/facts/${id}/flag`, { method: "DELETE" })
    : api<FlagResult>(`/api/facts/${id}/flag`, { method: "POST", body: JSON.stringify({ reason }) });
}
