"use client";

import Link from "next/link";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";

/** 圣经目录里「辨识」总入口：集中列出异端辨识对比卡。样式沿用 .bc-origins-entry */
export function ReadHeresyEntry() {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  return (
    <Link className="bc-origins-entry" href="/read/guide/heresy">
      <span className="bc-origins-entry-title">{locale === "en" ? "Recognizing error" : zh("辨识")}</span>
      <span className="bc-origins-entry-sub">{locale === "en" ? "Compare claims with Scripture" : zh("把说法放在经文旁边对照")}</span>
      <span className="bc-home-book-chevron" aria-hidden>
        ›
      </span>
    </Link>
  );
}
