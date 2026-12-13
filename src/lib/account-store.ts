import "server-only";
import { createHash, createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { normalizeIranMobile } from "@/lib/phone";
import { emailSignupEnabled, normalizeEmail, verifyEmailOtp } from "@/lib/email-otp";
import type { EngageBox } from "@/lib/engage-box";
import { isValidEngagementKey, safeEngagementLikes, safeImageRef, safeInternalHref, safeSavedItems } from "@/lib/account-safety.mjs";

const BUCKET = "accounts";
const LEDGER_EMAIL = "fadak-counts@users.fadak.invalid";
const OTP_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SIGNUP_TTL_MS = 15 * 60 * 1000;
const CLAIM_TTL_MS = 10 * 60 * 1000;

export type AccountRole = "user" | "admin";

export type AccountUser = {
  id: string;
  email: string;
  phone: string;
  name: string;
  family: string;
  city: string;
  username: string;
  role: AccountRole;
};

type Profile = {
  id: string;
  email?: string;
  phone: string;
  name: string;
  family?: string;
  city: string;
  username?: string;
  passwordHash?: string;
  role?: AccountRole;
  version: number;
  likes: string[];
  saves: { key: string; title: string; href: string; thumb?: string }[];
};

type CountsFile = { version: number; items: Record<string, number> };
type OtpFile = { hash: string; expires: number; attempts: number; sentAt: number };
type SessionFile = { userId: string; expires: number };
type SignupFile = { phone?: string; email?: string; authUserId?: string; expires: number };
type IndexFile = { userId: string; expires?: number };

function serviceKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
}

function projectUrl() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
}

function authHeaders() {
  const key = serviceKey();
  // New Supabase secret API keys are not JWTs; send them only as `apikey`.
  // Legacy service_role JWT keys still need the Authorization header.
  return {
    apikey: key,
    ...(!key.startsWith("sb_secret_") ? { Authorization: `Bearer ${key}` } : {}),
  };
}

export function accountsConfigured() {
  return Boolean(serviceKey() && projectUrl());
}

function objectUrl(path: string) {
  const encoded = path.split("/").map((part) => encodeURIComponent(part)).join("/");
  return `${projectUrl()}/storage/v1/object/${BUCKET}/${encoded}`;
}

let bucketReady: Promise<void> | null = null;

async function ensureBucket() {
  if (!bucketReady) {
    bucketReady = (async () => {
      const res = await fetch(`${projectUrl()}/storage/v1/bucket`, {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }),
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok || res.status === 409) return;
      const message = (await res.text().catch(() => "")).toLowerCase();
      if (message.includes("already exists") || message.includes("duplicate")) return;
      throw new Error("Private account storage is unavailable.");
    })().catch((error: unknown) => {
      bucketReady = null;
      throw error;
    });
  }
  await bucketReady;
}

