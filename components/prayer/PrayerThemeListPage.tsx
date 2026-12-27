"use client";

import Link from "next/link";
import { ExploreProsePage } from "@/components/explore/ExploreProsePage";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { PRAYER_GROUP_ORDER, bibleOfTheme, prayersOfTheme, usePrayerPack } from "@/lib/prayers/prayer-pack";
import { usePrayerSyncOnOpen } from "@/lib/prayers/prayer-sync-open";
import "./prayer.css";

/** 祷告主题列表（/explore/prayer）：按处境与对象分组，一行一个主题 */
export function PrayerThemeListPage() {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const pack = usePrayerPack();
  usePrayerSyncOnOpen();

  return (
    <ExploreProsePage className="prayer-page">
      <Link href="/explore" className="prayer-back">
        {zh("返回探索")}
      </Link>
      <header className="prayer-head">
        <h1>{zh("祷告")}</h1>
        <p>{zh("先读一节经文，再用经文里的话向神祷告。")}</p>
        <Link href="/explore/prayer/how" className="prayer-link">
          {zh("怎么祷告")}
          <ShellMaterialIcon name="chevron-right" size={16} color="currentColor" />
        </Link>
      </header>

      {!pack ? <p className="prayer-note" role="status">{zh("正在取祷告…")}</p> : null}
      {pack && pack.themes.length === 0 ? <p className="prayer-note" role="status">{zh("祷告暂时打不开，请稍后再试。")}</p> : null}
      {pack
        ? PRAYER_GROUP_ORDER.map((group) => {
            const themes = pack.themes.filter((t) => t.group === group).sort((a, b) => a.order - b.order);
            if (!themes.length) return null;
            return (
              <section key={group} className="prayer-group" aria-label={zh(group)}>
                <h2>{zh(group)}</h2>
                <div className="prayer-rows">
                  {themes.map((t) => (
                    <Link key={t.id} href={`/explore/prayer/${t.id}`} className="prayer-row">
                      <span className="prayer-row-text">
                        <strong>{zh(t.titleZh)}</strong>
                        <span>{zh(t.subtitleZh)}</span>
                      </span>
                      <span className="prayer-row-count">
                        {prayersOfTheme(pack, t.id).length + bibleOfTheme(pack, t.id).length}
                        <ShellMaterialIcon name="chevron-right" size={16} color="currentColor" />
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })
        : null}

      <p className="prayer-foot">
        {zh("每条祷告都依和合本经文改写，句末标出处；也收了圣经里记下的祷告原文。可点开读上下文。")}
      </p>
      <Link href="/explore/prayer/scenes" className="prayer-link prayer-link--quiet">
        {zh("按生活处境读祷告经文")}
        <ShellMaterialIcon name="chevron-right" size={16} color="currentColor" />
      </Link>
    </ExploreProsePage>
  );
}
