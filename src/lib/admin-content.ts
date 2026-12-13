import { normalizePersianOrthography } from "@/lib/persian-orthography.mjs";

export type AdminContentKind = "events" | "audios" | "photos" | "videos" | "poems" | "reels";
export type AdminContentFieldKind = "text" | "url" | "textarea" | "select";

export type AdminContentField = {
  name: string;
  label: string;
  kind?: AdminContentFieldKind;
  required?: boolean;
  maxLength?: number;
  defaultValue?: string;
  options?: { value: string; label: string }[];
  hint?: string;
};

export type AdminContentDefinition = {
  kind: AdminContentKind;
  table: string;
  label: string;
  description: string;
  fields: AdminContentField[];
};

export const ADMIN_CONTENT: AdminContentDefinition[] = [
  {
    kind: "events",
    table: "events",
    label: "مراسم‌ها",
    description: "اطلاعات مراسم، نشانی، پوستر و وضعیت انتشار در آرشیو.",
    fields: [
      { name: "title", label: "عنوان مراسم", required: true, maxLength: 180 },
      { name: "slug", label: "نشانی کوتاه لاتین (slug)", required: true, maxLength: 90, hint: "فقط حروف لاتین کوچک، عدد و خط تیره؛ نشانی فعلی را بی‌دلیل عوض نکنید." },
      { name: "date_fa", label: "تاریخ شمسی", required: true, maxLength: 120 },
      { name: "date_hijri", label: "تاریخ قمری", maxLength: 120 },
      { name: "speaker", label: "سخنران", maxLength: 160 },
      { name: "maddah", label: "مداح", maxLength: 160, defaultValue: "کربلایی حسین طاهری" },
      { name: "location", label: "نام مکان", maxLength: 240 },
      { name: "address", label: "نشانی کامل", kind: "textarea", maxLength: 1000 },
      { name: "map_url", label: "پیوند مسیریابی", kind: "url", maxLength: 1000 },
      { name: "poster_url", label: "نشانی پوستر", kind: "url", maxLength: 1000 },
      { name: "status", label: "وضعیت", kind: "select", required: true, defaultValue: "upcoming", options: [
        { value: "upcoming", label: "آینده" },
        { value: "past", label: "گذشته" },
      ] },
      { name: "description", label: "توضیحات", kind: "textarea", maxLength: 5000 },
    ],
  },
  {
    kind: "audios",
    table: "audios",
    label: "صوت‌ها",
    description: "عنوان، مراسم مرتبط، پیوند فایل و مدت صوت. برای فایل بزرگ از نشانی عمومی Storage استفاده کنید.",
    fields: [
      { name: "title", label: "عنوان صوت", required: true, maxLength: 180 },
      { name: "event_id", label: "شناسهٔ مراسم (اختیاری)", maxLength: 36, hint: "UUID مراسم را از فهرست مراسم‌ها بردارید؛ خالی بماند یعنی بدون پیوند به مراسم." },
      { name: "file_url", label: "نشانی فایل صوتی", kind: "url", required: true, maxLength: 1500 },
      { name: "duration", label: "مدت (مثل 04:32)", maxLength: 30 },
    ],
  },
  {
    kind: "videos",
    table: "videos",
    label: "نماهنگ‌ها و ویدیوها",
    description: "شناسهٔ آپارات یا شناسهٔ فایل موجود، پوستر، مدت و مراسم مرتبط.",
    fields: [
      { name: "title", label: "عنوان ویدیو", required: true, maxLength: 180 },
      { name: "event_id", label: "شناسهٔ مراسم (اختیاری)", maxLength: 36 },
      { name: "aparat_id", label: "شناسهٔ آپارات یا فایل", required: true, maxLength: 120, hint: "شناسهٔ واقعی آپارات؛ برای فایل‌های ذخیره‌شده در مسیر فعلی، قالب پشتیبانی‌شدهٔ file-… را حفظ کنید." },
      { name: "thumbnail", label: "نشانی تصویر بندانگشتی", kind: "url", maxLength: 1500 },
      { name: "duration", label: "مدت", maxLength: 30 },
    ],
  },
  {
    kind: "photos",
    table: "photos",
    label: "تصاویر",
    description: "نشانی، زیرنویس و مراسم مرتبط. ویرایش رکورد، فایل فیزیکی را حذف یا جابه‌جا نمی‌کند.",
    fields: [
      { name: "event_id", label: "شناسهٔ مراسم (اختیاری)", maxLength: 36 },
      { name: "url", label: "نشانی تصویر", kind: "url", required: true, maxLength: 1500 },
      { name: "caption", label: "زیرنویس", maxLength: 500 },
    ],
  },
  {
    kind: "poems",
    table: "poems",
    label: "اشعار و متون",
    description: "عنوان، شاعر، متن و مراسم مرتبط.",
    fields: [
      { name: "title", label: "عنوان", required: true, maxLength: 180 },
      { name: "poet", label: "شاعر / اجراکننده", maxLength: 180 },
      { name: "event_id", label: "شناسهٔ مراسم (اختیاری)", maxLength: 36 },
      { name: "body", label: "متن", kind: "textarea", required: true, maxLength: 30000 },
    ],
  },
  {
    kind: "reels",
    table: "reels",
    label: "ریلزها",
    description: "برای ریلز، نشانی نسخهٔ اصلی را وارد کنید و در صورت وجود، نسخه‌های کم‌حجمِ جداگانه را هم ثبت کنید. تغییر کیفیت به فایل واقعیِ ازپیش‌تبدیل‌شده نیاز دارد؛ سیستم URL اصلی را جعل یا دستکاری نمی‌کند.",
    fields: [
      { name: "title", label: "عنوان ریلز", required: true, maxLength: 180 },
      { name: "video_url", label: "نشانی نسخهٔ اصلی", kind: "url", required: true, maxLength: 1500 },
      { name: "video_url_medium", label: "نسخهٔ کم‌حجم متوسط (اختیاری)", kind: "url", maxLength: 1500, hint: "نسخهٔ MP4 جداگانه، مناسب اینترنت متوسط/3G؛ برای فعال‌شدن ستون‌ها یک بار supabase/reels-adaptive.sql را اجرا کنید." },
      { name: "video_url_low", label: "نسخهٔ کم‌حجم (اختیاری)", kind: "url", maxLength: 1500, hint: "نسخهٔ MP4 جداگانه برای 2G یا صرفه‌جویی داده؛ اگر خالی باشد از نسخهٔ متوسط یا اصلی استفاده می‌شود." },
      { name: "cover_url", label: "نشانی تصویر روی جلد", kind: "url", maxLength: 1500 },
      { name: "duration", label: "مدت", maxLength: 30 },
    ],
  },
];

