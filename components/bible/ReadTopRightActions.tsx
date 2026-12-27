"use client";

import Link from "next/link";
import { readTopPillIconBtn } from "@/components/bible/read-top-pill";
import { ReadBibleTypographySettingsControl } from "@/components/bible/ReadBibleTypographySettingsControl";
import { useReadWideQuickPanels } from "@/components/bible/ReadWideQuickPanels";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";

/**
 * 右上角「搜索 · 书签 · Aa」一组（单一来源）：读经章页与圣经目录页共用
 * （JOSHUA 2026-12-10「圣经目录页也跟里面读经页一样，图标放在这里」）。外层定位由调用方决定。
 */
export function ReadTopRightActions({ searchHref = "/read/search" }: { searchHref?: string }) {
  const { t } = useLocale();
  const { isWideScreen, openPanel } = useReadWideQuickPanels();
  const pillIconBtn = readTopPillIconBtn;
  return (
    <>
    {isWideScreen ? (
      <button
        type="button"
        className={`${pillIconBtn} pointer-events-auto`}
        aria-label={t("pages.read.chapterChromeSearch")}
        onClick={() => openPanel("search")}
      >
        <ShellMaterialIcon name="search" size={18} color="currentColor" />
      </button>
    ) : (
      <Link
        href={searchHref}
        className={`${pillIconBtn} pointer-events-auto no-underline`}
        aria-label={t("pages.read.chapterChromeSearch")}
      >
        <ShellMaterialIcon name="search" size={18} color="currentColor" />
      </Link>
    )}

    {isWideScreen ? (
      <button
        type="button"
        className={`${pillIconBtn} pointer-events-auto`}
        aria-label={t("pages.read.chapterChromeFavorites")}
        onClick={() => openPanel("favorites")}
      >
        <ShellMaterialIcon name="bookmark-border" size={18} color="currentColor" />
      </button>
    ) : (
      <Link
        href="/read/favorites"
        className={`${pillIconBtn} pointer-events-auto no-underline`}
        aria-label={t("pages.read.chapterChromeFavorites")}
      >
        <ShellMaterialIcon name="bookmark-border" size={18} color="currentColor" />
      </Link>
    )}

    <div className="pointer-events-auto">
      <ReadBibleTypographySettingsControl triggerVariant="aaPill" />
    </div>
    </>
  );
}
