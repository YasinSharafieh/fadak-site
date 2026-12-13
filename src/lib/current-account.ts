import { cookies } from "next/headers";
import { userFromToken } from "@/lib/account-store";
import { SESSION_COOKIE } from "@/lib/session";

function readCookie(header: string | null | undefined, name: string) {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const item = part.trim();
    if (!item.startsWith(`${name}=`)) continue;
    try {
      return decodeURIComponent(item.slice(name.length + 1));
    } catch {
      return item.slice(name.length + 1);
    }
  }
  return undefined;
}

/** Only the opaque server-validated session grants account access; identity is display-only. */
export async function accountFromCookies(session: string | undefined) {
  return userFromToken(session);
}

export async function signedInAccount(cookieHeader?: string | null) {
  const jar = await cookies();
  const session = jar.get(SESSION_COOKIE)?.value || readCookie(cookieHeader, SESSION_COOKIE);
  return accountFromCookies(session);
}
