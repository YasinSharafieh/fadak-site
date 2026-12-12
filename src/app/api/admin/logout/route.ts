import { NextResponse } from "next/server";
import { isSameOriginAdminRequest } from "@/lib/admin-session";
import { ADMIN_COOKIE, IDENTITY_COOKIE } from "@/lib/session";

export async function POST(req: Request) {
  if (!isSameOriginAdminRequest(req)) return NextResponse.json({ ok: false }, { status: 403 });
  const res = NextResponse.redirect(new URL("/admin/login", req.url), 303);
  const dead = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 };
  res.cookies.set(ADMIN_COOKIE, "", dead);
  res.cookies.set(IDENTITY_COOKIE, "", dead);
  return res;
}
