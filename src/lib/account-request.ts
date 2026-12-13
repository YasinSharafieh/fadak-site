import "server-only";
import { isSameOrigin } from "@/lib/account-safety.mjs";

export type JsonObject = Record<string, unknown>;
export type JsonBodyResult =
  | { ok: true; value: JsonObject }
  | { ok: false; status: 400 | 413 | 415 };

export function isSameOriginRequest(request: Request) {
  return isSameOrigin(
    request.url,
    request.headers.get("origin"),
    request.headers.get("referer"),
  );
}

export async function readJsonObject(request: Request, maxBytes = 8_192): Promise<JsonBodyResult> {
  const mediaType = (request.headers.get("content-type") || "")
    .split(";", 1)[0]
    .trim()
    .toLowerCase();
  if (mediaType !== "application/json") return { ok: false, status: 415 };

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return { ok: false, status: 413 };
  }

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400 };

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400 };
  }

  try {
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, status: 400 };
    }
    return { ok: true, value: parsed as JsonObject };
  } catch {
    return { ok: false, status: 400 };
  }
}

export function markNoStore<T extends Response>(response: T) {
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  return response;
}
