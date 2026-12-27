"use client";

import Link from "next/link";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";

/** 圣经目录顶部「圣经的来历」下面一行：神学辨正。样式沿用 .bc-origins-entry */
export function ReadDoctrineEntry() {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  return (
    <Link className="bc-origins-entry" href="/read/guide/doctrine">
      <span className="bc-origins-entry-title">{locale === "en" ? "Sorting out doctrine" : zh("神学辨正")}</span>
      <span className="bc-origins-entry-sub">{locale === "en" ? "Sound faith vs. common errors" : zh("对照纯正信仰，认出偏差")}</span>
      <span className="bc-home-book-chevron" aria-hidden>
        ›
      </span>
    </Link>
  );
}
