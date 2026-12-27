"use client";

import Link from "next/link";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { usePrayerPack } from "@/lib/prayers/prayer-pack";
import { togglePrayerFav, usePrayerFavs, usePrayerWhoMap } from "@/lib/prayers/prayer-prefs";
import { prayerRefSuffix, renderPrayerText } from "@/lib/prayers/prayer-text";
import { PrayerBibleItem } from "./PrayerBibleItem";
import { usePrayerSyncOnOpen } from "@/lib/prayers/prayer-sync-open";
import "./prayer.css";

/** 收藏页里的「祷告」分区：先存本机、登录后跟账号同步（O-687）；没有收藏就不占地方（D-531 收藏页是个人记录的家） */
export function PrayerFavoritesSection() {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const favs = usePrayerFavs();
  const pack = usePrayerPack();
  usePrayerSyncOnOpen();
  const whoMap = usePrayerWhoMap();
  if (locale === "en" || favs.length === 0 || !pack) return null;
  const rows = favs
    .map((id) => pack.prayers.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const bibleRows = favs
    .map((id) => pack.bible.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  if (!rows.length && !bibleRows.length) return null;
  const bookName = (bookId: string) => getScriptureBookDisplayName(bookId, locale);

  return (
    <section className="space-y-3 text-[var(--ab-ink)] prayer-page" aria-label={zh("收藏的祷告")}>
      <h2 className="m-0 text-[18px] font-bold">{zh("收藏的祷告")}</h2>
      <ul className="prayer-fav-list">
        {rows.map((p) => {
          const theme = pack.themes.find((t) => t.id === p.themeIds[0]);
          const who = whoMap[p.themeIds[0] ?? ""];
          const text = theme
            ? renderPrayerText(p.text, { mode: theme.pronounMode, name: who?.name, pronoun: who?.pronoun, defaultName: theme.defaultName })
            : p.text;
          const refs = p.refs.map(([bookId, chapter, verseStart, verseEnd]) => ({ bookId, chapter, verseStart, verseEnd }));
          return (
            <li key={p.id} className="prayer-fav-item">
              <p>{zh(`${text}${prayerRefSuffix(refs, bookName)}`)}</p>
              <div className="prayer-actions">
                <Link href={`/explore/prayer/${p.themeIds[0]}`} className="prayer-link">{zh(theme?.titleZh ?? "查看")}</Link>
                <button type="button" onClick={() => togglePrayerFav(p.id)}>{zh("取消收藏")}</button>
              </div>
            </li>
          );
        })}
        {bibleRows.map((b) => (
          <PrayerBibleItem key={b.id} item={b} />
        ))}
      </ul>
    </section>
  );
}
