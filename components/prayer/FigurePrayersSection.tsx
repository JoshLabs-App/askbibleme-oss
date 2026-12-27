"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { loadPrayerIndex, loadPrayerPack, type PackBible } from "@/lib/prayers/prayer-pack";
import { PrayerBibleItem } from "./PrayerBibleItem";
import "./prayer.css";

/** 人物页「他的祷告」：只列圣经里这位人物的祷告原文（和合本，不改写）。人物没有祷告就不出现，也不取祷告包 */
export function FigurePrayersSection({ slug }: { slug: string }) {
  const { locale } = useLocale();
  const [items, setItems] = useState<PackBible[]>([]);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (locale === "en") return;
    let alive = true;
    void loadPrayerIndex()
      .then((idx) => (idx.figures[slug]?.length ? loadPrayerPack() : null))
      .then((pack) => {
        if (alive && pack) setItems(pack.bible.filter((b) => b.figureSlug === slug));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [slug, locale]);
  if (locale === "en" || !items.length) return null;
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const flash = (msg: string) => {
    setNote(msg);
    window.setTimeout(() => setNote(""), 2200);
  };
  return (
    <section className="prayer-page figure-prayers" aria-label={zh("他的祷告")}>
      <h2 className="prayer-section-title">{zh("他的祷告")}</h2>
      <p className="prayer-section-lead">{zh("圣经里记下的祷告，照和合本原文。")}</p>
      <ul className="prayer-list">
        {items.map((b) => (
          <PrayerBibleItem key={b.id} item={b} onNote={flash} />
        ))}
      </ul>
      <p className="prayer-toast" role="status" aria-live="polite">{note}</p>
    </section>
  );
}
