"use client";

import { HeresyCardBody } from "@/components/bible/HeresyCard";
import { pickGuideCopy } from "@/components/bible/ReadBookGuide-parts";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useHeresyData } from "@/lib/read/read-heresy-cards";

/** /read/guide/heresy：辨识总入口，集中列出四张异端辨识对比卡（正文与读经页弹层同一组件） */
export function GuideHeresy() {
  const { locale } = useLocale();
  const data = useHeresyData();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  return (
    <>
      <nav className="heresy-index" aria-label={tx("本页目录", "On this page")}>
        {(data?.cards ?? []).map((c) => (
          <a key={c.id} className="book-guide-chip" href={`#heresy-${c.id}`}>
            {tx(c.title.zh, c.title.en)}
          </a>
        ))}
      </nav>
      {(data?.cards ?? []).map((c) => (
        <HeresyCardBody key={c.id} card={c} texts={data?.texts ?? null} headingLevel={2} />
      ))}
    </>
  );
}
