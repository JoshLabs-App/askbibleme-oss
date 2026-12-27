"use client";

import Link from "next/link";
import { ShellUserSheetContent } from "@/components/shell/ShellUserSheetContent";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ExploreGreetingNameModal } from "@/components/explore/ExploreGreetingNameModal";
import { ScriptureSearchField } from "@/components/bible/ScriptureSearchField";
import { ExploreSectionHead } from "@/components/explore/ExploreSectionHead";
import { ExploreSiblingAppsCard } from "@/components/explore/ExploreSiblingAppsCard";
import { ExploreMuseumShelf } from "@/components/explore/ExploreMuseumShelf";
import { PrayerShelf } from "@/components/prayer/PrayerShelf";
import { StoryBibleShelf } from "@/components/story-bible/StoryBibleShelf";
import { ExploreReleaseNotes } from "@/components/explore/ExploreReleaseNotes";
import { readTopPillIconBtn } from "@/components/bible/read-top-pill";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { ShellMaterialCommunityIcon } from "@/components/shell/ShellMaterialCommunityIcon";
import { useAskbibleUser } from "@/components/auth/AskbibleUserProvider";
import { useLocale } from "@/components/i18n/LocaleProvider";
import {
  normalizeExploreDisplayName,
  readExploreDisplayName,
  writeExploreDisplayName,
} from "@/lib/explore/explore-birth-year-prefs";
import { formatGreetingDisplayName } from "@/lib/read/greeting-display-name";
import { achCopy } from "@/lib/achievements/achievement-copy";
import { isNativeAppShellRuntime, openAskBibleSignIn } from "@/lib/auth/native-shell-auth";
import { EmailLoginForm } from "@/components/auth/EmailLoginForm";

/**
 * 探索页（D-531）：问候 + 收藏入口 → 圣经博物馆（D-526）→ 故事版圣经（D-530）→ 系列软件 → 设置 → 更新说明。
 * 读经统计、摘录与印记、最近阅读在收藏页 `/read/favorites`。
 * 查经资料文章（让经文发声、圣经的模型、正式研读）不在这里出入口（D-530），页面本身还在。
 */
