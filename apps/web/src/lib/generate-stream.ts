import { API_BASE, type GeneratedResult } from "./api";

export type SseEvent = { event: string; data: string };

/** Split an SSE text buffer into complete events plus the leftover tail. */
export function parseSseBuffer(buffer: string): { events: SseEvent[]; rest: string } {
  const events: SseEvent[] = [];
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  for (const part of parts) {
    let event = "message";
    const dataLines: string[] = [];
    for (const line of part.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).replace(/^ /, ""));
    }
    if (dataLines.length > 0) events.push({ event, data: dataLines.join("\n") });
  }
  return { events, rest };
}

export type GenerateStreamHandlers = {
  onStart?: (meta: { model: string | null; mode: string }) => void;
  onDelta?: (text: string) => void;
  onResult: (result: GeneratedResult) => void;
  onError?: (message: string) => void;
};

function csrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)quantify_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1] as string) : null;
}

/** POST a generation prompt and stream the model's output as SSE events. */
export async function streamGenerate(
  input: { prompt: string; symbol: string; timeframe: string },
  handlers: GenerateStreamHandlers,
): Promise<void> {
  const csrf = csrfToken();
  const response = await fetch(`${API_BASE}/api/v1/strategies/generate/stream`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(csrf ? { "x-csrf-token": csrf } : {}) },
    credentials: "include",
    body: JSON.stringify(input),
  });
  if (!response.ok || !response.body) {
    throw new Error(`Stream failed (${response.status}).`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, rest } = parseSseBuffer(buffer);
    buffer = rest;
    for (const evt of events) {
      if (evt.event === "start") handlers.onStart?.(JSON.parse(evt.data));
      else if (evt.event === "delta") handlers.onDelta?.(JSON.parse(evt.data).text);
      else if (evt.event === "result") handlers.onResult(JSON.parse(evt.data) as GeneratedResult);
      else if (evt.event === "error") handlers.onError?.(JSON.parse(evt.data).message);
    }
  }
}
