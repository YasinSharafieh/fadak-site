import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSupabase } from "@/lib/admin-supabase";
import { isAdminAuthenticated } from "@/lib/admin-session";
import { ADMIN_CONTENT, type AdminContentField, type AdminContentKind, isAdminContentKind } from "@/lib/admin-content";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";

export const instant = false;

const PAGE_SIZE = 25;

type SearchParams = Promise<{ kind?: string; page?: string; day?: string; ok?: string; error?: string }>;
type Props = { searchParams: SearchParams };
type Row = Record<string, unknown>;

function tehranToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function text(value: unknown) {
  return value === null || value === undefined ? "" : String(value);
}

function Field({ field, value, prefix }: { field: AdminContentField; value?: unknown; prefix: string }) {
  const id = `${prefix}-${field.name}`;
  const defaultValue = value !== undefined ? text(value) : field.defaultValue || "";
  const wide = field.kind === "textarea";
  return (
    <div className={wide ? "md:col-span-2" : ""}>
      <label htmlFor={id} className="mb-1 block text-sm font-bold text-white/90">{field.label}{field.required ? " *" : ""}</label>
      {field.kind === "textarea" ? (
        <textarea
          id={id}
          name={field.name}
          defaultValue={defaultValue}
          maxLength={field.maxLength}
          required={field.required}
          rows={field.name === "body" || field.name === "description" ? 7 : 3}
          className="w-full rounded-xl border border-[#0e7c7b]/40 bg-black/30 px-4 py-3 text-white"
        />
      ) : field.kind === "select" ? (
        <select
          id={id}
          name={field.name}
          defaultValue={defaultValue}
          required={field.required}
          className="w-full rounded-xl border border-[#0e7c7b]/40 bg-[#111] px-4 py-3 text-white"
        >
          {(field.options || []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      ) : (
        <input
          id={id}
          name={field.name}
          type="text"
          inputMode={field.kind === "url" ? "url" : undefined}
          dir={field.kind === "url" || field.name === "slug" || field.name === "event_id" || field.name === "aparat_id" ? "ltr" : "auto"}
          defaultValue={defaultValue}
          maxLength={field.maxLength}
          required={field.required}
          className="w-full rounded-xl border border-[#0e7c7b]/40 bg-black/30 px-4 py-3 text-white"
        />
      )}
      {field.hint && <p className="mt-1 text-xs leading-6 text-white/50">{field.hint}</p>}
    </div>
  );
}

function ContentForm({ kind, row, prefix, page = 0, enabled = true }: { kind: AdminContentKind; row?: Row; prefix: string; page?: number; enabled?: boolean }) {
  const definition = ADMIN_CONTENT.find((item) => item.kind === kind)!;
  const id = row?.id;
  return (
    <form action="/api/admin/content" method="post" className="space-y-4">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="page" value={page} />
      {typeof id === "string" && <input type="hidden" name="id" value={id} />}
      <div className="grid gap-4 md:grid-cols-2">
        {definition.fields.map((field) => <Field key={field.name} field={field} value={row?.[field.name]} prefix={prefix} />)}
      </div>
      <button disabled={!enabled} className="btn-green min-h-11 rounded-xl px-6 py-2 font-bold disabled:opacity-50">{row ? "ذخیرهٔ تغییرها" : `افزودن ${definition.label}`}</button>
    </form>
  );
}

function notice(error: string | undefined) {
  if (!error) return "";
  if (error === "invalid") return "یکی از فیلدها معتبر نیست یا کامل نشده است.";
  if (error === "save") return "ذخیره انجام نشد؛ ساختار جدول و شناسه‌ها را بررسی کنید.";
  return "درخواست انجام نشد.";
}

export default async function AdminContentPage({ searchParams }: Props) {
  if (!(await isAdminAuthenticated())) redirect("/admin/login");
  const params = await searchParams;
  const selected: AdminContentKind | "hadith" = params.kind === "hadith"
    ? "hadith"
    : isAdminContentKind(params.kind || "") ? params.kind as AdminContentKind : "events";
  const pageNum = Math.min(9999, Math.max(0, Number.parseInt(params.page || "0", 10) || 0));
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.day || "") ? params.day! : tehranToday();
  const db = getAdminSupabase();

  let rows: Row[] = [];
  let count = 0;
  let dbError = "";
  let hadith: Row | null = null;
  if (db && selected === "hadith") {
    const { data, error } = await db.from("hadith_cache").select("day,text,translation,source").eq("day", day).maybeSingle();
    if (error) dbError = "خواندن جدول حدیث انجام نشد.";
    else hadith = data as Row | null;
  } else if (db && selected !== "hadith") {
    const definition = ADMIN_CONTENT.find((item) => item.kind === selected)!;
    const from = pageNum * PAGE_SIZE;
    const { data, error, count: total } = await db
      .from(definition.table)
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) dbError = "خواندن این جدول انجام نشد؛ نام جدول یا دسترسی Supabase را بررسی کنید.";
    else {
      rows = (data || []) as Row[];
      count = total || 0;
    }
  }

  const definition = selected === "hadith" ? null : ADMIN_CONTENT.find((item) => item.kind === selected)!;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 text-white sm:py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin" className="text-sm text-[#14a3a2] hover:underline">← بازگشت به داشبورد</Link>
          <h1 className="mt-3 text-3xl font-extrabold">مدیریت محتوا و رسانه</h1>
          <p className="mt-2 max-w-3xl text-sm leading-7 text-white/60">رکوردهای محتوایی را ویرایش یا اضافه کنید. این پنل فایل فیزیکی را حذف یا جابه‌جا نمی‌کند؛ حذف فایل نیازمند تأیید جداگانه است.</p>
        </div>
        <form action="/api/admin/logout" method="post"><button className="rounded-full border border-white/20 px-4 py-2.5 text-sm">خروج</button></form>
      </div>

      <nav className="mt-7 flex flex-wrap gap-2" aria-label="دسته‌بندی محتوا">
        {ADMIN_CONTENT.map((item) => (
          <Link key={item.kind} href={`/admin/content?kind=${item.kind}`} className={`min-h-10 rounded-full border px-4 py-2 text-sm font-bold ${selected === item.kind ? "border-[#c9a227] bg-[#c9a227]/15 text-[#f0d580]" : "border-white/15 text-white/70 hover:border-white/30"}`}>
            {item.label}
          </Link>
        ))}
        <Link href="/admin/content?kind=hadith" className={`min-h-10 rounded-full border px-4 py-2 text-sm font-bold ${selected === "hadith" ? "border-[#c9a227] bg-[#c9a227]/15 text-[#f0d580]" : "border-white/15 text-white/70 hover:border-white/30"}`}>
          حدیث روز
        </Link>
      </nav>

      {params.ok === "1" && <p role="status" className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">ذخیره شد.</p>}
      {params.error && <p role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">{notice(params.error)}</p>}
      {!db && <p role="alert" className="mt-5 rounded-xl border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-sm leading-7 text-amber-100">کلید امن سمت سرور Supabase تنظیم نشده است؛ فهرست و ویرایش محتوا در دسترس نیست. کلید محرمانه را فقط در متغیرهای محیطی سرور قرار دهید، نه در کد یا متغیرهای عمومی.</p>}
      {dbError && <p role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm leading-7 text-red-200">{dbError}</p>}

      {selected === "hadith" ? (
        <section className="mt-7 rounded-3xl border border-white/10 bg-[#141414] p-5 sm:p-7">
          <h2 className="text-xl font-extrabold">حدیث روز — {day}</h2>
          <p className="mt-2 text-sm leading-7 text-white/60">ثبت دستی، حدیث ذخیره‌شده برای همان تاریخ ایران را جایگزین می‌کند. در صفحهٔ اصلی فقط متن و نام امام راوی نمایش داده می‌شود.</p>
          {hadith && <p className="mt-3 text-xs text-white/45">وضع فعلی: {String(hadith.source || "بدون منبع ثبت‌شده")}</p>}
          <form action="/api/admin/content" method="post" className="mt-6 space-y-4">
            <input type="hidden" name="kind" value="hadith" />
            <div className="max-w-xs">
              <label htmlFor="hadith-day" className="mb-1 block text-sm font-bold">تاریخ</label>
              <input id="hadith-day" type="date" name="day" defaultValue={day} required dir="ltr" className="w-full rounded-xl border border-[#0e7c7b]/40 bg-black/30 px-4 py-3 text-white" />
            </div>
            <div className="max-w-3xl">
              <label htmlFor="hadith-imam" className="mb-1 block text-sm font-bold">امام راوی</label>
              <input id="hadith-imam" name="imam" defaultValue={String(hadith?.source || "").replace(/^(admin-v1:|hadithlib-v1:)/, "")} maxLength={240} required className="w-full rounded-xl border border-[#0e7c7b]/40 bg-black/30 px-4 py-3 text-white" />
            </div>
            <div>
              <label htmlFor="hadith-text" className="mb-1 block text-sm font-bold">متن حدیث</label>
              <textarea id="hadith-text" name="text" defaultValue={String(hadith?.translation || "")} maxLength={4000} rows={6} required className="w-full rounded-xl border border-[#0e7c7b]/40 bg-black/30 px-4 py-3 text-white" />
            </div>
            <div className="flex flex-wrap gap-3">
              <button disabled={!db} className="btn-green min-h-11 rounded-xl px-6 py-2 font-bold disabled:opacity-50">ذخیرهٔ حدیث این روز</button>
            </div>
          </form>
          {hadith && (
            <form action="/api/admin/content" method="post" className="mt-3 border-t border-white/10 pt-4">
              <input type="hidden" name="kind" value="hadith" />
              <input type="hidden" name="intent" value="delete" />
              <input type="hidden" name="day" value={day} />
              <ConfirmSubmitButton disabled={!db} message="رکورد حدیث این روز از پایگاه داده حذف شود؟" className="min-h-11 rounded-xl border border-red-400/35 px-5 py-2 text-sm font-bold text-red-200 disabled:opacity-50">حذف رکورد این روز</ConfirmSubmitButton>
            </form>
          )}
        </section>
      ) : definition ? (
        <>
          <section className="mt-7 rounded-3xl border border-white/10 bg-[#141414] p-5 sm:p-7">
            <h2 className="text-xl font-extrabold">افزودن {definition.label}</h2>
            <p className="mt-2 text-sm leading-7 text-white/60">{definition.description}</p>
            <div className="mt-6"><ContentForm kind={definition.kind} prefix={`new-${definition.kind}`} page={pageNum} enabled={Boolean(db)} /></div>
          </section>

          <section id="records" className="mt-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold">{definition.label} ({count})</h2>
                <p className="mt-1 text-xs text-white/50">ویرایش صفحهٔ {pageNum + 1} از {totalPages} — فایل‌های فیزیکی با این عملیات تغییر نمی‌کنند.</p>
              </div>
              <div className="flex gap-2">
                {pageNum > 0 && <Link href={`/admin/content?kind=${selected}&page=${pageNum - 1}#records`} className="rounded-full border border-white/15 px-4 py-2 text-sm">قبلی</Link>}
                {pageNum + 1 < totalPages && <Link href={`/admin/content?kind=${selected}&page=${pageNum + 1}#records`} className="rounded-full border border-white/15 px-4 py-2 text-sm">بعدی</Link>}
              </div>
            </div>
            <div className="mt-4 space-y-3">
              {rows.length === 0 ? (
                <p className="rounded-2xl border border-white/10 bg-[#141414] p-6 text-sm text-white/55">موردی در این صفحه نیست.</p>
              ) : rows.map((row, index) => {
                const recordId = text(row.id);
                const title = text(row.title || row.caption || row.id) || "رکورد بدون عنوان";
                const subtitle = text(row.date_fa || row.duration || row.slug || row.file_url || row.video_url || row.aparat_id || "");
                return (
                  <details key={recordId || index} className="rounded-2xl border border-white/10 bg-[#141414] p-4">
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-bold">
                      <span>{title}</span>
                      <span className="text-xs font-normal text-white/50">{subtitle}{recordId ? ` · ${recordId}` : ""}</span>
                    </summary>
                    <div className="mt-5 border-t border-white/10 pt-5">
                      <ContentForm kind={definition.kind} row={row} prefix={`edit-${definition.kind}-${recordId || index}`} page={pageNum} enabled={Boolean(db)} />
                      {recordId && (
                        <form action="/api/admin/content" method="post" className="mt-4 border-t border-white/10 pt-4">
                          <input type="hidden" name="kind" value={definition.kind} />
                          <input type="hidden" name="intent" value="delete" />
                          <input type="hidden" name="id" value={recordId} />
                          <input type="hidden" name="page" value={pageNum} />
                          <ConfirmSubmitButton
                            disabled={!db}
                            message={definition.kind === "events"
                              ? "این مراسم حذف شود؟ رکوردهای صوت/عکس/ویدیوی وابسته ممکن است با cascade از پایگاه داده حذف شوند؛ فایل‌های Storage جداگانه باقی می‌مانند."
                              : "این رکورد از سایت و پایگاه داده حذف شود؟ فایل فیزیکی Storage خودکار پاک نمی‌شود."}
                            className="min-h-11 rounded-xl border border-red-400/35 px-5 py-2 text-sm font-bold text-red-200 disabled:opacity-50"
                          >حذف رکورد</ConfirmSubmitButton>
                        </form>
                      )}
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
