import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/admin-supabase";
import { supabase } from "@/lib/supabase";
import { englishCeremonySlug } from "@/lib/ceremony";
import { ceremonyStatusForDate, comparePersianDates, ensurePersianYear, parsePersianDate, tehranJalaliDate } from "@/lib/jalali";

type TelegramMediaFile = {
  file_id: string;
  file_name?: string;
  mime_type?: string;
  duration?: number;
  thumbnail?: { file_id: string };
  thumb?: { file_id: string };
};
type TelegramEvent = { id: string; title?: string; slug?: string; date_fa?: string; speaker?: string; maddah?: string; location?: string; status?: string };
type TelegramPost = {
  text?: string;
  caption?: string;
  photo?: { file_id: string }[];
  voice?: TelegramMediaFile;
  audio?: TelegramMediaFile;
  video?: TelegramMediaFile;
  document?: TelegramMediaFile;
};
type TelegramChat = { id: number; username?: string; type?: string };
type TelegramChannelPost = TelegramPost & { chat?: TelegramChat };
type TelegramMessage = TelegramPost & { chat: TelegramChat; forward_from?: unknown; forward_from_chat?: unknown };
type TelegramUpdate = { channel_post?: TelegramChannelPost; message?: TelegramMessage };

const DEFAULT_ALLOWED_TELEGRAM_CHANNELS = ["@fadakinfo_channel", "@hoseintaheri_telegram"];

function isAllowedTelegramChannel(post: TelegramChannelPost) {
  const configured = process.env.TELEGRAM_ALLOWED_CHANNELS;
  const allowlist = (configured ? configured.split(",") : DEFAULT_ALLOWED_TELEGRAM_CHANNELS)
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  const username = post.chat?.username?.replace(/^@/, "").toLowerCase();
  const chatId = post.chat?.id == null ? "" : String(post.chat.id);

  return allowlist.some((entry) => {
    if (/^-?\d+$/.test(entry)) return entry === chatId;
    return entry.replace(/^@/, "") === username;
  });
}

// استخراج تاریخ شمسی از متن
function extractDate(text: string): string | null {
  const m = text.match(/(\d{1,2})\s+(فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند)/);
  if (m) return `${m[1]} ${m[2]}`;
  const fa = text.match(/([۰-۹]{1,2})\s+(فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند)/);
  if (fa) {
    const num = fa[1].replace(/[۰-۹]/g, (d: string) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d).toString());
    return `${num} ${fa[2]}`;
  }
  return null;
}

function parseCeremony(text: string) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  let title = "";
  let speaker = "";
  const maddahs: string[] = [];
  let dateFa = "";
  let inMaddah = false;

  for (const line of lines) {
    if (line.includes("📌")) title = line.replace("📌|", "").replace("📌", "").trim();
    if (line.includes("سخنران")) {
      const parts = line.split(":");
      speaker = (parts[1] || "").trim();
      inMaddah = false;
    } else if (line.includes("مداحان") || line.includes("مداح :")) {
      inMaddah = true;
    } else if (line.includes("📅")) {
      dateFa = line.replace("📅|", "").replace("📅", "").trim();
      inMaddah = false;
    } else if (inMaddah) {
      if (line.includes("📅") || line.includes("⬇️") || line.includes("🔹") || line.includes("www.") || line.includes("💠") || line.includes("📷")) {
        inMaddah = false;
      } else if (line.startsWith("#") || line.includes("کربلایی") || line.includes("حاج")) {
        const clean = line.replace("#", "").replace(/_/g, " ").trim();
        if (clean && !clean.includes("فدائیان")) maddahs.push(clean);
      } else if (line.length > 0) {
        maddahs.push(line);
      }
    }
  }

  const speakerIdx = lines.findIndex((l) => l.includes("سخنران"));
  if (!speaker && speakerIdx >= 0 && lines[speakerIdx + 1]) speaker = lines[speakerIdx + 1].trim();

  const maddahStr = maddahs.length > 0 ? [...new Set(maddahs)].join("، ") : extractMaddahs(text);
  const descParts = [title, speaker ? `سخنران: ${speaker}` : "", maddahStr ? `مداحان: ${maddahStr}` : ""].filter(Boolean);
  const description = descParts.join("\n");

  return { title: title || "مراسم فدک", speaker, maddah: maddahStr, dateFa, description };
}

