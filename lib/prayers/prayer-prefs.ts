import { useSyncExternalStore } from "react";
import type { PrayerPronounChoice } from "./prayer-text";

/**
 * 祷告页的偏好：每个主题填的名字与「他/她」选择，和收藏的祷告。
 * 先存本机（localStorage）；登录后同步到自己的账号（O-687，JOSHUA 2026-12-23 点头），不登录就只在本机，不进埋点。
 * 同步所需的「每项最后改动时间」放在 selah-prayer-sync-v1，收藏与名字原来的存法不变。键名沿用 selah-* 规范。
 */
const NAME_KEY = "selah-prayer-names-v1";
const FAV_KEY = "selah-prayer-favs-v1";
const SYNC_KEY = "selah-prayer-sync-v1";

export type PrayerWho = { name: string; pronoun: PrayerPronounChoice };
const EMPTY_WHO: PrayerWho = { name: "", pronoun: "any" };
const EMPTY_WHO_MAP: Readonly<Record<string, PrayerWho>> = {};
const EMPTY_FAVS: readonly string[] = [];

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const emit = () => listeners.forEach((l) => l());

function readJson(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 存不下就只在这次打开里有效 */
  }
}

export function parsePrayerWhoMap(raw: unknown): Record<string, PrayerWho> {
  const out: Record<string, PrayerWho> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, Partial<PrayerWho> | null>)) {
    if (!/^[a-z-]{2,40}$/.test(k) || !v || typeof v !== "object") continue;
    const pronoun = v.pronoun === "he" || v.pronoun === "she" || v.pronoun === "self" ? v.pronoun : "any";
    out[k] = { name: typeof v.name === "string" ? v.name.slice(0, 20) : "", pronoun };
  }
  return out;
}
export function parsePrayerFavs(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && /^pr-[a-z-]+-\d{2,}$/.test(x)) : [];
}

let whoCache: Record<string, PrayerWho> | null = null;
let favCache: string[] | null = null;
const whoMap = () => (whoCache ??= parsePrayerWhoMap(readJson(NAME_KEY)));
const favList = () => (favCache ??= parsePrayerFavs(readJson(FAV_KEY)));

/** 同步用的元数据：每项最后改动的毫秒时间（取消收藏留时间当墓碑），和这份本机数据属于哪个账号 */
export type PrayerSyncMeta = { owner: string | null; favT: Record<string, number>; nameT: Record<string, number> };
let metaCache: PrayerSyncMeta | null = null;
let localVersion = 0;
export function parsePrayerSyncMeta(raw: unknown): PrayerSyncMeta {
  const out: PrayerSyncMeta = { owner: null, favT: {}, nameT: {} };
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Partial<PrayerSyncMeta>;
  if (typeof r.owner === "string" && r.owner) out.owner = r.owner.slice(0, 80);
  for (const [k, t] of Object.entries(r.favT ?? {})) if (/^pr-[a-z-]+-\d{2,}$/.test(k) && Number.isFinite(t) && t > 0) out.favT[k] = t;
  for (const [k, t] of Object.entries(r.nameT ?? {})) if (/^[a-z-]{2,40}$/.test(k) && Number.isFinite(t) && t > 0) out.nameT[k] = t;
  return out;
}
const syncMeta = () => (metaCache ??= parsePrayerSyncMeta(readJson(SYNC_KEY)));
function saveMeta(next: PrayerSyncMeta) {
  metaCache = next;
  writeJson(SYNC_KEY, next);
}
/** 改动后通知同步（同步代码按需再下载，不进首包） */
function notifyChanged() {
  localVersion += 1;
  if (typeof window === "undefined") return;
  void import("./prayer-sync").then((m) => m.schedulePrayerSync()).catch(() => {});
}

