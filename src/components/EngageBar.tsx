"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import ShareButton from "@/components/ShareButton";
import { toPersianDigits } from "@/lib/jalali";
import { engagementCacheKey, resolveEngagementState, sameEngagementOwner } from "@/lib/engagement-state.mjs";

type Kind = "video" | "audio" | "reel" | "poem";

type Props = {
  type: Kind;
  id: string;
  title: string;
  href: string;
  thumb?: string;
  compact?: boolean;
  share?: boolean;
};

type State = { count: number; liked: boolean; saved: boolean };
type Listener = {
  active: boolean;
  retryCount: number;
  retryTimer: number;
  notify: (state: State, userId: string | null) => void;
};
type EngageResponse = {
  counts?: Record<string, number>;
  countsAvailable?: boolean;
  mine?: Record<string, { liked?: boolean; saved?: boolean }>;
  user?: { id?: unknown } | null;
};

const cache = new Map<string, State>();
const publicCounts = new Map<string, number>();
const waiters = new Map<string, Set<Listener>>();
let timer = 0;

function keyOf(type: string, id: string) {
  return `${type}:${id}`;
}

function userIdOf(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function cacheKey(userId: string | null, key: string) {
  return engagementCacheKey(userId, key);
}

function scheduleFlush() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = 0;
    void flush();
  }, 40);
}

function enqueue(key: string, listener: Listener) {
  if (!listener.active) return;
  const list = waiters.get(key) || new Set<Listener>();
  list.add(listener);
  waiters.set(key, list);
  scheduleFlush();
}

function clearRetry(listener: Listener, resetCount: boolean) {
  if (listener.retryTimer) {
    window.clearTimeout(listener.retryTimer);
    listener.retryTimer = 0;
  }
  if (resetCount) listener.retryCount = 0;
}

function scheduleRetry(key: string, listeners: Listener[]) {
  for (const listener of listeners) {
    if (!listener.active || listener.retryCount >= 1 || listener.retryTimer) continue;
    listener.retryCount += 1;
    listener.retryTimer = window.setTimeout(() => {
      listener.retryTimer = 0;
      if (listener.active) enqueue(key, listener);
    }, 1200);
  }
}

function queue(type: string, id: string, notify: Listener["notify"]) {
  const key = keyOf(type, id);
  const listener: Listener = { active: true, retryCount: 0, retryTimer: 0, notify };
  const list = waiters.get(key) || new Set<Listener>();
  list.add(listener);
  waiters.set(key, list);

  // Only the public count may be reused before the current account is revalidated.
  notify({ count: publicCounts.get(key) || 0, liked: false, saved: false }, null);
  scheduleFlush();

  return () => {
    listener.active = false;
    clearRetry(listener, false);
    const queued = waiters.get(key);
    queued?.delete(listener);
    if (queued?.size === 0) waiters.delete(key);
  };
}

export function rememberEngage(type: string, id: string, patch: Partial<State>, userId: string | null = null) {
  const key = keyOf(type, id);
  const ownerId = userIdOf(userId);
  const scopedKey = cacheKey(ownerId, key);
  const previous = cache.get(scopedKey) || { count: publicCounts.get(key) || 0, liked: false, saved: false };
  const next = { ...previous, ...patch };
  cache.set(scopedKey, next);
  if (Object.hasOwn(patch, "count") && Number.isFinite(next.count) && next.count >= 0) {
    publicCounts.set(key, Math.floor(next.count));
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("fadak-engage", { detail: { key, state: next, userId: ownerId } }));
  }
}

async function flush() {
  const pending = new Map<string, Listener[]>();
  for (const [key, listeners] of waiters) {
    const active = [...listeners].filter((listener) => listener.active);
    if (active.length) pending.set(key, active);
  }
  waiters.clear();
  const keys = [...pending.keys()];
  if (keys.length === 0) return;

  try {
    const res = await fetch(`/api/engage?keys=${encodeURIComponent(keys.join(","))}`, { cache: "no-store" });
    if (!res.ok) throw new Error("Engagement counts are temporarily unavailable.");
    const data = (await res.json()) as EngageResponse;
    const userId = userIdOf(data.user?.id);

    for (const key of keys) {
      const listeners = pending.get(key) || [];
      const scopedKey = cacheKey(userId, key);
      const previous = cache.get(scopedKey) || { count: publicCounts.get(key) || 0, liked: false, saved: false };
      const count = data.counts?.[key];
      const countIsValid = typeof count === "number" && Number.isFinite(count) && count >= 0;
      const state = resolveEngagementState(previous, count, data.countsAvailable, data.mine?.[key]);
      const retryNeeded = data.countsAvailable === false || !countIsValid;

      // Cache the account-specific result even when public counts are temporarily unavailable.
      // Otherwise the delayed retry can replay an older, all-false cache entry over `mine`.
      cache.set(scopedKey, state);
      if (data.countsAvailable !== false && countIsValid) publicCounts.set(key, state.count);

      for (const listener of listeners) {
        if (!listener.active) continue;
        if (!retryNeeded) clearRetry(listener, true);
        listener.notify(state, userId);
      }
      if (retryNeeded) scheduleRetry(key, listeners);
    }
  } catch {
    for (const key of keys) {
      const state = { count: publicCounts.get(key) || 0, liked: false, saved: false };
      const listeners = pending.get(key) || [];
      for (const listener of listeners) {
        if (listener.active) listener.notify(state, null);
      }
      scheduleRetry(key, listeners);
    }
  }
}

