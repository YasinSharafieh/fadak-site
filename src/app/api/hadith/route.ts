import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/admin-supabase";
import { supabase as publicSupabase } from "@/lib/supabase";
import { normalizePersianOrthography } from "@/lib/persian-orthography.mjs";

type CacheRow = {
  day: string;
  text: string | null;
  translation: string | null;
  source: string | null;
};

type DailyHadith = { text: string; imam: string };

const CACHE_PREFIX = "hadithlib-v1:";
const MANUAL_PREFIX = "admin-v1:";
const COLUMNS = "day,text,translation,source";

function tehranDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function cachedHadith(row: CacheRow | null | undefined): DailyHadith | null {
  if (!row?.translation || !row.source) return null;
  const prefix = row.source.startsWith(CACHE_PREFIX)
    ? CACHE_PREFIX
    : row.source.startsWith(MANUAL_PREFIX)
      ? MANUAL_PREFIX
      : "";
  if (!prefix) return null;
  const imam = normalizePersianOrthography(row.source.slice(prefix.length));
  const text = normalizePersianOrthography(row.translation);
  if (!imam || !text || imam.length > 240 || text.length > 4000) return null;
  return { text, imam };
}

function widgetUrl() {
  // Hadithlib's official generated embed script, configured for Persian text + narrator only.
  const segments = [
    "random", "a6150e", "Tahoma", "10", "normal", "ffcfcd",
    "1f95a6", "Tahoma", "11", "normal", "c9f8ff",
    "864d2b", "Traditional Arabic", "18", "bold", "ffc39f",
    "20483E", "Tahoma", "12", "normal", "6bfdd9",
    "CD8F6A", "Tahoma", "10", "normal", "fbe8dc",
    "BFAD7B", "double", "3", "fefce7", "58",
    "0", "0", "1", "0", "1", "0", "1", "0",
  ];
  return `https://www.hadithlib.com/hadithlibjs/${segments.map((part) => encodeURIComponent(part)).join("/")}/`;
}

function documentWriteHtml(source: string) {
  const marker = /document\.write\s*\(/g;
  const found = marker.exec(source);
  if (!found) return null;
  let index = marker.lastIndex;
  const quote = source[index];
  if (quote !== "'" && quote !== '"') return null;
  index += 1;
  let result = "";
  while (index < source.length) {
    const char = source[index++];
    if (char === quote) return result;
    if (char !== "\\") {
      result += char;
      continue;
    }
    if (index >= source.length) return null;
    const escaped = source[index++];
    const simple: Record<string, string> = {
      "\\": "\\", "'": "'", '"': '"', n: "\n", r: "\r", t: "\t", b: "\b", f: "\f",
    };
    if (escaped in simple) {
      result += simple[escaped];
    } else if (escaped === "x" || escaped === "u") {
      const size = escaped === "x" ? 2 : 4;
      const hex = source.slice(index, index + size);
      if (!new RegExp(`^[0-9a-fA-F]{${size}}$`).test(hex)) return null;
      result += String.fromCharCode(parseInt(hex, 16));
      index += size;
    } else if (escaped === "\n") {
      // JavaScript line continuation.
    } else {
      result += escaped;
    }
  }
  return null;
}

function decodeHtmlText(value: string) {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x([\da-f]{1,6});/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d{1,7});/g, (_, code: string) => String.fromCodePoint(parseInt(code, 10)))
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function parseHadithlibWidget(source: string): DailyHadith | null {
  const html = documentWriteHtml(source);
  if (!html) return null;
  const spans = [...html.matchAll(/<span\b[^>]*>([\s\S]*?)<\/span\s*>/gi)];
  if (spans.length !== 2) return null;
  const imam = normalizePersianOrthography(decodeHtmlText(spans[0][1]).replace(/[:：]\s*$/, ""));
  const text = normalizePersianOrthography(decodeHtmlText(spans[1][1]));
  if (!imam || !text || imam.length > 240 || text.length > 4000) return null;
  return { text, imam };
}

