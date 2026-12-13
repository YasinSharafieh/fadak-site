import "server-only";
import { createHash } from "node:crypto";
import { accountEmailByUsername } from "@/lib/account-store";
import type { AccountUser } from "@/lib/account-store";
import type { EngageBox, SavedItem } from "@/lib/engage-box";
import { isValidEngagementKey, safeEngagementLikes, safeSavedItems } from "@/lib/account-safety.mjs";

const LEDGER_EMAIL = "fadak-counts@users.fadak.invalid";

export type CloudSession = {
  accessToken: string;
  refreshToken: string;
  user: AccountUser;
  likes: string[];
  saves: SavedItem[];
};

type AuthUser = {
  id?: string;
  email?: string;
  app_metadata?: { role?: string };
  user_metadata?: Record<string, unknown>;
};

function projectUrl() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
}

function publishableKey() {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
}

export function cloudAuthConfigured() {
  return Boolean(projectUrl() && publishableKey());
}

export function authEmailForUsername(username: string) {
  if (/^[a-z0-9._]+$/.test(username)) return `${username}@users.fadak.invalid`;
  return `u${sha(username).slice(0, 24)}@users.fadak.invalid`;
}

function sha(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function normalizeUsername(input: string) {
  const value = input
    .trim()
    .toLowerCase()
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\u200d\u200e\u200f\ufeff]/g, "")
    .replace(/\s+/g, "");
  if (!/^[\u0600-\u06ffa-z0-9._]{3,32}$/.test(value)) return null;
  if (value.startsWith(".") || value.endsWith(".") || value.includes("..")) return null;
  return value;
}

function authHeaders(token?: string) {
  const key = publishableKey();
  return {
    apikey: key,
    Authorization: `Bearer ${token || key}`,
    "Content-Type": "application/json",
  };
}

function tokenExp(token: string | undefined) {
  if (!token) return 0;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp : 0;
  } catch {
    return 0;
  }
}

function asSaves(value: unknown): SavedItem[] {
  // Preserve every valid account save; do not silently truncate a user's list while reading it.
  return safeSavedItems(value);
}

function asLikes(value: unknown) {
  return safeEngagementLikes(value);
}

function accountFromAuth(raw: AuthUser | undefined, fallbackUsername = ""): CloudSession["user"] & { likes: string[]; saves: SavedItem[] } {
  const meta = raw?.user_metadata || {};
  const emailName = String(raw?.email || "").split("@")[0] || "";
  const username = normalizeUsername(fallbackUsername)
    || normalizeUsername(String(meta.username || emailName))
    || fallbackUsername
    || emailName;
  const role = raw?.app_metadata?.role === "admin" ? "admin" : "user";
  return {
    id: String(raw?.id || ""),
    email: typeof raw?.email === "string" && !raw.email.endsWith("@users.fadak.invalid") ? raw.email : "",
    phone: typeof meta.phone === "string" ? meta.phone : "",
    name: typeof meta.name === "string" ? meta.name : "",
    family: typeof meta.family === "string" ? meta.family : "",
    city: typeof meta.city === "string" ? meta.city : "",
    username,
    role,
    likes: asLikes(meta.likes),
    saves: asSaves(meta.saves),
  };
}

function sessionFromToken(accessToken: string, refreshToken: string, raw: AuthUser | undefined, fallbackUsername = ""): CloudSession {
  const account = accountFromAuth(raw, fallbackUsername);
  const { likes, saves, ...user } = account;
  return { accessToken, refreshToken, user, likes, saves };
}

async function authFetch(path: string, init: RequestInit = {}) {
  if (!cloudAuthConfigured()) return null;
  try {
    return await fetch(`${projectUrl()}${path}`, { ...init, signal: AbortSignal.timeout(8000) });
  } catch {
    return null;
  }
}

async function passwordGrant(email: string, password: string, fallbackUsername = "") {
  const res = await authFetch("/auth/v1/token?grant_type=password", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ email, password }),
  });
  if (!res?.ok) return null;
  try {
    const data = (await res.json()) as { access_token?: string; refresh_token?: string; user?: AuthUser };
    if (!data.access_token || !data.refresh_token) return null;
    return sessionFromToken(data.access_token, data.refresh_token, data.user, fallbackUsername);
  } catch {
    return null;
  }
}

export async function signInUsername(rawUsername: string, password: string) {
  const username = normalizeUsername(rawUsername);
  if (!username || !password || username === "counts") return null;
  const accountEmail = await accountEmailByUsername(username);
  return passwordGrant(accountEmail || authEmailForUsername(username), password, username);
}

