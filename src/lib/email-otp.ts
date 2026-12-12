import "server-only";

type SupabaseOtpUser = {
  id?: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

export type VerifiedEmailOtp = {
  userId: string;
  email: string;
  userMetadata: Record<string, unknown>;
};

function projectUrl() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
}

function publicKey() {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
}

export function normalizeEmail(input: string) {
  const email = input.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function emailSignupEnabled() {
  return process.env.FADAK_EMAIL_SIGNUP_ENABLED === "true";
}

function headers() {
  const key = publicKey();
  return { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}

export async function sendEmailOtp(rawEmail: string) {
  const email = normalizeEmail(rawEmail);
  const base = projectUrl();
  if (!email) return { ok: false as const, error: "نشانی ایمیل معتبر نیست." };
  if (!emailSignupEnabled()) return { ok: false as const, error: "ثبت‌نام ایمیلی هنوز برای این محیط فعال نشده است." };
  if (!base || !publicKey()) return { ok: false as const, error: "ارسال آزمایشی کد ایمیل در این محیط تنظیم نشده است." };

  try {
    const res = await fetch(`${base}/auth/v1/otp`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ email, create_user: true }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return { ok: false as const, error: "ارسال کد انجام نشد؛ سرویس ایمیل آزمایشی ممکن است این نشانی را نپذیرد." };
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "ارتباط با سرویس ایمیل برقرار نشد. کمی بعد دوباره تلاش کنید." };
  }
}

export async function verifyEmailOtp(rawEmail: string, rawCode: string): Promise<VerifiedEmailOtp | null> {
  const email = normalizeEmail(rawEmail);
  const token = rawCode.trim();
  const base = projectUrl();
  if (!emailSignupEnabled() || !email || !/^\d{4,8}$/.test(token) || !base || !publicKey()) return null;

  try {
    const res = await fetch(`${base}/auth/v1/verify`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ email, token, type: "email" }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const body = await res.json() as { user?: SupabaseOtpUser };
    const user = body.user;
    if (!user?.id || normalizeEmail(String(user.email || "")) !== email) return null;
    return {
      userId: user.id,
      email,
      userMetadata: user.user_metadata && typeof user.user_metadata === "object" ? user.user_metadata : {},
    };
  } catch {
    return null;
  }
}
