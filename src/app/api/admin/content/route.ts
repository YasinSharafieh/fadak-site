import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/admin-supabase";
import { isAdminAuthenticated, isSameOriginAdminRequest } from "@/lib/admin-session";
import {
  AdminContentValidationError,
  adminContentDefinition,
  isAdminContentKind,
  parseAdminContentForm,
  parseAdminHadithForm,
} from "@/lib/admin-content";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function redirectTo(req: Request, query: Record<string, string>) {
  const url = new URL("/admin/content", req.url);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  return NextResponse.redirect(url, 303);
}

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false }, { status: 401 });
  if (!isSameOriginAdminRequest(req)) return NextResponse.json({ ok: false }, { status: 403 });
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (declaredLength > 100_000) return NextResponse.json({ ok: false }, { status: 413 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ ok: false }, { status: 400 });

  const kind = String(form.get("kind") || "");
  const page = String(form.get("page") || "0").replace(/[^0-9]/g, "").slice(0, 6) || "0";
  const intent = String(form.get("intent") || "save");
  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ ok: false, error: "دسترسی امن دیتابیس مدیریت تنظیم نشده است." }, { status: 503 });

  if (intent === "delete" && kind === "hadith") {
    const day = String(form.get("day") || "").trim();
    const parsedDay = new Date(`${day}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(parsedDay.getTime()) || parsedDay.toISOString().slice(0, 10) !== day) {
      return redirectTo(req, { kind, error: "invalid" });
    }
    const { error } = await db.from("hadith_cache").delete().eq("day", day);
    return redirectTo(req, { kind, day, [error ? "error" : "ok"]: error ? "save" : "1" });
  }

  if (intent === "delete") {
    if (!isAdminContentKind(kind)) return NextResponse.json({ ok: false }, { status: 400 });
    const id = String(form.get("id") || "").trim();
    if (!UUID.test(id)) return redirectTo(req, { kind, page, error: "invalid" });
    const definition = adminContentDefinition(kind);
    const { data, error } = await db.from(definition.table).delete().eq("id", id).select("id").maybeSingle();
    if (error || !data) return redirectTo(req, { kind, page, error: "save" });
    return redirectTo(req, { kind, page, ok: "1" });
  }

  if (intent !== "save") return NextResponse.json({ ok: false }, { status: 400 });
  if (kind === "hadith") {
    try {
      const row = parseAdminHadithForm(form);
      const { error } = await db.from("hadith_cache").upsert(row, { onConflict: "day" });
      if (error) return redirectTo(req, { kind, day: row.day, error: "save" });
      return redirectTo(req, { kind, day: row.day, ok: "1" });
    } catch (error) {
      const day = String(form.get("day") || "").slice(0, 10);
      return redirectTo(req, { kind, ...(day ? { day } : {}), error: error instanceof AdminContentValidationError ? "invalid" : "save" });
    }
  }

  if (!isAdminContentKind(kind)) return NextResponse.json({ ok: false }, { status: 400 });
  const id = String(form.get("id") || "").trim();
  if (id && !UUID.test(id)) return redirectTo(req, { kind, page, error: "invalid" });

  try {
    const payload = parseAdminContentForm(kind, form);
    const definition = adminContentDefinition(kind);
    if (id) {
      const { data, error } = await db.from(definition.table).update(payload).eq("id", id).select("id").maybeSingle();
      if (error || !data) return redirectTo(req, { kind, page, error: "save" });
    } else {
      const { error } = await db.from(definition.table).insert(payload);
      if (error) return redirectTo(req, { kind, page, error: "save" });
    }
    return redirectTo(req, { kind, page, ok: "1" });
  } catch (error) {
    return redirectTo(req, { kind, page, error: error instanceof AdminContentValidationError ? "invalid" : "save" });
  }
}