export function ExploreHomeContent() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { user } = useAskbibleUser();
  const [exploreDisplayName, setExploreDisplayName] = useState<string | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [nameEditorOpen, setNameEditorOpen] = useState(false);
  const [sermonQuery, setSermonQuery] = useState("");
  const sermonSearchHref = (q: string) => `/read/search?scope=sermon${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`;

  useEffect(() => {
    setExploreDisplayName(readExploreDisplayName());
  }, []);

  const rawGreetingName = (exploreDisplayName?.trim() || user?.name || "").trim();
  const greetingName = user
    ? formatGreetingDisplayName(rawGreetingName) || achCopy("native.authDefaultName", locale)
    : "";
  const greetingTitle = user
    ? locale === "en"
      ? `Peace, ${greetingName}`
      : `平安，${greetingName}`
    : locale === "en"
      ? "Peace, Pilgrim"
      : locale === "zh-TW"
        ? "平安，天路客"
        : "平安，天路客";
  const greetingSubtitle = user
    ? locale === "en"
      ? "Explore · Quietly enter God's Word"
      : locale === "zh-TW"
        ? "探索 · 安靜進入神的話語"
        : "探索 · 安静进入神的话语"
    : locale === "en"
      ? "Sign in · sync favorites, notes and progress ›"
      : locale === "zh-TW"
        ? "登入 · 同步收藏、筆記與讀經進度 ›"
        : "登录 · 同步收藏、笔记与读经进度 ›";

  const onGreetingPress = useCallback(() => {
    if (user) {
      setNameEditorOpen(true);
      return;
    }
    // 网页与新壳：就地展开邮箱登录（JOSHUA 2026-12-10「不要全页」）；旧原生壳仍走原生登录
    const legacyNative =
      isNativeAppShellRuntime() && document.documentElement.dataset.pureWebShell !== "1";
    if (legacyNative) {
      openAskBibleSignIn((href) => router.push(href), "/explore");
      return;
    }
    setLoginOpen((v) => !v);
  }, [router, user]);

  return (
    <div className="explore-home">
      <div className="mx-auto mb-5 flex w-full max-w-[460px] items-start justify-between gap-3 px-0 pt-3">
        <button
          type="button"
          className="block min-w-0 border-0 bg-transparent p-0 text-left"
          onClick={onGreetingPress}
          aria-label={user ? t("pages.explore.greetingEditA11y") : greetingTitle}
        >
          <h1 className="ab-page-title" data-compact-title={locale === "en" ? "Explore" : locale === "zh-TW" ? "探索" : "探索"}>
            {greetingTitle}
          </h1>
          <p
            className={
              user
                ? "mt-1 mb-0 text-[13px] text-[var(--ab-c-umber-500)] dark:text-[var(--ab-ink-secondary)]"
                : "mt-1 mb-0 text-[13px] text-[var(--ab-c-amber-800)] dark:text-[var(--ab-accent-ink)]"
            }
          >
            {greetingSubtitle}
          </p>
        </button>
        <Link href="/read/favorites" className={`${readTopPillIconBtn} no-underline`} aria-label={t("pages.read.chapterChromeFavorites")}>
          <ShellMaterialIcon name="bookmark-border" size={18} color="currentColor" />
        </Link>
      </div>

      {/* 未登录：点大标题下那行，就地展开邮箱登录，不跳整页（JOSHUA 2026-12-10） */}
      {!user && loginOpen ? (
        <section className="explore-inline-login mx-auto mb-6 w-full max-w-[460px]">
          <EmailLoginForm onSuccess={() => setLoginOpen(false)} />
        </section>
      ) : null}

      <section className="explore-section">
        <ScriptureSearchField
          value={sermonQuery}
          onChange={(v) => {
            setSermonQuery(v);
            if (v) router.push(sermonSearchHref(v));
          }}
          onFocus={() => router.push(sermonSearchHref(sermonQuery))}
          placeholder={locale === "en" ? "Search sermons" : locale === "zh-TW" ? "搜尋講道" : "搜索讲道"}
          clearLabel={locale === "en" ? "Clear search" : "清除输入"}
          showSearchIcon
        />
      </section>

      <ExploreMuseumShelf />

      <StoryBibleShelf />

      <PrayerShelf />

      {/* 人物入口在博物馆货架里（D-530）；货架只有中文，英文界面留这一个图标 */}
      {locale === "en" ? (
        <section className="explore-section explore-section--first">
          <div className="explore-icon-grid">
            <Link href="/explore/figures" className="explore-icon-tile">
              <span aria-hidden className="explore-icon-circle">
                <ShellMaterialCommunityIcon name="account-group-outline" size={28} />
              </span>
              <span className="explore-icon-label">{t("pages.explore.figuresIconLabel")}</span>
            </Link>
          </div>
        </section>
      ) : null}

      <ExploreSiblingAppsCard />

      <section className="explore-section">
        <ExploreSectionHead title={locale === "en" ? "Settings" : locale === "zh-TW" ? "設定" : "设置"} />
        <ShellUserSheetContent onClose={() => {}} part="bottom" />
      </section>

      {/* 更新说明放最下面，框内滚动看历史（JOSHUA 2026-12-13） */}
      <ExploreReleaseNotes />

      {user ? (
        <ExploreGreetingNameModal
          open={nameEditorOpen}
          initialName={
            normalizeExploreDisplayName(exploreDisplayName || user.name || "") || greetingName
          }
          onClose={() => setNameEditorOpen(false)}
          onSave={async (name) => {
            const ok = writeExploreDisplayName(name);
            if (!ok) return;
            setExploreDisplayName(normalizeExploreDisplayName(name));
            setNameEditorOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
