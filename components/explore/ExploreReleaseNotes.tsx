"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ExploreSectionHead } from "@/components/explore/ExploreSectionHead";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { markReleaseNoteSeen, readReleaseNotes } from "@/lib/explore/release-notes";
import "./explore-release-notes.css";

/** 新版轻提示点「看看」跳到这里：`/explore#updates` */
export const EXPLORE_RELEASE_NOTES_ANCHOR = "updates";

/** 最新一天先露几条，其余点「展开」 */
const LATEST_PREVIEW = 3;
/** 往期先列几天，其余点「更早」 */
const PAST_PREVIEW = 3;

/**
 * 探索页最下面的「更新说明」（JOSHUA 2026-12-13；2026-12-18 改成原位折叠，不再框内滚动）：
 * 最新一天露 3 条可展开全部；往期每天一行，点开才看；更早的再点「更早 N 天」。
 * 看到这一块就算看过本次更新，新版轻提示不再出现。
 */
export function ExploreReleaseNotes() {
  const { locale } = useLocale();
  const entries = useMemo(() => readReleaseNotes(locale), [locale]);
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    if (typeof window !== "undefined" && window.location.hash === `#${EXPLORE_RELEASE_NOTES_ANCHOR}`) {
      const t = window.setTimeout(() => {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        try {
          // 去掉 #updates，免得下次回到探索页又被拉到底
          window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
        } catch {
          // 自定义协议下 replaceState 可能受限，留着也无妨
        }
      }, 250);
      markReleaseNoteSeen();
      return () => window.clearTimeout(t);
    }
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (records) => {
        if (records.some((r) => r.isIntersecting)) {
          markReleaseNoteSeen();
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const [latestOpen, setLatestOpen] = useState(false);
  const [showOlder, setShowOlder] = useState(false);

  if (entries.length === 0) return null;

  const en = locale === "en";
  const heading = en ? "What's new" : locale === "zh-TW" ? "更新說明" : "更新说明";
  const latestBadge = en ? "Latest" : "最新";
  const [latest, ...past] = entries;
  const latestItems = latestOpen ? latest.items : latest.items.slice(0, LATEST_PREVIEW);
  const latestHidden = latest.items.length - LATEST_PREVIEW;
  const pastShown = showOlder ? past : past.slice(0, PAST_PREVIEW);
  const olderCount = past.length - PAST_PREVIEW;

  return (
    <section
      ref={sectionRef}
      id={EXPLORE_RELEASE_NOTES_ANCHOR}
      className="explore-release-notes explore-section"
      aria-label={heading}
    >
      <ExploreSectionHead title={heading} />
      <div className="explore-release-notes__card">
        <article className="explore-release-notes__latest">
          <div className="explore-release-notes__date-row">
            <span className="explore-release-notes__badge">{latestBadge}</span>
            <span className="explore-release-notes__date">{latest.shortDateLabel}</span>
          </div>
          <p className="explore-release-notes__title">{latest.title}</p>
          <ul className="explore-release-notes__items">
            {latestItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {latestHidden > 0 ? (
            <button
              type="button"
              className="explore-release-notes__more"
              aria-expanded={latestOpen}
              onClick={() => setLatestOpen((v) => !v)}
            >
              {latestOpen
                ? en ? "Show less" : "收起"
                : en ? `Show all ${latest.items.length}` : `展开全部 ${latest.items.length} 条`}
            </button>
          ) : null}
        </article>
        {pastShown.map((entry) => (
          <details key={entry.id} className="explore-release-notes__past">
            <summary className="explore-release-notes__past-row">
              <span className="explore-release-notes__past-date">{entry.shortDateLabel}</span>
              <span className="explore-release-notes__past-title">{entry.title}</span>
              <ShellMaterialIcon name="chevron-down" size={16} className="explore-release-notes__chevron" />
            </summary>
            <ul className="explore-release-notes__items explore-release-notes__items--past">
              {entry.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </details>
        ))}
        {olderCount > 0 && !showOlder ? (
          <button type="button" className="explore-release-notes__older" onClick={() => setShowOlder(true)}>
            {en ? `${olderCount} earlier days` : `更早 ${olderCount} 天`}
          </button>
        ) : null}
      </div>
    </section>
  );
}
