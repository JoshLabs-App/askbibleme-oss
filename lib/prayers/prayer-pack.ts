import { useEffect, useState } from "react";
import type { PrayerPronounMode, PrayerRef } from "./prayer-text";

/** 祷告线上包（tools/gen-prayers.mjs 生成；说明见 docs/PRAYER-PLAN.md）。点进祷告页才取，不进首屏体积 */
export type PackTheme = {
  id: string;
  titleZh: string;
  subtitleZh: string;
  group: string;
  audience: string;
  pronounMode: PrayerPronounMode;
  defaultName?: string;
  keyVerse: PrayerRef;
  keyVerseText: { cn: string; tw: string };
  order: number;
  footerNote?: string;
};
export type PackPrayer = {
  id: string;
  themeIds: string[];
  text: string;
  refs: [bookId: string, chapter: number, verseStart: number, verseEnd: number][];
  scopeNote?: string;
};
export type PackRefTuple = PackPrayer["refs"][number];
/** 圣经里的祷告原文（和合本，不改写）；figureSlug = 人物页「他的祷告」 */
export type PackBible = {
  id: string;
  themeIds: string[];
  label: string;
  ref: PackRefTuple;
  text: { cn: string; tw: string };
  figureSlug?: string;
};
export type PackQuote = { ref: PackRefTuple; cn: string; tw: string };
/** 「怎么祷告」页：只引圣经，和合本原样 */
export type PackHow = {
  lead: PackQuote;
  lord: PackQuote & { points: { hint: string; ref: PackRefTuple }[] };
  steps: { name: string; hint: string; quotes: PackQuote[] }[];
  free: PackQuote[];
};
export type PrayerPack = { v: number; how: PackHow | null; themes: PackTheme[]; bible: PackBible[]; prayers: PackPrayer[] };

/** 主题分组的显示次序 */
export const PRAYER_GROUP_ORDER = ["自己", "家人", "学校", "教会", "国家与社会"] as const;

let pending: Promise<PrayerPack> | null = null;
let cached: PrayerPack | null = null;

export function loadPrayerPack(): Promise<PrayerPack> {
  pending ??= import("@/data/prayers/prayer-pack.json").then(
    (m) => (cached = (m.default ?? m) as unknown as PrayerPack),
  );
  return pending;
}

/** null = 还在取；取不到时给空包，页面显示「暂时打不开」 */
export function usePrayerPack(): PrayerPack | null {
  const [pack, setPack] = useState<PrayerPack | null>(cached);
  useEffect(() => {
    if (pack) return;
    let alive = true;
    loadPrayerPack().then(
      (p) => alive && setPack(p),
      () => alive && setPack({ v: 0, how: null, themes: [], bible: [], prayers: [] }),
    );
    return () => {
      alive = false;
    };
  }, [pack]);
  return pack;
}

export function prayersOfTheme(pack: PrayerPack, themeId: string): PackPrayer[] {
  return pack.prayers.filter((p) => p.themeIds.includes(themeId));
}

export function bibleOfTheme(pack: PrayerPack, themeId: string): PackBible[] {
  return pack.bible.filter((p) => p.themeIds.includes(themeId));
}

/** 反向索引（很小，先取）：读经页「用这段经祷告」按章查节，人物页「他的祷告」按人物查 */
export type PrayerIndex = { v: number; verses: Record<string, [number, number, string][]>; figures: Record<string, string[]> };
let indexPending: Promise<PrayerIndex> | null = null;
export function loadPrayerIndex(): Promise<PrayerIndex> {
  indexPending ??= import("@/data/prayers/prayer-index.json").then((m) => (m.default ?? m) as unknown as PrayerIndex);
  return indexPending;
}
/** 某章某几节在祷告库里挂着哪些条目（含改写与圣经里的祷告），去重、保持次序 */
export function prayerIdsForVerses(index: PrayerIndex, bookId: string, chapter: number, verses: number[]): string[] {
  const out: string[] = [];
  for (const [vs, ve, id] of index.verses[`${bookId} ${chapter}`] ?? []) {
    if (verses.some((v) => v >= vs && v <= ve) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** 出处跳读经页：/read/{书}/{章}?verse= */
export function prayerRefHref(ref: PackPrayer["refs"][number]): string {
  return `/read/${ref[0]}/${ref[1]}?verse=${ref[2]}`;
}
