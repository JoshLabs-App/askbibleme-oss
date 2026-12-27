"use client";

import type { CSSProperties } from "react";
import type { PsalmScriptureRef, PsalmType } from "@/lib/bible/psalms-guide";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import type { AppLocale } from "@/lib/i18n/config";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";

/** 诗篇导读（章首卡 + 总览页）共用的小件 */

export const PSALMS_OVERVIEW_HREF = "/read/psalms";

export function psalmsOverviewHref(filter?: string | null): string {
  return filter ? `${PSALMS_OVERVIEW_HREF}?f=${encodeURIComponent(filter)}` : PSALMS_OVERVIEW_HREF;
}

export function pickPsalmCopy(zh: string, en: string, locale: AppLocale): string {
  if (locale === "en") return en;
  return locale === "zh-TW" ? toZhTwText(zh) : zh;
}

/** 类型色：只给一个 CSS 变量，具体怎么用（底色 / 字色 / 色点）由样式表决定 */
export function psalmTypeStyle(type: PsalmType): CSSProperties {
  return { ["--psalm-type-color" as string]: `var(${type.colorVar})` } as CSSProperties;
}

export function formatPsalmRefLabel(ref: PsalmScriptureRef, locale: AppLocale): string {
  const book = getScriptureBookDisplayName(ref.bookId, locale);
  const verses = ref.endVerse != null && ref.endVerse !== ref.verse ? `${ref.verse}–${ref.endVerse}` : `${ref.verse}`;
  return `${book} ${ref.chapter}:${verses}`;
}

export function psalmRefHref(ref: PsalmScriptureRef): string {
  return `/read/${encodeURIComponent(ref.bookId)}/${ref.chapter}?verse=${ref.verse}`;
}

export function psalmNumberLabel(n: number, locale: AppLocale): string {
  if (locale === "en") return `Psalm ${n}`;
  return locale === "zh-TW" ? `詩篇 ${n} 篇` : `诗篇 ${n} 篇`;
}
