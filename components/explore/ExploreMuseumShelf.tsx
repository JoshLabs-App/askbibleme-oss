"use client";

import Link from "next/link";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ExploreSectionHead } from "@/components/explore/ExploreSectionHead";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { shelfPersonHref } from "@/lib/explore/figure-museum";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import {
  MUSEUM_ORIGIN,
  MUSEUM_SHELF_KINDS,
  localDayNumber,
  museumPageHref,
  rotateByDay,
  useMuseumShelf,
  type MuseumShelfKind,
} from "@/lib/explore/museum-shelf";
import "./explore-museum.css";

const ROW_TEXT: Record<MuseumShelfKind, { title: string; unit: string }> = {
  people: { title: "圣经人物", unit: "位" },
  cards: { title: "文物", unit: "件" },
  scenes: { title: "场景", unit: "处" },
};

/** 探索页「圣经博物馆」三行货架（D-526）：人物 / 文物 / 场景各一行左右滑，点一件直接开那一件。博物馆只有中文，英文界面不显示 */
export function ExploreMuseumShelf() {
  const { locale } = useLocale();
  const shown = locale !== "en";
  const shelf = useMuseumShelf(shown);
  if (!shown || !shelf) return null;
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const day = localDayNumber();

  return (
    <section className="explore-section explore-section--first" aria-label={zh("圣经博物馆")}>
      <ExploreSectionHead title={zh("圣经博物馆")} href={museumPageHref()} more={zh("全部")} />
      {MUSEUM_SHELF_KINDS.map((kind) => {
        const { title, unit } = ROW_TEXT[kind];
        const row = shelf[kind];
        // 人物只有一个库（D-530）：进合并后的圣经人物库，那里的人比博物馆货架多，所以不写数
        const isPeople = kind === "people";
        const count = isPeople ? zh("全部") : `${row.total} ${zh(unit)}`;
        return (
          <div key={kind} className="explore-museum-shelf">
            <Link
              href={isPeople ? "/explore/figures" : museumPageHref(kind)}
              className="explore-museum-row-head"
              aria-label={zh(isPeople ? "圣经人物库" : `全部${title}，${count}`)}
            >
              <span>{zh(title)}</span>
              <span className="explore-museum-count">
                {count}
                <ShellMaterialIcon name="chevron-right" size={14} color="currentColor" />
              </span>
            </Link>
            <div className="explore-museum-row" data-kind={kind} data-shell-swipe-nav-exclude>
              {rotateByDay(row.items, day).map((it) => (
                <Link key={it.open} href={isPeople ? shelfPersonHref(it) : museumPageHref(it.open)} className="explore-museum-tile">
                  <img src={`${MUSEUM_ORIGIN}${it.image}`} alt="" loading="lazy" decoding="async" />
                  <strong>{zh(it.name)}</strong>
                  <span>{zh(it.sub)}</span>
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
