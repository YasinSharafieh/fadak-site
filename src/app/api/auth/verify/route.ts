import { NextResponse } from "next/server";
import { openEmailSignup } from "@/lib/account-store";
import { isSameOriginRequest, markNoStore, readJsonObject } from "@/lib/account-request";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return markNoStore(NextResponse.json({ ok: false }, { status: 403 }));
  const parsed = await readJsonObject(req, 2_048);
  if (!parsed.ok) return markNoStore(NextResponse.json({ ok: false }, { status: parsed.status }));
  const result = await openEmailSignup(
    typeof parsed.value.email === "string" ? parsed.value.email : "",
    typeof parsed.value.code === "string" ? parsed.value.code : "",
  );
  return markNoStore(NextResponse.json(result, { status: result.ok ? 200 : 400 }));
}
