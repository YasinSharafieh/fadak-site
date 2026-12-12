import { NextResponse } from "next/server";
import { createManualAccount } from "@/lib/account-store";
import { isAdminAuthenticated, isSameOriginAdminRequest } from "@/lib/admin-session";

function redirectTo(req: Request, status: string) {
  const url = new URL("/admin/users", req.url);
  url.searchParams.set(status === "ok" ? "ok" : "error", status === "ok" ? "1" : status);
  return NextResponse.redirect(url, 303);
}

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false }, { status: 401 });
  if (!isSameOriginAdminRequest(req)) return NextResponse.json({ ok: false }, { status: 403 });
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (declaredLength > 8_192) return NextResponse.json({ ok: false }, { status: 413 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ ok: false }, { status: 400 });
  const result = await createManualAccount(
    String(form.get("username") || "").slice(0, 32),
    String(form.get("password") || "").slice(0, 72),
    String(form.get("name") || "").slice(0, 80),
    String(form.get("family") || "").slice(0, 80),
  );
  if (result.ok) return redirectTo(req, "ok");
  if (result.error.includes("قبلاً")) return redirectTo(req, "taken");
  if (result.error.includes("کلید امن")) return redirectTo(req, "config");
  return redirectTo(req, "invalid");
}