async function fetchHadithlibProxy(day: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !anonKey) return null;
  try {
    const url = new URL("/functions/v1/hadithlib-daily", base);
    url.searchParams.set("day", day);
    const response = await fetch(url, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: "text/plain, */*;q=0.8",
      },
      cache: "force-cache",
      next: { revalidate: 31_536_000, tags: [`hadithlib-proxy:${day}`] },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return null;
    const script = await response.text();
    if (script.length > 20_000) return null;
    return parseHadithlibWidget(script);
  } catch {
    return null;
  }
}

async function fetchRandomHadith(day: string) {
  try {
    const url = new URL(widgetUrl());
    // Date in the cache key gives every Tehran day one stable random response across serverless instances.
    url.searchParams.set("fadak_day", day);
    const response = await fetch(url, {
      headers: {
        Accept: "text/javascript, application/javascript, */*;q=0.8",
        Referer: "https://www.hadithlib.com/hadithlibjs/add",
      },
      cache: "force-cache",
      next: { revalidate: 31_536_000, tags: [`hadithlib:${day}`] },
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) {
      const script = await response.text();
      if (script.length <= 20_000) {
        const parsed = parseHadithlibWidget(script);
        if (parsed) return parsed;
      }
    }
  } catch {
    // Vercel or another edge host may not be able to reach Hadithlib directly; use the Supabase Edge proxy below.
  }
  return fetchHadithlibProxy(day);
}

async function readDay(db: NonNullable<ReturnType<typeof getAdminSupabase>>, day: string) {
  const { data, error } = await db.from("hadith_cache").select(COLUMNS).eq("day", day).maybeSingle();
  if (error) return { row: null, error: true };
  return { row: data as CacheRow | null, error: false };
}

async function persistDay(
  db: NonNullable<ReturnType<typeof getAdminSupabase>>,
  day: string,
  hadith: DailyHadith,
  previous: CacheRow | null,
) {
  const normalizedText = normalizePersianOrthography(hadith.text);
  const normalizedImam = normalizePersianOrthography(hadith.imam);
  const row = {
    day,
    text: normalizedText,
    translation: normalizedText,
    source: `${CACHE_PREFIX}${normalizedImam}`,
  };

  if (!previous) {
    const inserted = await db.from("hadith_cache").insert(row).select(COLUMNS).maybeSingle();
    if (!inserted.error && inserted.data) return inserted.data as CacheRow;
  } else {
    let update = db.from("hadith_cache").update(row).eq("day", day);
    update = previous.text === null ? update.is("text", null) : update.eq("text", previous.text);
    update = previous.source === null ? update.is("source", null) : update.eq("source", previous.source);
    const changed = await update.select(COLUMNS).maybeSingle();
    if (!changed.error && changed.data) return changed.data as CacheRow;
  }

  // A concurrent request may have won the insert/update. Always return its canonical row.
  const canonical = await readDay(db, day);
  return canonical.row;
}

export async function GET() {
  const day = tehranDate();
  const adminDb = getAdminSupabase();
  // hadith_cache has a public read policy, so daily content remains readable even when a
  // service-role key is not configured. Writes still require the server-only admin client.
  const db = adminDb || publicSupabase;
  if (!db) {
    const random = await fetchRandomHadith(day);
    if (!random) return NextResponse.json({ ok: false }, { status: 502, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json(random, { headers: { "Cache-Control": "no-store" } });
  }

  const existing = await readDay(db, day);
  if (existing.error) {
    const random = await fetchRandomHadith(day);
    if (random) return NextResponse.json(random, { headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const cached = cachedHadith(existing.row);
  if (cached) return NextResponse.json(cached, { headers: { "Cache-Control": "no-store" } });

  const random = await fetchRandomHadith(day);
  if (!random) return NextResponse.json({ ok: false }, { status: 502, headers: { "Cache-Control": "no-store" } });
  if (!adminDb) {
    // Without a service-role key, Next's shared data cache preserves this date-keyed result.
    return NextResponse.json(random, { headers: { "Cache-Control": "no-store" } });
  }

  const saved = await persistDay(adminDb, day, random, existing.row);
  const canonical = cachedHadith(saved);
  if (canonical) return NextResponse.json(canonical, { headers: { "Cache-Control": "no-store" } });
  // A database write failure must not blank the public homepage. The date-keyed cache still
  // provides the same single daily item to readers; admin edits remain dependent on Supabase.
  return NextResponse.json(random, { headers: { "Cache-Control": "no-store" } });
}