async function refreshGrant(refreshToken: string) {
  const res = await authFetch("/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res?.ok) return null;
  try {
    const data = (await res.json()) as { access_token?: string; refresh_token?: string; user?: AuthUser };
    if (!data.access_token || !data.refresh_token) return null;
    return { accessToken: data.access_token, refreshToken: data.refresh_token, raw: data.user };
  } catch {
    return null;
  }
}

async function readAuthUser(accessToken: string) {
  const res = await authFetch("/auth/v1/user", { headers: authHeaders(accessToken) });
  if (!res?.ok) return null;
  try {
    const user = (await res.json()) as AuthUser;
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

export async function cloudFromCookies(access: string | undefined, refresh: string | undefined) {
  if (!cloudAuthConfigured()) return null;
  try {
    if (access && tokenExp(access) > Math.floor(Date.now() / 1000) + 45) {
      const raw = await readAuthUser(access);
      if (raw?.id) return sessionFromToken(access, refresh || "", raw);
    }
    if (!refresh) return null;
    const next = await refreshGrant(refresh);
    if (!next) return null;
    const raw = next.raw?.id ? next.raw : await readAuthUser(next.accessToken);
    if (!raw?.id) return null;
    return sessionFromToken(next.accessToken, next.refreshToken, raw);
  } catch {
    return null;
  }
}

const cloudEngagementQueues = new Map<string, Promise<void>>();

async function withCloudEngagementLock<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const previous = cloudEngagementQueues.get(userId) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => { release = resolve; });
  const tail = previous.catch(() => {}).then(() => current);
  cloudEngagementQueues.set(userId, tail);
  await previous.catch(() => {});
  try {
    return await work();
  } finally {
    release();
    if (cloudEngagementQueues.get(userId) === tail) cloudEngagementQueues.delete(userId);
  }
}

async function updateMeta(accessToken: string, data: Record<string, unknown>) {
  const res = await authFetch("/auth/v1/user", {
    method: "PUT",
    headers: authHeaders(accessToken),
    body: JSON.stringify({ data }),
  });
  if (!res?.ok) return null;
  try {
    const user = (await res.json()) as AuthUser;
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

async function refreshEngagement(session: CloudSession) {
  const raw = await readAuthUser(session.accessToken);
  if (!raw?.id || raw.id !== session.user.id) return false;
  if (Array.isArray(raw.user_metadata?.likes)) session.likes = asLikes(raw.user_metadata.likes);
  if (Array.isArray(raw.user_metadata?.saves)) session.saves = asSaves(raw.user_metadata.saves);
  return true;
}

export async function saveCloudProfile(session: CloudSession, name: string, family: string) {
  const raw = await updateMeta(session.accessToken, {
    username: session.user.username,
    phone: session.user.phone,
    name,
    family,
    city: session.user.city || "",
  });
  if (!raw?.id) return null;
  const next = sessionFromToken(session.accessToken, session.refreshToken, raw, session.user.username);
  if (!Array.isArray(raw.user_metadata?.likes)) next.likes = [...session.likes];
  if (!Array.isArray(raw.user_metadata?.saves)) next.saves = [...session.saves];
  return next;
}

export async function absorbCloud(session: CloudSession, box: EngageBox) {
  if (!box.likes.length && !box.saves.length) return false;
  return withCloudEngagementLock(session.user.id, async () => {
    if (!(await refreshEngagement(session))) return false;
    const likes = [...session.likes];
    const saves = [...session.saves];
    const added: string[] = [];
    let savesChanged = false;
    for (const key of new Set(box.likes.filter(isValidEngagementKey))) {
      if (!likes.includes(key)) {
        likes.push(key);
        added.push(key);
      }
    }
    for (const item of asSaves(box.saves)) {
      if (saves.some((saved) => saved.key === item.key)) continue;
      saves.push(item);
      savesChanged = true;
    }
    if (!added.length && !savesChanged) return true;
    const raw = await updateMeta(session.accessToken, {
      username: session.user.username,
      likes,
      saves,
    });
    if (!raw?.id || raw.id !== session.user.id) return false;
    session.likes = asLikes(raw.user_metadata?.likes ?? likes);
    session.saves = asSaves(raw.user_metadata?.saves ?? saves);
    for (const key of added) await adjustCount(key, 1);
    return true;
  });
}

export async function toggleCloudEngage(
  session: CloudSession,
  key: string,
  action: "like" | "save",
  meta: SavedItem,
  desired?: boolean,
) {
  if (!isValidEngagementKey(key)) return null;
  return withCloudEngagementLock(session.user.id, async () => {
    if (!(await refreshEngagement(session))) return null;
    const likes = [...session.likes];
    const saves = [...session.saves];
    let delta = 0;
    if (action === "like") {
      const shouldLike = typeof desired === "boolean" ? desired : !likes.includes(key);
      const index = likes.indexOf(key);
      if (shouldLike && index < 0) {
        likes.push(key);
        delta = 1;
      } else if (!shouldLike && index >= 0) {
        likes.splice(index, 1);
        delta = -1;
      }
    } else {
      const index = saves.findIndex((item) => item.key === key);
      const shouldSave = typeof desired === "boolean" ? desired : index < 0;
      if (shouldSave && index < 0) {
        const item = asSaves([{ ...meta, key }])[0];
        if (item) saves.push(item);
      } else if (!shouldSave && index >= 0) {
        saves.splice(index, 1);
      }
    }
    const changed = delta !== 0 || saves.length !== session.saves.length;
    if (changed) {
      const raw = await updateMeta(session.accessToken, {
        username: session.user.username,
        likes,
        saves,
      });
      if (!raw?.id || raw.id !== session.user.id) return null;
      session.likes = asLikes(raw.user_metadata?.likes ?? likes);
      session.saves = asSaves(raw.user_metadata?.saves ?? saves);
    }
    const count = delta === 0 ? await readCount(key) : await adjustCount(key, delta);
    return {
      count,
      liked: session.likes.includes(key),
      saved: session.saves.some((item) => item.key === key),
      likes: session.likes,
      saves: session.saves,
    };
  });
}

export async function removeCloudSave(session: CloudSession, key: string) {
  if (!isValidEngagementKey(key)) return null;
  return withCloudEngagementLock(session.user.id, async () => {
    if (!(await refreshEngagement(session))) return null;
    const saves = session.saves.filter((item) => item.key !== key);
    const raw = await updateMeta(session.accessToken, {
      username: session.user.username,
      saves,
    });
    if (!raw?.id || raw.id !== session.user.id) return null;
    session.saves = asSaves(raw.user_metadata?.saves ?? saves);
    return session.saves;
  });
}

let countsCache: { at: number; items: Record<string, number> } | null = null;

type CountsSnapshot = { items: Record<string, number>; available: boolean };

async function ledgerSession() {
  return passwordGrant(LEDGER_EMAIL, publishableKey(), "counts");
}

function cachedCountsSnapshot(): CountsSnapshot {
  return countsCache
    ? { items: countsCache.items, available: true }
    : { items: {}, available: false };
}

async function loadCounts(): Promise<CountsSnapshot> {
  if (countsCache && Date.now() - countsCache.at < 15000) {
    return { items: countsCache.items, available: true };
  }

  try {
    const session = await ledgerSession();
    if (!session) return cachedCountsSnapshot();

    const raw = await readAuthUser(session.accessToken);
    const items = raw?.user_metadata?.items;
    if (!raw?.id || !items || typeof items !== "object" || Array.isArray(items)) {
      return cachedCountsSnapshot();
    }

    const safe: Record<string, number> = {};
    for (const [key, value] of Object.entries(items)) {
      if (/^(video|audio|reel|poem):[A-Za-z0-9_-]+$/.test(key) && Number.isFinite(value)) {
        safe[key] = Math.max(0, Math.floor(value));
      }
    }
    countsCache = { at: Date.now(), items: safe };
    return { items: safe, available: true };
  } catch {
    // An auth/network failure is not the same as a genuinely empty counter ledger.
    // Keep the last successful snapshot and do not cache a failed read as zeroes.
    return cachedCountsSnapshot();
  }
}

function pickCounts(items: Record<string, number>, keys: string[]) {
  const picked: Record<string, number> = {};
  for (const key of keys) picked[key] = items[key] || 0;
  return picked;
}

export async function readCountsSnapshot(keys: string[]) {
  const snapshot = await loadCounts();
  return { counts: pickCounts(snapshot.items, keys), available: snapshot.available };
}

export async function readCounts(keys: string[]) {
  const snapshot = await loadCounts();
  return pickCounts(snapshot.items, keys);
}

export async function readCount(key: string) {
  const items = await readCounts([key]);
  return items[key] || 0;
}

export async function adjustCount(key: string, delta: number) {
  if (!delta) return readCount(key);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const session = await ledgerSession();
    if (!session) break;
    const raw = await readAuthUser(session.accessToken);
    const current = raw?.user_metadata || {};
    const items = { ...((current.items as Record<string, number> | undefined) || {}) };
    const version = Number(current.version || 0);
    items[key] = Math.max(0, Math.floor(items[key] || 0) + delta);
    const updated = await updateMeta(session.accessToken, { kind: "counts", version: version + 1, items });
    if (Number(updated?.user_metadata?.version) === version + 1) {
      countsCache = { at: Date.now(), items: { ...items } };
      return items[key];
    }
  }
  // Preserve the last successful snapshot if the ledger write failed transiently.
  return readCount(key);
}

export async function revokeCloud(accessToken: string | undefined) {
  if (!accessToken) return;
  await authFetch("/auth/v1/logout", { method: "POST", headers: authHeaders(accessToken) });
}
