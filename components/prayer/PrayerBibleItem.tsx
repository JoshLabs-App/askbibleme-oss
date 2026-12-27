"use client";

import Link from "next/link";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { prayerRefHref, type PackBible } from "@/lib/prayers/prayer-pack";
import { togglePrayerFav, usePrayerFavs } from "@/lib/prayers/prayer-prefs";
import { prayerRefLabel } from "@/lib/prayers/prayer-text";
import { copyPlainText } from "@/lib/read/copy-plain-text";
import "./prayer.css";

/** 一条圣经里的祷告：标题、和合本原文（不改写）、出处（可点读上下文）、收藏与复制。主题页、人物页、读经页共用 */
export function PrayerBibleItem({ item, onNote }: { item: PackBible; onNote?: (msg: string) => void }) {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const favs = usePrayerFavs();
  const saved = favs.includes(item.id);
  const [bookId, chapter, verseStart, verseEnd] = item.ref;
  const refLabel = zh(prayerRefLabel({ bookId, chapter, verseStart, verseEnd }, getScriptureBookDisplayName(bookId, locale)));
  const text = locale === "zh-TW" ? item.text.tw : item.text.cn;
  const copy = () => void copyPlainText(`${zh(item.label)}\n${text}（${refLabel}）`).then((ok) => onNote?.(zh(ok ? "已复制" : "复制失败，请重试")));
  return (
    <li className="prayer-item prayer-item--bible">
      <h3 className="prayer-bible-label">{zh(item.label)}</h3>
      <p className="prayer-text">{text}</p>
      <p className="prayer-ref">
        <Link href={prayerRefHref(item.ref)}>{refLabel}</Link>
      </p>
      <div className="prayer-actions">
        <button type="button" aria-pressed={saved} onClick={() => togglePrayerFav(item.id)}>
          {zh(saved ? "已收藏" : "收藏")}
        </button>
        <button type="button" onClick={copy}>{zh("复制")}</button>
      </div>
    </li>
  );
}