export default function EngageBar({ type, id, title, href, thumb, compact, share = true }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<State>({ count: 0, liked: false, saved: false });
  const [stateContext, setStateContext] = useState("");
  const userIdRef = useRef<string | null>(null);
  const generationRef = useRef(0);
  const busyGenerationRef = useRef<number | null>(null);
  const key = keyOf(type, id);
  const context = `${pathname}\u0000${key}`;
  const currentState = stateContext === context ? state : { count: state.count, liked: false, saved: false };

  useEffect(() => {
    const generation = ++generationRef.current;
    let active = true;
    const key = keyOf(type, id);
    const effectContext = `${pathname}\u0000${key}`;
    userIdRef.current = null;

    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<{ key: string; state: State; userId?: string | null }>).detail;
      if (
        detail?.key === key &&
        sameEngagementOwner(userIdRef.current, userIdOf(detail.userId))
      ) {
        setState(detail.state);
        setStateContext(effectContext);
      }
    };
    window.addEventListener("fadak-engage", onSync);
    const cancel = queue(type, id, (next, userId) => {
      if (!active || generation !== generationRef.current) return;
      userIdRef.current = userId;
      setState(next);
      setStateContext(effectContext);
    });

    return () => {
      active = false;
      cancel();
      window.removeEventListener("fadak-engage", onSync);
      userIdRef.current = null;
      if (generationRef.current === generation) generationRef.current += 1;
      setStateContext("");
    };
  }, [type, id, pathname]);

  async function act(action: "like" | "save") {
    const generation = generationRef.current;
    if (busyGenerationRef.current === generation) return;
    busyGenerationRef.current = generation;
    try {
      const desired = action === "like" ? !currentState.liked : !currentState.saved;
      const res = await fetch("/api/engage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, id, action, desired, title, href, thumb }),
      });
      if (res.status === 401) {
        const next = `${window.location.pathname}${window.location.search}`;
        router.push(`/login?next=${encodeURIComponent(next)}`);
        return;
      }
      if (!res.ok) return;
      const data = await res.json().catch(() => null) as {
        count?: unknown;
        liked?: unknown;
        saved?: unknown;
        user?: { id?: unknown } | null;
      } | null;
      if (!data || generation !== generationRef.current) return;
      const responseUserId = userIdOf(data.user?.id);
      const ownerId = responseUserId || userIdRef.current;
      if (responseUserId) userIdRef.current = responseUserId;
      const next = {
        count: typeof data.count === "number" && Number.isFinite(data.count) ? data.count : currentState.count,
        liked: typeof data.liked === "boolean" ? data.liked : currentState.liked,
        saved: typeof data.saved === "boolean" ? data.saved : currentState.saved,
      };
      rememberEngage(type, id, next, ownerId);
      setState(next);
      setStateContext(context);
    } catch {
      // Keep the last confirmed state; a transient network failure must not flip a saved/liked flag.
    } finally {
      if (busyGenerationRef.current === generation) busyGenerationRef.current = null;
    }
  }

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${compact ? "" : "mt-1"}`}>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          act("like");
        }}
        aria-label={currentState.liked ? "برداشتن لایک" : "لایک"}
        title={currentState.liked ? "لایک شما ثبت شده" : "لایک"}
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition ${
          currentState.liked
            ? "border-[#c9a227] bg-[#c9a227]/15 text-[#e8c766]"
            : "border-white/15 bg-black/30 text-white/75 hover:border-[#c9a227] hover:text-[#e8c766]"
        }`}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill={currentState.liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 5.6-7 10-7 10z" />
        </svg>
        {toPersianDigits(currentState.count)}
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          act("save");
        }}
        aria-label={currentState.saved ? "حذف از علاقه‌مندی" : "افزودن به علاقه‌مندی"}
        title={currentState.saved ? "در علاقه‌مندی‌های شماست" : "افزودن به علاقه‌مندی"}
        className={`inline-flex h-7 w-7 items-center justify-center rounded-full border transition ${
          currentState.saved
            ? "border-[#0e7c7b] bg-[#0e7c7b] text-white"
            : "border-white/15 bg-black/30 text-white/75 hover:border-[#14a3a2] hover:text-[#14a3a2]"
        }`}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill={currentState.saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
        </svg>
      </button>
      {share && <ShareButton title={title} path={href} compact />}
    </div>
  );
}
