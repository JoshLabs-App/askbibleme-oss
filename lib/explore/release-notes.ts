import type { AppLocale } from "@/lib/i18n/config";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import releaseNotesData from "./release-notes.json";

/**
 * 更新说明（JOSHUA 2026-12-13「探索页最下面要有更新说明……每次有更新，打开时有一个不打扰的提示」）。
 * 唯一数据源 `lib/explore/release-notes.json`，最新的在最前；以日期为一条，当天多次发布合成一条。
 * 新版轻提示只在「最新一条的日期」变了才出现一次（记在本机）。
 */

type RawText = { zh: string; en?: string };
type RawEntry = { date: string; title: RawText; items: RawText[] };

export type ReleaseNoteEntry = {
  /** YYYY-MM-DD，同时是这条的标识 */
  id: string;
  dateLabel: string;
  /** 往期折叠行用的短日期：12月16日 / Dec 16 */
  shortDateLabel: string;
  title: string;
  items: string[];
};

const RAW_ENTRIES = (releaseNotesData as { entries: RawEntry[] }).entries;

function pickText(text: RawText, locale: AppLocale): string {
  const zh = text.zh.trim();
  const en = (text.en ?? "").trim();
  if (locale === "en") return en || zh;
  if (locale === "zh-TW") return toZhTwText(zh);
  return zh;
}

export function formatReleaseNoteDate(date: string, locale: AppLocale): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (locale === "en") {
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${names[mo - 1] ?? mo} ${d}, ${y}`;
  }
  return `${y} 年 ${mo} 月 ${d} 日`;
}

export function formatReleaseNoteShortDate(date: string, locale: AppLocale): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (locale === "en") {
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${names[mo - 1] ?? mo} ${d}`;
  }
  return `${mo}月${d}日`;
}

function toEntry(e: RawEntry, locale: AppLocale): ReleaseNoteEntry {
  return {
    id: e.date,
    dateLabel: formatReleaseNoteDate(e.date, locale),
    shortDateLabel: formatReleaseNoteShortDate(e.date, locale),
    title: pickText(e.title, locale),
    items: e.items.map((it) => pickText(it, locale)),
  };
}

export function readReleaseNotes(locale: AppLocale): ReleaseNoteEntry[] {
  return RAW_ENTRIES.map((e) => toEntry(e, locale));
}

export function latestReleaseNote(locale: AppLocale): ReleaseNoteEntry | null {
  const first = RAW_ENTRIES[0];
  return first ? toEntry(first, locale) : null;
}

/* ── 本机「看过哪一条」：只用来决定要不要轻提示一次 ── */

const SEEN_KEY = "askbible-release-notes-seen-v1";
/** 这些键存在说明是用过一阵的老用户（读过经）；全新安装第一次打开不提示 */
const ESTABLISHED_USER_KEYS = ["askbible-read-last-v1", "askbible-read-recent-chapters-v1"];

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readSeenReleaseNoteId(): string | null {
  const s = safeStorage();
  if (!s) return null;
  try {
    return s.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

export function markReleaseNoteSeen(id: string | undefined | null = RAW_ENTRIES[0]?.date): void {
  const s = safeStorage();
  if (!s || !id) return;
  try {
    const prev = s.getItem(SEEN_KEY);
    if (prev && prev >= id) return;
    s.setItem(SEEN_KEY, id);
  } catch {
    // 存不进去就算了：最多下次再提示一次
  }
}

/**
 * 打开 App 时要不要轻提示：最新一条比本机看过的新才提示。
 * 本机从没记过：读过经的老用户提示一次；全新安装直接记成已看过（第一次打开不打扰）。
 */
export function shouldShowReleaseNudge(): boolean {
  const latest = RAW_ENTRIES[0]?.date;
  const s = safeStorage();
  if (!latest || !s) return false;
  const seen = readSeenReleaseNoteId();
  if (seen) return seen < latest;
  let established = false;
  try {
    established = ESTABLISHED_USER_KEYS.some((k) => s.getItem(k) != null);
  } catch {
    established = false;
  }
  if (!established) {
    markReleaseNoteSeen(latest);
    return false;
  }
  return true;
}
