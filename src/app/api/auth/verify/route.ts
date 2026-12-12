import { NextResponse } from "next/server";
import { openEmailSignup } from "@/lib/account-store";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const result = await openEmailSignup(String(body.email || ""), String(body.code || ""));
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