export function isAdminContentKind(value: string): value is AdminContentKind {
  return ADMIN_CONTENT.some((item) => item.kind === value);
}

export function adminContentDefinition(kind: AdminContentKind) {
  return ADMIN_CONTENT.find((item) => item.kind === kind)!;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SAFE_ID = /^[A-Za-z0-9_-]{1,120}$/;
const STORED_VIDEO_ID = /^file-ceremony\/[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9._-]{1,80}\.(?:mp4|webm|mov|m4v|mkv)$/i;

function safeUrl(raw: string) {
  const value = raw.trim();
  if (!value) return "";
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("..")) return value;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export class AdminContentValidationError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export function parseAdminContentForm(kind: AdminContentKind, form: FormData) {
  const def = adminContentDefinition(kind);
  const row: Record<string, string | null> = {};
  for (const field of def.fields) {
    const raw = form.get(field.name);
    const value = typeof raw === "string" ? raw.trim().slice(0, field.maxLength || 5000) : "";
    if (field.required && !value) throw new AdminContentValidationError("required");
    if (!value) {
      // Keep optional adaptive columns out of writes until the migration is applied.
      if (kind === "reels" && (field.name === "video_url_medium" || field.name === "video_url_low")) continue;
      row[field.name] = null;
      continue;
    }
    if (field.name === "slug" && !SLUG.test(value)) throw new AdminContentValidationError("slug");
    if (field.name === "event_id" && !UUID.test(value)) throw new AdminContentValidationError("event-id");
    if (field.kind === "url") {
      const url = safeUrl(value);
      if (!url) throw new AdminContentValidationError("url");
      row[field.name] = url;
      continue;
    }
    if (field.name === "status" && value !== "upcoming" && value !== "past") throw new AdminContentValidationError("status");
    if (field.name === "aparat_id" && !SAFE_ID.test(value) && !STORED_VIDEO_ID.test(value)) throw new AdminContentValidationError("video-id");
    row[field.name] = value;
  }
  return row;
}

export function parseAdminHadithForm(form: FormData) {
  const day = String(form.get("day") || "").trim();
  const imam = normalizePersianOrthography(String(form.get("imam") || "")).slice(0, 240);
  const text = normalizePersianOrthography(String(form.get("text") || "")).slice(0, 4000);
  const parsedDay = new Date(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(parsedDay.getTime()) || parsedDay.toISOString().slice(0, 10) !== day) {
    throw new AdminContentValidationError("day");
  }
  if (!imam || !text) throw new AdminContentValidationError("required");
  return {
    day,
    text,
    translation: text,
    source: `admin-v1:${imam}`,
  };
}