function extractMaddahs(text: string): string {
  const tags = text.match(/#کربلایی_[^\s#]+/g) || text.match(/#حاج_[^\s#]+/g) || [];
  const names = [...new Set(tags.map((t) => t.replace("#", "").replace(/_/g, " ").trim()))];
  return names.length > 0 ? names.join("، ") : "کربلایی حسین طاهری";
}

function getSubtitle(text: string): string {
  if (!text) return "";
  let sub = text.split("\n")[0].trim();
  sub = sub.split("مجلس")[0].trim();
  sub = sub.replace(/\|\s*$/, "").trim();
  sub = sub.replace(/#\S+/g, "").trim();
  sub = sub.replace(/^[🔊📷🎬📌📅\s]+/, "").trim();
  return sub.slice(0, 80);
}

function eventDatabase() {
  return getAdminSupabase() || supabase;
}

async function datedEvents(): Promise<TelegramEvent[]> {
  const db = eventDatabase();
  if (!db) return [];
  const { data } = await db.from("events").select("*").limit(200);
  return [...((data || []) as TelegramEvent[])].sort((a, b) => comparePersianDates(a.date_fa || "", b.date_fa || ""));
}

async function findOrCreateEvent(text: string): Promise<TelegramEvent | null> {
  const db = eventDatabase();
  if (!db) return null;

  const parsed = parseCeremony(text);
  const rawDate = parsed.dateFa || extractDate(text) || "";
  const eventDate = ensurePersianYear(rawDate);
  const wanted = parsePersianDate(eventDate);

  // Only calendar announcements with an extractable Jalali date can create or match an event.
  if (!wanted) return null;

  const rows = await datedEvents();
  const sameDay = rows.filter((event) => {
    const found = parsePersianDate(event.date_fa || "");
    return Boolean(found && found.d === wanted.d && found.m === wanted.m);
  });
  const currentYear = tehranJalaliDate().jy;
  const match = sameDay.find((event) => parsePersianDate(event.date_fa || "")?.y === wanted.y)
    || (wanted.y === currentYear
      ? sameDay.find((event) => !parsePersianDate(event.date_fa || "")?.y)
      : undefined);

  if (match) {
    const status = ceremonyStatusForDate(eventDate);
    const matchedDate = parsePersianDate(match.date_fa || "");
    const needsYear = Boolean(matchedDate && !matchedDate.y);
    if (status && (status !== match.status || needsYear)) {
      const changes = { status, ...(needsYear ? { date_fa: eventDate } : {}) };
      const { data: updated, error } = await db
        .from("events")
        .update(changes)
        .eq("id", match.id)
        .select()
        .maybeSingle();
      if (!error && updated) return updated as TelegramEvent;

      // RLS blocks public updates; this narrow RPC may also add a missing year for the same calendar day.
      if (supabase) {
        const { data: synced } = await supabase.rpc("sync_event_for_date", {
          p_event_id: match.id,
          p_event_date_fa: eventDate,
        });
        if (synced === "upcoming" || synced === "past") {
          return { ...match, ...(needsYear ? { date_fa: eventDate } : {}), status: synced };
        }
      }
    }
    return { ...match, ...(needsYear ? { date_fa: eventDate } : {}), status: status || match.status };
  }

  const date_fa = eventDate || rawDate || text;
  const status = ceremonyStatusForDate(date_fa) || "past";
  const slug = englishCeremonySlug(date_fa);
  const { data: created } = await db
    .from("events")
    .insert({ title: parsed.title, slug, date_fa, speaker: parsed.speaker, status, maddah: parsed.maddah, description: parsed.description })
    .select()
    .single();
  return created as TelegramEvent | null;
}

function contentTypeFor(ext: string) {
  const types: Record<string, string> = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
    mp3: "audio/mpeg", ogg: "audio/ogg", oga: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac",
    mp4: "video/mp4", m4v: "video/x-m4v", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska",
  };
  return types[ext.toLowerCase()] || "application/octet-stream";
}

async function downloadAndUpload(fileId: string, bucket: string, ext: string, objectName?: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !supabase) return null;
  try {
    const fileRes = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${fileId}`, { signal: AbortSignal.timeout(10_000) });
    const fileJson = await fileRes.json() as { ok?: boolean; result?: { file_path?: string } };
    const filePath = fileJson?.result?.file_path;
    if (!fileRes.ok || !filePath) return null;
    const dlRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`, { signal: AbortSignal.timeout(30_000) });
    if (!dlRes.ok) return null;
    const buf = await dlRes.arrayBuffer();
    const name = objectName || `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from(bucket).upload(name, buf, {
      contentType: contentTypeFor(ext),
      upsert: true,
    });
    if (error) return null;
    const { data } = supabase.storage.from(bucket).getPublicUrl(name);
    return data.publicUrl;
  } catch {
    return null;
  }
}

function videoExtension(file: TelegramMediaFile) {
  const named = file.file_name?.split(".").pop()?.toLowerCase() || "";
  if (/^[a-z0-9]{2,8}$/.test(named)) return named;
  const mime = file.mime_type?.toLowerCase() || "";
  if (mime === "video/webm") return "webm";
  if (mime === "video/quicktime") return "mov";
  if (mime === "video/x-matroska") return "mkv";
  if (mime === "video/x-m4v") return "m4v";
  return "mp4";
}

function videoDuration(seconds: number | undefined) {
  if (!Number.isFinite(seconds) || !seconds || seconds < 0) return null;
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

async function saveTelegramVideo(file: TelegramMediaFile, event: TelegramEvent, title: string) {
  if (!supabase || !file.file_id || !event.id) return;
  const ext = videoExtension(file);
  const base = `${Date.now()}-${crypto.randomUUID()}`;
  const objectPath = `ceremony/${event.id}/${base}.${ext}`;
  const url = await downloadAndUpload(file.file_id, "videos", ext, objectPath);
  if (!url) return;
  const safeTitle = (title || file.file_name || "ویدیو مراسم").slice(0, 180);
  const { error } = await supabase.from("videos").insert({
    event_id: event.id,
    title: safeTitle,
    aparat_id: `file-${objectPath}`,
    thumbnail: null,
    duration: videoDuration(file.duration),
  });
  if (error) {
    // در دیتابیس‌های قدیمی‌تر، دست‌کم در آلبوم همان مراسم به صورت ویدیوی مستقیم قابل پخش بماند.
    await supabase.from("photos").insert({ event_id: event.id, url, caption: `ویدیو مراسم: ${safeTitle}` });
  }
}

function isUnrelatedPhoto(text: string) {
  return /نماهنگ|پیام تقدیر|پیام تسلیت|﷽|Music|آپارات/.test(text || "");
}

async function handlePost(post: TelegramPost) {
  if (!supabase) return;
  const text = (post.text as string) || (post.caption as string) || "";
  const hasMedia = Boolean(post.photo || post.voice || post.audio || post.video || post.document);
  const isEventText = text.includes("#مراسم") || text.includes("#روضه") || text.includes("روضه") || text.includes("مجلس") || text.includes("مراسم") || text.includes("📌");

  let event: TelegramEvent | null = null;
  if (isEventText && text) {
    event = await findOrCreateEvent(text);
    if (!event && hasMedia) {
      const rows = await datedEvents();
      event = rows[0] || null;
    }
  } else if (hasMedia) {
    const rows = await datedEvents();
    event = rows[0] || null;
  } else if (text) {
    return;
  }

  if (!event) return;

  const subtitle = getSubtitle(text);

  if (post.photo?.length) {
    const fileId = post.photo[post.photo.length - 1].file_id;
    const url = await downloadAndUpload(fileId, "photos", "jpg");
    if (url && !isUnrelatedPhoto(text)) await supabase.from("photos").insert({ event_id: event.id, url, caption: null });
  }

  const audioFile = post.voice || post.audio;
  if (audioFile?.file_id) {
    const ext = audioFile.mime_type?.includes("mpeg") ? "mp3" : "ogg";
    const url = await downloadAndUpload(audioFile.file_id, "audios", ext);
    if (url) await supabase.from("audios").insert({ event_id: event.id, title: subtitle || audioFile.file_name || "صوت مراسم", file_url: url });
  }

  if (post.video?.file_id) {
    await saveTelegramVideo(post.video, event, subtitle || post.video.file_name || "ویدیو مراسم");
  }

  if (post.document?.file_id) {
    const mime = post.document.mime_type || "";
    const ext = (post.document.file_name || "file").split(".").pop() || "bin";
    if (mime.startsWith("audio")) {
      const url = await downloadAndUpload(post.document.file_id, "audios", ext);
      if (url) await supabase.from("audios").insert({ event_id: event.id, title: subtitle || post.document.file_name || "صوت مراسم", file_url: url });
    } else if (mime.startsWith("video")) {
      await saveTelegramVideo(post.document, event, subtitle || post.document.file_name || "ویدیو مراسم");
    }
  }
}

async function sendMessage(token: string, chatId: number, text: string) {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
  });
}

export async function POST(req: Request) {
  try {
    const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (webhookSecret && req.headers.get("x-telegram-bot-api-secret-token") !== webhookSecret) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }

    const update = await req.json() as TelegramUpdate;
    const token = process.env.TELEGRAM_BOT_TOKEN;

    const channelPost = update?.channel_post;
    if (channelPost) {
      // Do not accept public channel payloads until Telegram's shared webhook secret is configured.
      if (!webhookSecret) return NextResponse.json({ ok: true });
      if (!isAllowedTelegramChannel(channelPost)) return NextResponse.json({ ok: true });
      await handlePost(channelPost);
      return NextResponse.json({ ok: true });
    }

    const msg = update?.message;
    if (!msg) return NextResponse.json({ ok: true });

    const chatId = msg.chat.id;
    const text = (msg.text as string) || (msg.caption as string) || "";
    const hasMedia = Boolean(msg.photo || msg.voice || msg.audio || msg.video || msg.document);

    if (hasMedia || msg.forward_from || msg.forward_from_chat || text.includes("روضه") || text.includes("مجلس") || text.includes("مراسم")) {
      await handlePost(msg);
      if (token && hasMedia) {
        await sendMessage(token, chatId, "✅ دریافت شد و به آرشیو اضافه شد!");
      }
      return NextResponse.json({ ok: true });
    }

    // دستورات بات
    if (token) {
      if (text.startsWith("/start")) {
        await sendMessage(token, chatId, `سلام! به بات فدک خوش آمدید 🕌

دستورات:
• /next — مراسم بعدی
• /latest — آخرین آثار
• /search [کلمه] — جستجو
• /hadith — حدیث روز
• /subscribe — یادآور مراسم
• /serve — ثبت‌نام خادم
• /support — کمک به هیئت
• /link — صفحات حسین طاهری

سایت: https://fadak-site-murex.vercel.app`);
      } else if (text.startsWith("/next")) {
        if (supabase) {
          const { data: eventRows } = await supabase.from("events").select("*");
          const data = [...(eventRows || [])]
            .filter((event) => ceremonyStatusForDate(event.date_fa || "") === "upcoming")
            .sort((a, b) => comparePersianDates(b.date_fa || "", a.date_fa || ""))[0];
          if (data) {
            await sendMessage(token, chatId, `🕌 <b>${data.title}</b>

📅 ${data.date_fa}
${data.speaker ? `🎤 سخنران: ${data.speaker}\n` : ""}🎙️ مداحان: ${data.maddah || "کربلایی حسین طاهری"}
📍 ${data.location || "حسینیه سیدالشهدا (ع)"}
🗺️ https://maps.app.goo.gl/VH1DNAbp3PgNZ9zK8

جزئیات: https://fadak-site-murex.vercel.app/archive/${data.slug}`);
          } else {
            await sendMessage(token, chatId, "مراسم آینده‌ای ثبت نشده است.");
          }
        }
      } else if (text.startsWith("/latest")) {
        if (supabase) {
          const { data } = await supabase.from("audios").select("*").order("created_at", { ascending: false }).limit(5);
          if (data && data.length > 0) {
            const list = data.map((a, i) => `${i + 1}. ${a.title}`).join("\n");
            await sendMessage(token, chatId, `🎵 <b>آخرین صوت‌ها:</b>\n\n${list}\n\nمشاهده همه: https://fadak-site-murex.vercel.app/audio`);
          } else {
            await sendMessage(token, chatId, "صوتی یافت نشد.");
          }
        }
      } else if (text.startsWith("/search")) {
        const query = text.replace("/search", "").trim();
        if (!query) {
          await sendMessage(token, chatId, "استفاده: /search [کلمه کلیدی]");
        } else if (supabase) {
          const { data: events } = await supabase.from("events").select("*").ilike("title", `%${query}%`).limit(5);
          const { data: audios } = await supabase.from("audios").select("*").ilike("title", `%${query}%`).limit(5);
          let reply = `🔍 نتایج جستجو برای «${query}»:\n\n`;
          if (events && events.length > 0) {
            reply += "🕌 مراسم‌ها:\n" + events.map((e) => `• ${e.title} — ${e.date_fa}`).join("\n") + "\n\n";
          }
          if (audios && audios.length > 0) {
            reply += "🎵 صوت‌ها:\n" + audios.map((a) => `• ${a.title}`).join("\n");
          }
          if (!events?.length && !audios?.length) {
            reply += "نتیجه‌ای یافت نشد.";
          }
          await sendMessage(token, chatId, reply);
        }
      } else if (text.startsWith("/hadith")) {
        await sendMessage(token, chatId, `📜 <b>حدیث روز:</b>

«إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ»
همانا اعمال به نیت‌ها بستگی دارد.

📚 صحیح بخاری و مسلم`);
      } else if (text.startsWith("/subscribe")) {
        await sendMessage(token, chatId, `🔔 <b>یادآور مراسم</b>

شما مشترک یادآور مراسم‌های فدک شدید! ۲۴ ساعت و چند ساعت قبل از هر مراسم به شما اطلاع‌رسانی می‌کنیم.

سایت: https://fadak-site-murex.vercel.app/events`);
      } else if (text.startsWith("/serve")) {
        await sendMessage(token, chatId, `🤝 <b>ثبت‌نام خادم</b>

برای ثبت‌نام خادم به این صفحه بروید:
https://fadak-site-murex.vercel.app/khadam

هر مهارتی ارزشمند است — صوت، تصویر، تدوین، عکاسی و...`);
      } else if (text.startsWith("/support")) {
        await sendMessage(token, chatId, `❤️ <b>کمک به هیئت</b>

برای حمایت مالی از مراسم‌ها:
https://fadak-site-murex.vercel.app/donate

از حمایت شما سپاسگزاریم.`);
      } else if (text.startsWith("/link")) {
        await sendMessage(token, chatId, `🔗 <b>صفحات حسین طاهری:</b>

https://fadak-site-murex.vercel.app/link

زیلینک: https://zil.ink/taheri_net`);
      } else if (text.startsWith("/events")) {
        await sendMessage(token, chatId, `🕌 <b>مراسم آینده:</b>

مجلس روضه هفتگی — هر سه‌شنبه، ساعت ۱۹:۳۰
حسینیه سیدالشهدا (ع)، تهران
🗺️ https://maps.app.goo.gl/VH1DNAbp3PgNZ9zK8

جزئیات: https://fadak-site-murex.vercel.app/events`);
      } else {
        await sendMessage(token, chatId, "سلام! من بات فدک هستم. /start برای مشاهده دستورات.");
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
