"use client";

import Link from "next/link";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";

/** 圣经目录最上面、创世记之前的一行入口：圣经的来历。样式在 bible-catalog.css（.bc-origins-entry） */
export function ReadOriginsEntry() {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  return (
    <Link className="bc-origins-entry" href="/read/guide/origins">
      <span className="bc-origins-entry-title">{locale === "en" ? "How the Bible came to be" : zh("圣经的来历")}</span>
      <span className="bc-origins-entry-sub">{locale === "en" ? "From Moses on" : zh("从神向摩西启示自己讲起")}</span>
      <span className="bc-home-book-chevron" aria-hidden>
        ›
      </span>
    </Link>
  );
}
