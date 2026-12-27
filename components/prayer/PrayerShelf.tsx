"use client";

import Link from "next/link";
import { ExploreSectionHead } from "@/components/explore/ExploreSectionHead";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import "./prayer.css";

/** 探索页「祷告」入口：两行链接，不预取祷告数据（点进去才取）。只有中文，英文界面不显示（D-530 同做法） */
export function PrayerShelf() {
  const { locale } = useLocale();
  if (locale === "en") return null;
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  return (
    <section className="explore-section" aria-label={zh("祷告")}>
      <ExploreSectionHead title={zh("祷告")} href="/explore/prayer" more={zh("全部主题")} />
      <div className="prayer-rows">
        <Link href="/explore/prayer" className="prayer-row">
          <span className="prayer-row-text">
            <strong>{zh("按主题祷告")}</strong>
            <span>{zh("用经文里的话，为家人、教会、国家，也为自己")}</span>
          </span>
          <span className="prayer-row-count"><ShellMaterialIcon name="chevron-right" size={16} color="currentColor" /></span>
        </Link>
        <Link href="/explore/prayer/how" className="prayer-row">
          <span className="prayer-row-text">
            <strong>{zh("怎么祷告")}</strong>
            <span>{zh("主耶稣教的祷告，和四个脚步")}</span>
          </span>
          <span className="prayer-row-count"><ShellMaterialIcon name="chevron-right" size={16} color="currentColor" /></span>
        </Link>
      </div>
    </section>
  );
}
