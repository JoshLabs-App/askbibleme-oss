"use client";

import type { CSSProperties } from "react";
import { type BibleRef, formatRefNumbers } from "@/lib/bible/book-guide/ref";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import type { AppLocale } from "@/lib/i18n/config";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";

/** 书卷导读（章首卡 + /read/guide/* 页）共用的小件 */

export const BOOK_GUIDE_TOPICS = ["origins", "genres", "proverbs", "prophets", "epistles", "gospels", "outlines", "doctrine", "heresy"] as const;
export type BookGuideTopic = (typeof BOOK_GUIDE_TOPICS)[number];

export function isBookGuideTopic(x: string): x is BookGuideTopic {
  return (BOOK_GUIDE_TOPICS as readonly string[]).includes(x);
}

export function bookGuideHref(topic: BookGuideTopic, hash?: string | null): string {
  return `/read/guide/${topic}${hash ? `#${encodeURIComponent(hash)}` : ""}`;
}

export function pickGuideCopy(zh: string, en: string, locale: AppLocale): string {
  if (locale === "en") return en;
  return locale === "zh-TW" ? toZhTwText(zh) : zh;
}

/** 文体色：只给一个变量，具体用法由样式表决定 */
export function guideColorStyle(colorVar: string): CSSProperties {
  return { ["--guide-color" as string]: `var(${colorVar})` } as CSSProperties;
}

export function guideBookName(bookId: string, locale: AppLocale): string {
  return getScriptureBookDisplayName(bookId, locale);
}

export function guideRefLabel(r: BibleRef, locale: AppLocale, withBook = true): string {
  const nums = formatRefNumbers(r);
  return withBook ? `${guideBookName(r.bookId, locale)} ${nums}` : nums;
}
