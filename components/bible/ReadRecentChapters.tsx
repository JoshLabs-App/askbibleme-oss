"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { achCopy } from "@/lib/achievements/achievement-copy";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import {
  getReadRecentChapters,
  subscribeReadRecentChapters,
} from "@/lib/read/read-recent-chapters-web";

const EMPTY_RECENT: ReturnType<typeof getReadRecentChapters> = [];
const getServerRecent = () => EMPTY_RECENT;

/** 收藏页：最近读过的最多 3 章，一行小胶囊，点了继续读；没有记录就不占地方 */
export function ReadRecentChapters() {
  const { locale } = useLocale();
  const recent = useSyncExternalStore(subscribeReadRecentChapters, getReadRecentChapters, getServerRecent);
  if (recent.length === 0) return null;

  return (
    <section className="space-y-3 text-[var(--ab-ink)]">
      <h2 className="m-0 text-[18px] font-bold">{achCopy("native.recentReading", locale)}</h2>
      <div className="flex flex-wrap gap-1.5">
        {recent.map((item) => (
          <Link
            key={`${item.bookId}:${item.chapter}`}
            href={`/read/${encodeURIComponent(item.bookId)}/${item.chapter}`}
            className="inline-flex min-h-9 items-center rounded-full border border-[var(--ab-border)] bg-[var(--ab-surface-translucent)] px-3 text-[13px] font-medium text-inherit no-underline"
          >
            {achCopy("native.chapterUnit", locale, {
              bookName: getScriptureBookDisplayName(item.bookId, locale) || item.bookName,
              chapter: item.chapter,
            })}
          </Link>
        ))}
      </div>
    </section>
  );
}
