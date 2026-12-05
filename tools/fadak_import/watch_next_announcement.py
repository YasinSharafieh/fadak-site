"""روزانه دو کانال رسمی را برای تازه‌ترین پست «مراسم بعدی» بررسی می‌کند.

اجرا:
  python -m tools.fadak_import.watch_next_announcement
  python -m tools.fadak_import.watch_next_announcement --once

از همان نشست Telethon و کلید Supabase محلی استفاده می‌کند؛ هیچ credential در کد نیست.
پست نامعتبر/بی‌تاریخ یا مراسمی که گذشته باشد روی سایت نوشته نمی‌شود.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import time
import urllib.parse
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from telethon import TelegramClient
from telethon.sessions import StringSession

from .store import Store, _request

ROOT = Path(__file__).resolve().parents[2]
IMPORT_ROOT = Path(__file__).resolve().parent
ENV_PATH = IMPORT_ROOT / ".env"
SESSION_PATH = IMPORT_ROOT / "session.string"
CHANNELS = ("fadakinfo_channel", "hoseintaheri_telegram")
MAX_MESSAGES = 600
POLL_SECONDS = 24 * 60 * 60
RETRY_SECONDS = 5 * 60
TEHRAN = ZoneInfo("Asia/Tehran")
MONTHS = (
    "فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند"
)
MONTH_INDEX = {name: index for index, name in enumerate(MONTHS.split("|"), start=1)}
DATE_RE = re.compile(rf"(?P<day>\d{{1,2}})\s+(?P<month>{MONTHS})(?:\s+ماه)?(?:\s+(?:سال\s*)?(?P<year>1[34]\d{{2}}))?")
YEAR_RE = re.compile(r"1[34]\d{2}")
FA_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")


def load_env() -> None:
    if not ENV_PATH.exists():
        raise RuntimeError("فایل تنظیمات محلی پیدا نشد")
    for raw in ENV_PATH.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"'))


def clean_display(text: str) -> str:
    text = (text or "").replace("\u200b", "").replace("\u200c", " ").replace("\u200d", "")
    text = text.replace("ي", "ی").replace("ك", "ک")
    text = re.sub(r"\s+", " ", text)
    return text.strip(" |#\t")


def normalize_digits(text: str) -> str:
    return (text or "").translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))


def gregorian_to_jalali(gy: int, gm: int, gd: int) -> tuple[int, int, int]:
    g_days = (0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334)
    jy = 979
    gy -= 1600
    gy2 = gy + 1 if gm > 2 else gy
    days = (
        365 * gy
        + (gy2 + 3) // 4
        - (gy2 + 99) // 100
        + (gy2 + 399) // 400
        - 80
        + gd
        + g_days[gm - 1]
    )
    jy += 33 * (days // 12053)
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    jm = 1 + days // 31 if days < 186 else 7 + (days - 186) // 30
    jd = 1 + days % 31 if days < 186 else 1 + (days - 186) % 30
    return jy, jm, jd


def jalali_to_gregorian(jy: int, jm: int, jd: int) -> date:
    jy += 1595
    days = -355668 + 365 * jy + (jy // 33) * 8 + ((jy % 33 + 3) // 4) + jd
    days += (jm - 1) * 31 if jm < 7 else (jm - 7) * 30 + 186

    gy = 400 * (days // 146097)
    days %= 146097
    if days > 36524:
        days -= 1
        gy += 100 * (days // 36524)
        days %= 36524
        if days >= 365:
            days += 1
    gy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        gy += (days - 1) // 365
        days = (days - 1) % 365
    gd = days + 1
    leap = gy % 4 == 0 and (gy % 100 != 0 or gy % 400 == 0)
    month_days = (0, 31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)
    gm = 1
    while gm <= 12 and gd > month_days[gm]:
        gd -= month_days[gm]
        gm += 1
    if gm > 12:
        raise ValueError("تبدیل تاریخ شمسی نامعتبر بود")
    return date(gy, gm, gd)


def date_from_text(text: str, now: datetime | None = None) -> dict | None:
    now = now or datetime.now(TEHRAN)
    lines = (text or "").splitlines()
    matches: list[tuple[str, re.Match[str]]] = []
    for line in lines:
        normalized = normalize_digits(line)
        match = DATE_RE.search(normalized)
        if match:
            matches.append((line, match))
    if not matches:
        return None

    raw_line, match = matches[0]
    day = int(match.group("day"))
    month = MONTH_INDEX[match.group("month")]
    year_text = match.group("year")
    if not year_text:
        year_match = YEAR_RE.search(normalize_digits(text))
        year_text = year_match.group(0) if year_match else None
    current_jy, _, _ = gregorian_to_jalali(now.year, now.month, now.day)
    year = int(year_text) if year_text else current_jy
    if not (1 <= day <= (31 if month <= 6 else 30)):
        return None

    try:
        event_day = jalali_to_gregorian(year, month, day)
    except ValueError:
        return None
    if not year_text and event_day < now.date():
        year += 1
        try:
            event_day = jalali_to_gregorian(year, month, day)
        except ValueError:
            return None

    label = clean_display(re.sub(r"[📅📆🗓]", "", raw_line).replace("|", " "))
    if not YEAR_RE.search(normalize_digits(label)):
        label = f"{label} {str(year).translate(FA_DIGITS)}".strip()
    return {
        "day": day,
        "month": month,
        "year": year,
        "gregorian": event_day,
        "date_fa": label,
        "date_key": f"{day} {match.group('month')}",
    }


def is_next_announcement(text: str) -> bool:
    compact = re.sub(r"[\W_]+", "", normalize_digits(text or ""))
    return "مراسمبعدی" in compact or "مجلسبعدی" in compact or "مراسماتبعدی" in compact


def parse_title(text: str) -> str | None:
    for line in (text or "").splitlines():
        if "📌" not in line:
            continue
        title = clean_display(line.split("📌", 1)[1].replace("|", " "))
        if not title or "مراسم بعدی" in title or "مراسم_بعدی" in title:
            continue
        if DATE_RE.search(normalize_digits(title)):
            continue
        return title[:180]
    return None


def parse_speaker(text: str) -> str | None:
    lines = (text or "").splitlines()
    for index, line in enumerate(lines):
        if "سخنران" not in line:
            continue
        after = re.split(r"سخنران\s*[:：|]?", line, maxsplit=1)[-1]
        name = clean_display(after)
        if not name and index + 1 < len(lines):
            name = clean_display(lines[index + 1])
        return name or None
    return None


def parse_maddah(text: str) -> str | None:
    lines = (text or "").splitlines()
    names: list[str] = []
    in_maddah = False
    for line in lines:
        if "مداح" in line:
            in_maddah = True
            tail = re.split(r"مداحان?\s*[:：|]?", line, maxsplit=1)[-1]
            tail = clean_display(tail)
            if tail and tail not in {"مداحان", "مداح"}:
                names.append(tail)
            continue
        if in_maddah:
            if any(mark in line for mark in ("📅", "📆", "🗓", "📍", "🔹", "#")) or DATE_RE.search(normalize_digits(line)):
                in_maddah = False
                continue
            value = clean_display(line)
            if value:
                names.append(value)
    if not names:
        tags = re.findall(r"#(?:کربلایی|حاج)_[^\s#]+", text or "")
        names = [clean_display(tag.replace("#", "").replace("_", " ")) for tag in tags]
    unique = list(dict.fromkeys(name for name in names if name))
    return "، ".join(unique) if unique else None


def parse_location(text: str) -> str | None:
    lines = (text or "").splitlines()
    result: list[str] = []
    active = False
    for line in lines:
        if not active and ("📍" in line or "مکان:" in line or "محل برگزاری" in line or "آدرس:" in line):
            active = True
            value = line.split("📍", 1)[-1] if "📍" in line else re.split(r"مکان:|محل برگزاری|آدرس:", line, maxsplit=1)[-1]
            value = clean_display(value)
            if value:
                result.append(value)
            continue
        if not active:
            continue
        if not line.strip():
            if result:
                break
            continue
        if any(mark in line for mark in ("📅", "📆", "🗓", "🔹", "🔻", "⬇", "www.", "http", "#", "سخنران", "مداح")):
            break
        if DATE_RE.search(normalize_digits(line)):
            break
        value = clean_display(line)
        if value:
            result.append(value)
        if len(result) >= 4:
            break
    location = clean_display("، ".join(result))
    location = re.sub(r"[,،]\s*", "، ", location)
    location = re.sub(r"(?:،\s*){2,}", "، ", location).strip(" ،")
    return clean_display(location) or None


def map_url_from_message(msg, location: str | None) -> str | None:
    for entity in (getattr(msg, "entities", None) or []):
        url = getattr(entity, "url", None)
        if url and any(host in url for host in ("maps.google.", "maps.app.goo.gl", "goo.gl/maps")):
            return url
    if location:
        query = urllib.parse.quote(f"{location}, تهران")
        return f"https://www.google.com/maps/search/?api=1&query={query}"
    return None


def get_rows(store: Store, table: str, params: dict) -> list[dict]:
    query = urllib.parse.urlencode(params, quote_via=urllib.parse.quote)
    status, raw = _request("GET", f"{store.base}/rest/v1/{table}?{query}", headers=store._headers())
    if status != 200:
        raise RuntimeError(f"خواندن جدول {table} ناموفق بود: {status}")
    return json.loads(raw.decode() or "[]")


def patch_event(store: Store, event_id: str, payload: dict) -> dict:
    query = urllib.parse.urlencode({"id": f"eq.{event_id}"}, quote_via=urllib.parse.quote)
    body = json.dumps(payload, ensure_ascii=False).encode()
    status, raw = _request(
        "PATCH",
        f"{store.base}/rest/v1/events?{query}",
        body,
        store._headers({"Content-Type": "application/json", "Prefer": "return=representation"}),
    )
    if status not in (200, 204):
        raise RuntimeError(f"به‌روزرسانی مراسم ناموفق بود: {status}")
    rows = json.loads(raw.decode() or "[]") if raw else []
    return rows[0] if rows else {"id": event_id, **payload}


def expire_past_managed_events(store: Store, today: date, keep_id: str | None = None) -> None:
    rows = get_rows(
        store,
        "events",
        {"select": "id,slug,status,date_fa", "slug": "like.majles-next-telegram-*", "status": "eq.upcoming", "limit": "100"},
    )
    for row in rows:
        if row.get("id") == keep_id:
            continue
        details = date_from_text(row.get("date_fa") or "", datetime.combine(today, datetime.min.time(), tzinfo=TEHRAN))
        if details and details["gregorian"] < today:
            patch_event(store, row["id"], {"status": "past"})
            print(f"EXPIRED {row.get('slug')}", flush=True)


async def latest_next_message(client: TelegramClient):
    found = []
    for channel in CHANNELS:
        entity = await client.get_entity(channel)
        async for msg in client.iter_messages(entity, limit=MAX_MESSAGES):
            text = msg.message or ""
            if not is_next_announcement(text):
                continue
            details = date_from_text(text)
            title = parse_title(text)
            if not details or not title or details["gregorian"] < datetime.now(TEHRAN).date():
                continue
            found.append((msg.date or datetime.min.replace(tzinfo=timezone.utc), channel, msg, details, title, text))
    if not found:
        return None
    found.sort(key=lambda item: item[0], reverse=True)
    return found[0]


async def sync_once(client: TelegramClient, store: Store) -> None:
    now = datetime.now(TEHRAN)
    current = await latest_next_message(client)
    if not current:
        expire_past_managed_events(store, now.date())
        print(f"CHECK {now.isoformat()} no valid future #مراسم_بعدی announcement found", flush=True)
        return

    _, channel, msg, details, title, text = current
    year, month, day = details["year"], details["month"], details["day"]
    slug = f"majles-next-telegram-{year}-{month:02d}-{day:02d}"
    by_slug = get_rows(store, "events", {"select": "*", "slug": f"eq.{slug}", "limit": "1"})
    existing = by_slug[0] if by_slug else None

    if not existing:
        same_day = store.find_event(details["date_key"], year)
        if same_day and clean_display(same_day.get("title") or "").replace(" ", "") == title.replace(" ", ""):
            existing = same_day

    location = parse_location(text)
    speaker = parse_speaker(text)
    maddah = parse_maddah(text)
    map_url = map_url_from_message(msg, location)
    poster_url = (existing or {}).get("poster_url")
    poster_ext = "jpg"
    channel_label = "hoseintaheri" if channel == "hoseintaheri_telegram" else "fadakinfo"
    poster_path = f"next-ceremony/{year}-{month:02d}-{day:02d}/{channel_label}-{msg.id}.{poster_ext}"
    if getattr(msg, "photo", None):
        if not poster_url or poster_path not in poster_url:
            data = await client.download_media(msg, bytes)
            if data:
                poster_url = store.upload("photos", poster_path, data, "image/jpeg")
    elif getattr(msg, "document", None) and (getattr(msg.file, "mime_type", "") or "").startswith("image/"):
        ext = (getattr(msg.file, "ext", None) or ".jpg").lstrip(".") or "jpg"
        poster_path = f"next-ceremony/{year}-{month:02d}-{day:02d}/{channel}-{msg.id}.{ext}"
        data = await client.download_media(msg, bytes)
        if data:
            poster_url = store.upload("photos", poster_path, data, getattr(msg.file, "mime_type", "image/jpeg"))

    payload = {
        "title": title,
        "slug": existing.get("slug") if existing else slug,
        "date_fa": details["date_fa"],
        "status": "upcoming",
        "description": "\n".join(part for part in (title, details["date_fa"], f"سخنران: {speaker}" if speaker else "", f"مداحان: {maddah}" if maddah else "", f"مکان: {location}" if location else "") if part),
    }
    for key, value in (("speaker", speaker), ("maddah", maddah), ("location", location), ("map_url", map_url), ("poster_url", poster_url)):
        if value:
            payload[key] = value
    if existing:
        event = patch_event(store, existing["id"], payload)
        print(f"REFRESHED {event.get('slug')} from @{channel}/{msg.id}", flush=True)
    else:
        event = store.insert("events", payload)
        print(f"INSERTED {event.get('slug')} from @{channel}/{msg.id}", flush=True)

    expire_past_managed_events(store, now.date(), keep_id=event.get("id"))
    print(
        f"CHECK {now.isoformat()} next={title} date={details['date_fa']} poster={'yes' if poster_url else 'no'}",
        flush=True,
    )


async def main() -> None:
    load_env()
    session = SESSION_PATH.read_text(encoding="utf-8").strip()
    client = TelegramClient(StringSession(session), int(os.environ["TG_API_ID"]), os.environ["TG_API_HASH"])
    await client.connect()
    try:
        if not await client.is_user_authorized():
            raise RuntimeError("نشست تلگرام مجاز نیست")
        store = Store()
        if "--once" in sys.argv:
            await sync_once(client, store)
            return
        print(f"DAILY_WATCHER_STARTED interval_hours=24 channels={len(CHANNELS)}", flush=True)
        while True:
            start = time.monotonic()
            try:
                await sync_once(client, store)
                delay = max(0.0, POLL_SECONDS - (time.monotonic() - start))
            except Exception as exc:  # لاگ نوع خطا؛ هرگز نشست/مقادیر credential چاپ نشوند
                print(f"WATCH_ERROR {type(exc).__name__}; retry_in_seconds={RETRY_SECONDS}", flush=True)
                delay = float(RETRY_SECONDS)
            await asyncio.sleep(delay)
    finally:
        await client.disconnect()


if __name__ == "__main__":
    asyncio.run(main())
