import { readStoredAskbibleWebSession } from "@/lib/askbible-web-auth-client";
import { endpointBase } from "@/lib/endpoints";
import {
  applyPrayerSyncBlobs,
  bindPrayerSyncOwner,
  exportPrayerSyncBlobs,
  getPrayerLocalVersion,
  type PrayerSyncBlobs,
} from "./prayer-prefs";

/**
 * 祷告收藏与名字的跨设备同步（O-687）。只在登录后做；未登录什么都不发。
 * 做法：把本机现状整份 POST 给 /v1/sync/prayer，服务端逐项取较新的合并，返回合并结果，本机照结果更新。
 * 请求期间本机又有改动就不落结果，稍后再同步一轮，不会盖掉刚做的改动。
 */
export type PrayerSyncOutcome = "ok" | "offline" | "skipped" | "unauthorized" | "failed";

const MIN_INTERVAL_MS = 20_000;
const DEBOUNCE_MS = 1_500;
const TIMEOUT_MS = 15_000;
let inFlight: Promise<PrayerSyncOutcome> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastRunAt = 0;

export async function runPrayerSync(): Promise<PrayerSyncOutcome> {
  if (typeof window === "undefined" || !navigator.onLine) return "offline";
  const session = readStoredAskbibleWebSession();
  if (!session?.sessionToken || !session.user?.id) return "unauthorized";
  if (inFlight) return inFlight;
  inFlight = (async (): Promise<PrayerSyncOutcome> => {
    try {
      bindPrayerSyncOwner(session.user.id);
      const version = getPrayerLocalVersion();
      const ctrl = new AbortController();
      const abort = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      let res: Response;
      try {
        res = await fetch(`${endpointBase("api").replace(/\/+$/, "")}/v1/sync/prayer`, {
          method: "POST",
          headers: { Authorization: `Bearer ${session.sessionToken}`, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ blobs: exportPrayerSyncBlobs() }),
          signal: ctrl.signal,
        });
      } finally {
        clearTimeout(abort);
      }
      if (res.status === 401 || res.status === 403) return "unauthorized";
      if (!res.ok) return "failed";
      const data = (await res.json()) as { ok?: boolean; doc?: { blobs?: Partial<PrayerSyncBlobs> } };
      if (!data?.ok || !data.doc) return "failed";
      if (version !== getPrayerLocalVersion()) {
        schedulePrayerSync();
        return "skipped";
      }
      applyPrayerSyncBlobs(data.doc.blobs);
      lastRunAt = Date.now();
      return "ok";
    } catch {
      return "failed";
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** 本机有改动：稍等一下再同步（连点收藏只发一次） */
export function schedulePrayerSync(): void {
  if (typeof window === "undefined") return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void runPrayerSync();
  }, DEBOUNCE_MS);
}

/** 打开祷告页 / 收藏页时拉一次云端（太频繁就跳过） */
export function syncPrayerOnOpen(): void {
  if (Date.now() - lastRunAt < MIN_INTERVAL_MS) return;
  void runPrayerSync();
}