export function setPrayerWho(themeId: string, patch: Partial<PrayerWho>) {
  const next = { ...whoMap(), [themeId]: { ...(whoMap()[themeId] ?? EMPTY_WHO), ...patch } };
  whoCache = next;
  writeJson(NAME_KEY, next);
  saveMeta({ ...syncMeta(), nameT: { ...syncMeta().nameT, [themeId]: Date.now() } });
  emit();
  notifyChanged();
}
export function togglePrayerFav(id: string) {
  const cur = favList();
  favCache = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  writeJson(FAV_KEY, favCache);
  saveMeta({ ...syncMeta(), favT: { ...syncMeta().favT, [id]: Date.now() } });
  emit();
  notifyChanged();
}

export type PrayerSyncBlobs = {
  favs: Record<string, { t: number; on: 0 | 1 }>;
  names: Record<string, { t: number; name: string; pronoun: PrayerPronounChoice }>;
};
/** 本机现状转成同步用的数据。没有时间记录的老数据按 t=1（比任何真实改动都早，不会盖掉云端较新的改动） */
export function exportPrayerSyncBlobs(): PrayerSyncBlobs {
  const meta = syncMeta();
  const favs: PrayerSyncBlobs["favs"] = {};
  const list = favList();
  for (const id of list) favs[id] = { t: meta.favT[id] ?? 1, on: 1 };
  for (const [id, t] of Object.entries(meta.favT)) if (!list.includes(id)) favs[id] = { t, on: 0 };
  const names: PrayerSyncBlobs["names"] = {};
  for (const [themeId, w] of Object.entries(whoMap())) {
    if (!w.name && w.pronoun === "any" && !meta.nameT[themeId]) continue;
    names[themeId] = { t: meta.nameT[themeId] ?? 1, name: w.name, pronoun: w.pronoun };
  }
  return { favs, names };
}
/** 把合并后的云端结果落到本机（不再触发同步） */
export function applyPrayerSyncBlobs(blobs: Partial<PrayerSyncBlobs> | null | undefined) {
  const meta = syncMeta();
  const favT = { ...meta.favT };
  const nameT = { ...meta.nameT };
  const list = [...favList()];
  for (const [id, v] of Object.entries(blobs?.favs ?? {})) {
    if (!/^pr-[a-z-]+-\d{2,}$/.test(id) || !v) continue;
    const at = list.indexOf(id);
    if (v.on && at < 0) list.push(id);
    if (!v.on && at >= 0) list.splice(at, 1);
    favT[id] = v.t;
  }
  const names = { ...whoMap() };
  const parsed = parsePrayerWhoMap(
    Object.fromEntries(Object.entries(blobs?.names ?? {}).map(([k, v]) => [k, { name: v?.name, pronoun: v?.pronoun }])),
  );
  for (const [k, v] of Object.entries(parsed)) {
    names[k] = v;
    nameT[k] = blobs?.names?.[k]?.t ?? Date.now();
  }
  favCache = list;
  whoCache = names;
  writeJson(FAV_KEY, list);
  writeJson(NAME_KEY, names);
  saveMeta({ ...meta, favT, nameT });
  emit();
}
export const getPrayerLocalVersion = () => localVersion;
export const getPrayerSyncOwner = () => syncMeta().owner;
/** 登录账号变了：别人的收藏与名字不能并进新账号，清掉本机这份（原账号的在云端）再绑定新账号 */
export function bindPrayerSyncOwner(userId: string) {
  const meta = syncMeta();
  if (meta.owner === userId) return;
  if (meta.owner && meta.owner !== userId) {
    favCache = [];
    whoCache = {};
    writeJson(FAV_KEY, []);
    writeJson(NAME_KEY, {});
    saveMeta({ owner: userId, favT: {}, nameT: {} });
    emit();
    return;
  }
  saveMeta({ ...meta, owner: userId });
}

export function usePrayerWho(themeId: string): PrayerWho {
  const map = useSyncExternalStore(subscribe, whoMap, () => EMPTY_WHO_MAP);
  return map[themeId] ?? EMPTY_WHO;
}
export function usePrayerFavs(): readonly string[] {
  return useSyncExternalStore(subscribe, favList, () => EMPTY_FAVS);
}

export function usePrayerWhoMap(): Readonly<Record<string, PrayerWho>> {
  return useSyncExternalStore(subscribe, whoMap, () => EMPTY_WHO_MAP);
}
