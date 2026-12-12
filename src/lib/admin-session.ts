import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { ADMIN_COOKIE } from "@/lib/session";

const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;

type AdminSession = {
  version: 1;
  subject: "yasin";
  issuedAt: number;
  expiresAt: number;
};

function signingSecret() {
  const secret = process.env.FADAK_ADMIN_SESSION_SECRET || "";
  // Never reuse a Supabase service key as a cookie-signing key. Require a dedicated random secret.
  return Buffer.byteLength(secret, "utf8") >= 32 ? secret : "";
}

function signature(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createAdminSessionValue(now = Date.now()) {
  const secret = signingSecret();
  if (!secret) return null;
  const session: AdminSession = {
    version: 1,
    subject: "yasin",
    issuedAt: now,
    expiresAt: now + ADMIN_SESSION_MS,
  };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${signature(payload, secret)}`;
}

export function isValidAdminSessionValue(raw: string | undefined, now = Date.now()) {
  const secret = signingSecret();
  if (!secret || !raw) return false;
  const [payload, supplied, ...rest] = raw.split(".");
  if (!payload || !supplied || rest.length) return false;
  const expected = Buffer.from(signature(payload, secret));
  const actual = Buffer.from(supplied);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<AdminSession>;
    return session.version === 1
      && session.subject === "yasin"
      && typeof session.issuedAt === "number"
      && typeof session.expiresAt === "number"
      && session.issuedAt <= now + 60_000
      && session.expiresAt > now
      && session.expiresAt - session.issuedAt <= ADMIN_SESSION_MS;
  } catch {
    return false;
  }
}

export function isSameOriginAdminRequest(request: Request) {
  const origin = request.headers.get("origin") || request.headers.get("referer");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated() {
  // The session expiry check uses wall-clock time; defer it to the request, not prerender.
  await connection();
  const jar = await cookies();
  return isValidAdminSessionValue(jar.get(ADMIN_COOKIE)?.value);
}
