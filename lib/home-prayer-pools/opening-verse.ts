/**
 * 首次来访网页首页时，网页里已经直接写好一句金句（D-518，边缘 Worker `first-paint-snapshot.js` 挑的）。
 * 程序到了要接着显示同一句，不然眼前的经文会突然换掉。
 */
import type { AppLocale } from "@/lib/i18n/config";

declare global {
  interface Window {
    __abOpeningVerse?: { locale: string; key: string };
  }
}

export function openingVerseKey(locale: AppLocale): string | null {
  const opening = typeof window === "undefined" ? undefined : window.__abOpeningVerse;
  return opening?.locale === locale ? opening.key : null;
}