async function readJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(objectUrl(path), {
      headers: authHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (res.status === 404 || res.status === 400 || !res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function writeJson(path: string, value: unknown) {
  await ensureBucket();
  const res = await fetch(objectUrl(path), {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json", "x-upsert": "true" },
    body: JSON.stringify(value),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error("Account storage write failed.");
}

async function createExclusive(path: string, value: unknown) {
  await ensureBucket();
  try {
    const res = await fetch(objectUrl(path), {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json", "x-upsert": "false" },
      body: JSON.stringify(value),
      signal: AbortSignal.timeout(8_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function removeObject(path: string) {
  try {
    await fetch(objectUrl(path), {
      method: "DELETE",
      headers: authHeaders(),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    // A failed cleanup must not erase or invalidate account data.
  }
}

function sha(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function otpHash(phone: string, code: string) {
  const secret = process.env.FADAK_OTP_SECRET || serviceKey();
  return createHmac("sha256", secret).update(`${phone}:${code}`).digest("hex");
}

export function normalizeUsername(input: string) {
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

export function cleanLabel(input: string, max = 40) {
  const value = input.replace(/[\u200e\u200f\ufeff]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
  if (value.length < 2 || !/[\u0600-\u06ffa-zA-Z]/.test(value)) return null;
  return value;
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

function passwordMatches(password: string, stored: string | undefined) {
  if (!stored) return false;
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const actual = scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function publicUser(profile: Profile): AccountUser {
  return {
    id: profile.id,
    email: profile.email || "",
    phone: profile.phone || "",
    name: profile.name || "",
    family: profile.family || "",
    city: profile.city || "",
    username: profile.username || "",
    role: profile.role === "admin" ? "admin" : "user",
  };
}

function safeLikes(value: unknown) {
  // Do not truncate persisted account data: a read or unrelated profile update must never drop older likes.
  return safeEngagementLikes(value);
}

function safeSaves(value: unknown): Profile["saves"] {
  // Saved lists are account data; validate/dedupe without imposing a lossy read-time cap.
  return safeSavedItems(value);
}

function keptProfile(current: Profile | null, patch: Partial<Profile> & { id: string }): Profile {
  return {
    id: patch.id,
    email: patch.email ?? current?.email ?? "",
    phone: patch.phone ?? current?.phone ?? "",
    name: patch.name ?? current?.name ?? "",
    family: patch.family ?? current?.family ?? "",
    city: patch.city ?? current?.city ?? "",
    username: patch.username ?? current?.username ?? "",
    passwordHash: patch.passwordHash ?? current?.passwordHash,
    role: patch.role ?? current?.role ?? "user",
    version: patch.version ?? (current?.version || 0) + 1,
    likes: safeLikes(patch.likes ?? current?.likes ?? []),
    saves: safeSaves(patch.saves ?? current?.saves ?? []),
  };
}

export function itemKey(type: string, id: string) {
  return `${type}:${id}`;
}

function usernamePath(username: string) {
  // کلید ذخیره‌سازی باید اسکی باشد؛ نام‌های فارسی با هش یکتا می‌شوند تا با yasin.json تداخل نکنند.
  if (/^[a-z0-9._]+$/.test(username)) return `usernames/${username}.json`;
  return `usernames/u-${sha(username)}.json`;
}

function isPending(file: IndexFile | null) {
  return Boolean(file?.userId?.startsWith("pending:"));
}

function isStalePending(file: IndexFile | null) {
  return isPending(file) && (!file?.expires || file.expires < Date.now());
}

function indexTaken(file: IndexFile | null, reservation: string) {
  if (!file?.userId) return false;
  if (file.userId === `pending:${reservation}`) return false;
  if (isPending(file)) return !isStalePending(file);
  return true;
}

async function claimIndex(path: string, reservation: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await readJson<IndexFile>(path);
    if (existing?.userId === `pending:${reservation}`) return true;
    if (indexTaken(existing, reservation)) return false;
    if (existing && isStalePending(existing)) await removeObject(path);
    const created = await createExclusive(path, { userId: `pending:${reservation}`, expires: Date.now() + CLAIM_TTL_MS });
    if (!created) continue;
    const check = await readJson<IndexFile>(path);
    if (check?.userId === `pending:${reservation}`) return true;
  }
  return false;
}

async function confirmClaim(path: string, reservation: string, userId: string) {
  const existing = await readJson<IndexFile>(path);
  if (existing?.userId !== `pending:${reservation}` && existing?.userId !== userId) return false;
  await writeJson(path, { userId });
  const check = await readJson<IndexFile>(path);
  return check?.userId === userId;
}

async function releaseOwned(path: string, reservation: string, userId: string) {
  const existing = await readJson<IndexFile>(path);
  if (!existing?.userId) return;
  if (existing.userId === `pending:${reservation}` || (userId && existing.userId === userId)) await removeObject(path);
}

export async function sendLoginCode(rawPhone: string) {
  const phone = normalizeIranMobile(rawPhone);
  if (!phone) return { ok: false as const, error: "شماره موبایل معتبر نیست." };
  if (!accountsConfigured()) return { ok: false as const, error: "ارسال کد انجام نشد." };
  const owner = await readJson<IndexFile>(`phones/${phone}.json`);
  if (owner?.userId && !isPending(owner)) return { ok: false as const, error: "این شماره قبلاً ثبت شده است." };

  const existing = await readJson<OtpFile>(`otp/${phone}.json`);
  if (existing && Date.now() - existing.sentAt < 60_000) {
    return { ok: false as const, error: "کد قبلی هنوز معتبر است. یک دقیقه دیگر دوباره تلاش کنید." };
  }

  const code = String(randomInt(10000, 100000));
  await writeJson(`otp/${phone}.json`, {
    hash: otpHash(phone, code),
    expires: Date.now() + OTP_TTL_MS,
    attempts: 0,
    sentAt: Date.now(),
  } satisfies OtpFile);

  const sent = await deliverSms(phone, code);
  if (!sent.ok) {
    await removeObject(`otp/${phone}.json`);
    return { ok: false as const, error: sent.error };
  }
  return { ok: true as const };
}

async function deliverSms(phone: string, code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const local = `0${phone.slice(2)}`;
  const text = `کد ورود فدک: ${code}\nاین کد تا ۵ دقیقه معتبر است.`;
  const kavenegar = process.env.KAVENEGAR_API_KEY;
  if (kavenegar) {
    const sender = process.env.KAVENEGAR_SENDER || "";
    const body = new URLSearchParams({ receptor: local, message: text });
    if (sender) body.set("sender", sender);
    try {
      const res = await fetch(`https://api.kavenegar.com/v1/${kavenegar}/sms/send.json`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) return { ok: false, error: "ارسال پیامک انجام نشد. کمی بعد دوباره تلاش کنید." };
      return { ok: true };
    } catch {
      return { ok: false, error: "ارسال پیامک انجام نشد. کمی بعد دوباره تلاش کنید." };
    }
  }
  const smsIr = process.env.SMSIR_API_KEY;
  if (smsIr) {
    try {
      const res = await fetch("https://api.sms.ir/v1/send/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-KEY": smsIr },
        body: JSON.stringify({
          mobile: local,
          templateId: Number(process.env.SMSIR_TEMPLATE_ID || 0),
          parameters: [{ name: "Code", value: code }],
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) return { ok: false, error: "ارسال پیامک انجام نشد. کمی بعد دوباره تلاش کنید." };
      return { ok: true };
    } catch {
      return { ok: false, error: "ارسال پیامک انجام نشد. کمی بعد دوباره تلاش کنید." };
    }
  }
  return { ok: false, error: "ارسال کد انجام نشد." };
}

function authEmail(username: string) {
  if (/^[a-z0-9._]+$/.test(username)) return `${username}@users.fadak.invalid`;
  return `u${sha(username).slice(0, 24)}@users.fadak.invalid`;
}

async function createAuthUser(phone: string, meta: { username: string; name: string; family: string; city: string }, password: string) {
  const res = await fetch(`${projectUrl()}/auth/v1/admin/users`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({
      email: authEmail(meta.username),
      password,
      email_confirm: true,
      user_metadata: {
        phone,
        username: meta.username,
        name: meta.name,
        family: meta.family,
        city: meta.city,
        display_name: `${meta.name} ${meta.family}`.trim(),
        likes: [],
        saves: [],
      },
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    const text = await res.text();
    if (/already|duplicate|exists/i.test(text)) throw new Error("phone-taken");
    throw new Error(text);
  }
  const user = await res.json();
  return user.id as string;
}

async function deleteAuthUser(userId: string) {
  if (!userId) return;
  try {
    await fetch(`${projectUrl()}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: "DELETE",
      headers: authHeaders(),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    // A failed best-effort rollback must not mask the original signup error.
  }
}

async function checkOtp(phone: string, code: string) {
  const otp = await readJson<OtpFile>(`otp/${phone}.json`);
  if (!otp || otp.expires < Date.now()) return { ok: false as const, error: "کد منقضی شده. دوباره درخواست کنید." };
  if (otp.attempts >= 5) return { ok: false as const, error: "تلاش‌های این کد تمام شد. کد جدید بگیرید." };
  const expected = Buffer.from(otp.hash, "hex");
  const actual = Buffer.from(otpHash(phone, code.trim()), "hex");
  const matches = expected.length === actual.length && timingSafeEqual(expected, actual);
  if (!matches) {
    await writeJson(`otp/${phone}.json`, { ...otp, attempts: otp.attempts + 1 });
    return { ok: false as const, error: "کد تایید اشتباه است." };
  }
  await removeObject(`otp/${phone}.json`);
  return { ok: true as const };
}

export async function openSignup(rawPhone: string, code: string) {
  const phone = normalizeIranMobile(rawPhone);
  if (!phone) return { ok: false as const, error: "شماره موبایل معتبر نیست." };
  const owner = await readJson<IndexFile>(`phones/${phone}.json`);
  if (owner?.userId && !isPending(owner)) return { ok: false as const, error: "این شماره قبلاً ثبت شده است." };
  const checked = await checkOtp(phone, code);
  if (!checked.ok) return checked;
  const ticket = randomBytes(32).toString("hex");
  await writeJson(`signup/${sha(ticket)}.json`, { phone, expires: Date.now() + SIGNUP_TTL_MS } satisfies SignupFile);
  return { ok: true as const, ticket };
}

export async function openEmailSignup(rawEmail: string, code: string) {
  if (!emailSignupEnabled()) return { ok: false as const, error: "ثبت‌نام ایمیلی هنوز برای این محیط فعال نشده است." };
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false as const, error: "نشانی ایمیل معتبر نیست." };
  if (!accountsConfigured()) return { ok: false as const, error: "ثبت‌نام در این محیط به تنظیم امن حساب‌ها نیاز دارد." };

  const verified = await verifyEmailOtp(email, code);
  if (!verified) return { ok: false as const, error: "کد تایید معتبر نیست یا منقضی شده است." };

  const emailPath = `emails/${sha(email)}.json`;
  const owner = await readJson<IndexFile>(emailPath);
  const existingProfile = await readJson<Profile>(`profiles/${verified.userId}.json`);
  const signupState = String(verified.userMetadata.fadak_signup_state || "");
  if ((owner?.userId && !isPending(owner)) || existingProfile?.username || existingProfile?.email ||
      (verified.userMetadata.username && signupState !== "pending") ||
      (verified.userMetadata.phone && signupState !== "pending")) {
    return { ok: false as const, error: "این ایمیل قبلاً برای یک حساب استفاده شده است." };
  }

  const ticket = randomBytes(32).toString("hex");
  try {
    await writeJson(`signup/${sha(ticket)}.json`, {
      email,
      authUserId: verified.userId,
      expires: Date.now() + SIGNUP_TTL_MS,
    } satisfies SignupFile);
  } catch {
    return { ok: false as const, error: "ثبت مرحلهٔ تایید انجام نشد. دوباره تلاش کنید." };
  }
  return { ok: true as const, ticket };
}

async function updateEmailAuthUser(
  userId: string,
  email: string,
  meta: { username: string; name: string; family: string; city: string },
  password: string,
) {
  const res = await fetch(`${projectUrl()}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: "PUT",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      email_confirm: true,
      password,
      user_metadata: {
        email,
        username: meta.username,
        name: meta.name,
        family: meta.family,
        city: meta.city,
        display_name: `${meta.name} ${meta.family}`.trim(),
        likes: [],
        saves: [],
        fadak_signup_state: "pending",
      },
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    const text = await res.text();
    if (/already|duplicate|exists/i.test(text)) throw new Error("email-taken");
    throw new Error("email-account-update-failed");
  }
}

export async function finishSignup(
  ticket: string,
  rawUsername: string,
  password: string,
  rawName: string,
  rawFamily: string,
) {
  const username = normalizeUsername(rawUsername);
  const name = cleanLabel(rawName, 40);
  const family = cleanLabel(rawFamily, 40);
  const city = "";
  if (!name) return { ok: false as const, error: "نام را وارد کنید." };
  if (!family) return { ok: false as const, error: "نام خانوادگی را وارد کنید." };
  if (!username) return { ok: false as const, error: "نام کاربری معتبر نیست." };
  if (password.length < 8 || password.length > 72) return { ok: false as const, error: "رمز عبور باید دست‌کم ۸ نویسه باشد." };
  const pending = await readJson<SignupFile>(`signup/${sha(ticket)}.json`);
  if (!pending || pending.expires < Date.now()) return { ok: false as const, error: "کد منقضی شده. دوباره درخواست کنید." };

  const email = pending.email ? normalizeEmail(pending.email) : null;
  if (pending.email && !email) return { ok: false as const, error: "نشانی ایمیل معتبر نیست." };
  if ((!pending.authUserId && !pending.phone) || (email && !pending.authUserId)) {
    return { ok: false as const, error: "مرحلهٔ تایید حساب کامل نیست. کد ایمیل را دوباره تایید کنید." };
  }

  const reservation = randomBytes(16).toString("hex");
  const namePath = usernamePath(username);
  const contactPath = email
    ? `emails/${sha(email)}.json`
    : `phones/${pending.phone}.json`;
  let nameClaimed = false;
  try {
    nameClaimed = await claimIndex(namePath, reservation);
  } catch {
    return { ok: false as const, error: "ثبت‌نام موقتاً در دسترس نیست؛ دوباره تلاش کنید." };
  }
  if (!nameClaimed) return { ok: false as const, error: "این نام کاربری گرفته شده است." };

  let contactClaimed = false;
  try {
    contactClaimed = await claimIndex(contactPath, reservation);
  } catch {
    await releaseOwned(namePath, reservation, "");
    return { ok: false as const, error: "ثبت‌نام موقتاً در دسترس نیست؛ دوباره تلاش کنید." };
  }
  if (!contactClaimed) {
    await releaseOwned(namePath, reservation, "");
    return { ok: false as const, error: email ? "این ایمیل قبلاً ثبت شده است." : "این شماره قبلاً ثبت شده است." };
  }

  let userId = pending.authUserId || "";
  let profileWritten = false;
  try {
    if (email) {
      await updateEmailAuthUser(userId, email, { username, name, family, city }, password);
    } else {
      userId = await createAuthUser(pending.phone || "", { username, name, family, city }, password);
    }

    if (!(await confirmClaim(namePath, reservation, userId))) {
      await releaseOwned(namePath, reservation, userId);
      await releaseOwned(contactPath, reservation, userId);
      if (!email && userId) await deleteAuthUser(userId);
      return { ok: false as const, error: "این نام کاربری گرفته شده است." };
    }
    if (!(await confirmClaim(contactPath, reservation, userId))) {
      await releaseOwned(namePath, reservation, userId);
      await releaseOwned(contactPath, reservation, userId);
      if (!email && userId) await deleteAuthUser(userId);
      return { ok: false as const, error: email ? "این ایمیل قبلاً ثبت شده است." : "این شماره قبلاً ثبت شده است." };
    }

    const profile = keptProfile(null, {
      id: userId,
      email: email || "",
      phone: pending.phone || "",
      name,
      family,
      city,
      username,
      passwordHash: hashPassword(password),
      role: "user",
      version: 1,
      likes: [],
      saves: [],
    });
    await writeJson(`profiles/${userId}.json`, profile);
    profileWritten = true;
    await removeObject(`signup/${sha(ticket)}.json`);
    const token = randomBytes(32).toString("hex");
    await writeJson(`sessions/${sha(token)}.json`, { userId, expires: Date.now() + SESSION_TTL_MS } satisfies SessionFile);
    return { ok: true as const, token, userId, role: "user" as const, username };
  } catch (error) {
    if (!profileWritten) {
      await releaseOwned(namePath, reservation, userId);
      await releaseOwned(contactPath, reservation, userId);
      if (!email && userId) await deleteAuthUser(userId);
    }
    if (error instanceof Error && error.message === "phone-taken") {
      return { ok: false as const, error: "این شماره قبلاً ثبت شده است." };
    }
    if (error instanceof Error && error.message === "email-taken") {
      return { ok: false as const, error: "این ایمیل قبلاً ثبت شده است." };
    }
    if (profileWritten) {
      return { ok: false as const, error: "اطلاعات حساب ذخیره شد؛ دوباره با نام کاربری و رمز وارد شوید." };
    }
    return { ok: false as const, error: "ثبت‌نام انجام نشد." };
  }
}

async function provisionOwner(password: string) {
  const existing = await readJson<IndexFile>("usernames/yasin.json");
  if (existing?.userId && !isPending(existing)) return existing.userId;
  const listed = await fetch(`${projectUrl()}/auth/v1/admin/users?page=1&per_page=200`, {
    headers: authHeaders(),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  const body = listed.ok ? await listed.json() : { users: [] };
  const found = (body.users || []).find((user: { id: string; email?: string }) => user.email === "yasin@users.fadak.invalid");
  let userId = found?.id as string | undefined;
  if (!userId) {
    const res = await fetch(`${projectUrl()}/auth/v1/admin/users`, {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "yasin@users.fadak.invalid",
        email_confirm: true,
        user_metadata: { username: "yasin", role: "admin" },
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(await res.text());
    userId = (await res.json()).id as string;
  }
  await writeJson("usernames/yasin.json", { userId });
  const current = await readJson<Profile>(`profiles/${userId}.json`);
  await writeJson(
    `profiles/${userId}.json`,
    keptProfile(current, {
      id: userId,
      username: "yasin",
      passwordHash: current?.passwordHash && passwordMatches(password, current.passwordHash) ? current.passwordHash : hashPassword(password),
      role: "admin",
    }),
  );
  return userId;
}

export async function createManualAccount(rawUsername: string, rawPassword: string, rawName = "", rawFamily = "") {
  const username = normalizeUsername(rawUsername);
  const password = rawPassword;
  const name = rawName.trim() ? cleanLabel(rawName, 40) : "";
  const family = rawFamily.trim() ? cleanLabel(rawFamily, 40) : "";
  if (!accountsConfigured()) return { ok: false as const, error: "کلید امن سمت سرور Supabase تنظیم نشده است." };
  if (!username) return { ok: false as const, error: "نام کاربری معتبر نیست." };
  // This is an admin-created legacy account; the ordinary public signup policy remains unchanged.
  if (password.length < 6 || password.length > 72) return { ok: false as const, error: "رمز عبور باید بین ۶ تا ۷۲ نویسه باشد." };
  if (rawName.trim() && !name) return { ok: false as const, error: "نام معتبر نیست." };
  if (rawFamily.trim() && !family) return { ok: false as const, error: "نام خانوادگی معتبر نیست." };

  const reservation = randomBytes(16).toString("hex");
  const path = usernamePath(username);
  let claimed = false;
  try {
    claimed = await claimIndex(path, reservation);
  } catch {
    return { ok: false as const, error: "ساخت حساب موقتاً در دسترس نیست؛ دوباره تلاش کنید." };
  }
  if (!claimed) return { ok: false as const, error: "این نام کاربری قبلاً ثبت شده است." };
  let userId = "";
  try {
    userId = await createAuthUser("", { username, name: name || "", family: family || "", city: "" }, password);
    if (!(await confirmClaim(path, reservation, userId))) {
      await releaseOwned(path, reservation, userId);
      await deleteAuthUser(userId);
      return { ok: false as const, error: "این نام کاربری قبلاً ثبت شده است." };
    }
    const profile = keptProfile(null, {
      id: userId,
      email: "",
      phone: "",
      name: name || "",
      family: family || "",
      city: "",
      username,
      passwordHash: hashPassword(password),
      role: "user",
      version: 1,
      likes: [],
      saves: [],
    });
    await writeJson(`profiles/${userId}.json`, profile);
    return { ok: true as const, username, userId };
  } catch {
    await releaseOwned(path, reservation, userId);
    if (userId) await deleteAuthUser(userId);
    return { ok: false as const, error: "ساخت حساب انجام نشد؛ دسترسی Supabase Auth و Storage را بررسی کنید." };
  }
}

export async function loginWithPassword(rawUsername: string, password: string) {
  const username = normalizeUsername(rawUsername);
  if (!username || !password || password.length > 72 || !accountsConfigured()) {
    return { ok: false as const, error: "نام کاربری یا رمز عبور اشتباه است." };
  }
  const owner = adminPasswordOk(username, password);
  let userId = await userIdByUsername(username);
  if (!userId && owner) {
    try {
      userId = await provisionOwner(password);
    } catch {
      return { ok: false as const, error: "ورود انجام نشد." };
    }
  }
  if (!userId) return { ok: false as const, error: "نام کاربری یا رمز عبور اشتباه است." };
  let profile = await readJson<Profile>(`profiles/${userId}.json`);
  const matches = passwordMatches(password, profile?.passwordHash);
  if (!matches && !owner) return { ok: false as const, error: "نام کاربری یا رمز عبور اشتباه است." };
  if (owner && !matches) {
    profile = keptProfile(profile, {
      id: userId,
      username: "yasin",
      passwordHash: hashPassword(password),
      role: "admin",
    });
    await writeJson(`profiles/${userId}.json`, profile);
  }
  if (!profile) return { ok: false as const, error: "ورود انجام نشد." };
  const token = randomBytes(32).toString("hex");
  await writeJson(`sessions/${sha(token)}.json`, { userId, expires: Date.now() + SESSION_TTL_MS } satisfies SessionFile);
  const role: AccountRole = profile.role === "admin" || owner ? "admin" : "user";
  return { ok: true as const, token, userId, role, username: profile.username || username };
}

export async function touchSession(token: string | undefined) {
  if (!token || !accountsConfigured()) return;
  const path = `sessions/${sha(token)}.json`;
  const session = await readJson<SessionFile>(path);
  if (!session || session.expires < Date.now()) return;
  await writeJson(path, { userId: session.userId, expires: Date.now() + SESSION_TTL_MS } satisfies SessionFile);
}

export async function userFromToken(token: string | undefined) {
  if (!token || !accountsConfigured()) return null;
  const session = await readJson<SessionFile>(`sessions/${sha(token)}.json`);
  if (!session || session.expires < Date.now()) return null;
  return userById(session.userId);
}

export async function userById(userId: string) {
  if (!userId || !accountsConfigured()) return null;
  const profile = await readJson<Profile>(`profiles/${userId}.json`);
  if (!profile) return null;
  return publicUser(profile);
}

export async function destroySession(token: string | undefined) {
  if (!token) return;
  await removeObject(`sessions/${sha(token)}.json`);
}

/** Prevent same-process read/modify/write races; version verification remains a best-effort cross-instance guard. */
const profileMutationQueues = new Map<string, Promise<void>>();

async function withProfileMutationLock<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const previous = profileMutationQueues.get(userId) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => { release = resolve; });
  const tail = previous.catch(() => {}).then(() => current);
  profileMutationQueues.set(userId, tail);
  await previous.catch(() => {});
  try {
    return await work();
  } finally {
    release();
    if (profileMutationQueues.get(userId) === tail) profileMutationQueues.delete(userId);
  }
}

async function mutateProfile(userId: string, change: (profile: Profile) => Profile | null) {
  return withProfileMutationLock(userId, async () => {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const current = await readJson<Profile>(`profiles/${userId}.json`);
      if (!current) return null;
      const next = change({ ...current, likes: safeLikes(current.likes), saves: safeSaves(current.saves) });
      if (!next) return null;
      next.version = (current.version || 0) + 1;
      next.family = next.family || "";
      await writeJson(`profiles/${userId}.json`, next);
      const check = await readJson<Profile>(`profiles/${userId}.json`);
      if (check?.version === next.version) return next;
    }
    return null;
  });
}

export async function updateProfile(userId: string, input: { name?: string; family?: string; city?: string }) {
  let invalid = false;
  const next = await mutateProfile(userId, (profile) => {
    const name = cleanLabel(input.name ?? profile.name ?? "", 40);
    const family = cleanLabel(input.family ?? profile.family ?? "", 40);
    if (!name || !family) {
      invalid = true;
      return null;
    }
    const city = profile.city || "";
    return keptProfile(profile, { id: profile.id, name, family, city });
  });
  if (!next) {
    return {
      ok: false as const,
      error: invalid ? "نام و نام خانوادگی را کامل وارد کنید." : "ذخیره انجام نشد.",
    };
  }
  return { ok: true as const, user: publicUser(next) };
}

async function adjustCount(key: string, delta: number) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const current = (await readJson<CountsFile>("counts.json")) || { version: 0, items: {} };
    const next: CountsFile = {
      version: current.version + 1,
      items: { ...current.items, [key]: Math.max(0, (current.items[key] || 0) + delta) },
    };
    await writeJson("counts.json", next);
    const check = await readJson<CountsFile>("counts.json");
    if (check?.version === next.version) return next.items[key] || 0;
  }
  return 0;
}

export async function engagementSnapshot(userId: string) {
  if (!userId) return { likes: [], saves: [] };
  const profile = await readJson<Profile>(`profiles/${userId}.json`);
  return { likes: safeLikes(profile?.likes), saves: safeSaves(profile?.saves) };
}

export async function engagementFor(userId: string | null, keys: string[]) {
  const counts = (await readJson<CountsFile>("counts.json"))?.items || {};
  const engagement = userId ? await engagementSnapshot(userId) : { likes: [], saves: [] };
  const likes = engagement.likes;
  const saves = engagement.saves;
  const mine: Record<string, { liked: boolean; saved: boolean }> = {};
  for (const key of keys) {
    mine[key] = {
      liked: likes.includes(key),
      saved: saves.some((item) => item.key === key),
    };
  }
  const picked: Record<string, number> = {};
  for (const key of keys) picked[key] = counts[key] || 0;
  return { counts: picked, mine };
}

export async function toggleEngagement(
  userId: string,
  type: "video" | "audio" | "reel" | "poem",
  id: string,
  action: "like" | "save",
  meta: { title: string; href: string; thumb?: string },
  desired?: boolean,
) {
  const key = itemKey(type, id);
  if (!isValidEngagementKey(key)) return null;
  let delta = 0;
  const profile = await mutateProfile(userId, (current) => {
    if (action === "like") {
      const index = current.likes.indexOf(key);
      const shouldLike = typeof desired === "boolean" ? desired : index < 0;
      if (shouldLike && index < 0) {
        current.likes.push(key);
        delta = 1;
      } else if (!shouldLike && index >= 0) {
        current.likes.splice(index, 1);
        delta = -1;
      }
    } else {
      const index = current.saves.findIndex((item) => item.key === key);
      const shouldSave = typeof desired === "boolean" ? desired : index < 0;
      if (shouldSave && index < 0) {
        const thumb = safeImageRef(meta.thumb);
        current.saves.push({
          key,
          title: meta.title.slice(0, 180) || "بدون عنوان",
          href: safeInternalHref(meta.href),
          ...(thumb ? { thumb } : {}),
        });
      } else if (!shouldSave && index >= 0) {
        current.saves.splice(index, 1);
      }
    }
    return current;
  });
  if (!profile) return null;
  const count = delta === 0 ? ((await readJson<CountsFile>("counts.json"))?.items[key] || 0) : await adjustCount(key, delta);
  return {
    count,
    liked: profile.likes.includes(key),
    saved: profile.saves.some((item) => item.key === key),
  };
}

export async function absorbBox(userId: string, box: EngageBox) {
  if (!userId || (box.likes.length === 0 && box.saves.length === 0)) return false;
  const added: string[] = [];
  let savesChanged = false;
  const profile = await mutateProfile(userId, (current) => {
    added.length = 0;
    savesChanged = false;
    for (const key of new Set(box.likes.filter(isValidEngagementKey))) {
      if (!current.likes.includes(key)) {
        current.likes.push(key);
        added.push(key);
      }
    }
    for (const item of safeSaves(box.saves)) {
      if (current.saves.some((saved) => saved.key === item.key)) continue;
      current.saves.push(item);
      savesChanged = true;
    }
    return current;
  });
  if (!profile) return false;
  for (const key of added) await adjustCount(key, 1);
  return added.length > 0 || savesChanged || box.likes.length > 0 || box.saves.length > 0;
}

export async function removeSave(userId: string, key: string) {
  if (!isValidEngagementKey(key)) return null;
  const profile = await mutateProfile(userId, (current) => {
    current.saves = current.saves.filter((item) => item.key !== key);
    return current;
  });
  if (!profile) return null;
  return profile.saves;
}

export async function userIdByUsername(raw: string) {
  const username = normalizeUsername(raw);
  if (!accountsConfigured() || !username) return null;
  const file = await readJson<IndexFile>(usernamePath(username));
  if (!file?.userId || isPending(file)) return null;
  return file.userId;
}

export async function accountEmailByUsername(raw: string) {
  const username = normalizeUsername(raw);
  if (!username || !accountsConfigured()) return null;
  const userId = await userIdByUsername(username);
  if (!userId) return null;
  const profile = await readJson<Profile>(`profiles/${userId}.json`);
  const email = normalizeEmail(profile?.email || "");
  return email && !email.endsWith("@users.fadak.invalid") ? email : null;
}

export async function mirrorEngagement(userId: string, likes: string[], saves: Profile["saves"]) {
  if (!accountsConfigured() || !userId) return;
  await mutateProfile(userId, (profile) => ({
    ...profile,
    likes: safeLikes(likes),
    saves: safeSaves(saves),
  }));
}

export async function favoritesOf(userId: string) {
  const profile = await readJson<Profile>(`profiles/${userId}.json`);
  return safeSaves(profile?.saves);
}

export async function listAccounts() {
  if (!accountsConfigured()) return [];
  const users: {
    id: string;
    created_at?: string;
    email?: string;
    app_metadata?: { role?: string };
    user_metadata?: { phone?: string; display_name?: string; username?: string; name?: string; family?: string; city?: string; likes?: unknown; saves?: unknown };
  }[] = [];
  const perPage = 200;
  try {
    for (let page = 1; page <= 20; page += 1) {
      const res = await fetch(`${projectUrl()}/auth/v1/admin/users?page=${page}&per_page=${perPage}`, {
        headers: authHeaders(),
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) return [];
      const body = await res.json() as { users?: typeof users };
      const batch = Array.isArray(body.users) ? body.users : [];
      users.push(...batch);
      if (batch.length < perPage) break;
    }
  } catch {
    return [];
  }

  const profiles = await Promise.all(users.map((user) => readJson<Profile>(`profiles/${user.id}.json`)));
  return users.flatMap((user, index) => {
    if (user.email === LEDGER_EMAIL) return [];
    const profile = profiles[index];
    const meta = user.user_metadata || {};
    const username = profile?.username || meta.username || "";
    if (!profile && !meta.phone && !username && user.email !== "yasin@users.fadak.invalid") return [];
    const name = [profile?.name || meta.name, profile?.family || meta.family].filter(Boolean).join(" ") || meta.display_name || "";
    const realEmail = profile?.email || (user.email?.endsWith("@users.fadak.invalid") ? "" : user.email || "");
    return [{
      id: user.id,
      username,
      email: realEmail,
      phone: profile?.phone || meta.phone || "",
      name,
      city: profile?.city || meta.city || "",
      role: profile?.role === "admin" || user.app_metadata?.role === "admin" ? "admin" : "user",
      likes: safeLikes(profile?.likes ?? meta.likes).length,
      saves: safeSaves(profile?.saves ?? meta.saves).length,
      createdAt: user.created_at || "",
    }];
  });
}

export function adminPasswordOk(username: string | undefined, password: string | undefined) {
  const normalized = username ? normalizeUsername(username) : null;
  if (normalized !== "yasin" || !password) return false;
  const expected = Buffer.from("7a3e6e22ce88a71d828e2772049b725fa5e1db1ca870332feeba953001441299", "hex");
  const actual = scryptSync(password, "fadak-admin-salt-v1", 32);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
