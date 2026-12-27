"use client";

import { ExploreSectionHead } from "@/components/explore/ExploreSectionHead";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { groupStoryByBook, storyChapterLabel, useStoryCatalog } from "@/lib/story-bible/story-catalog";
import { storyResumeTarget, useStoryProgress } from "@/lib/story-bible/story-progress";
import { StoryChapterRow } from "./StoryChapterRow";
import "./story-bible.css";

const MAX_ROWS = 4;

/** 探索页「故事版圣经」专版（D-530）：第一条是接着听的那章，后面每卷摆开头一章，点一下就听，接着往下放；全部目录在整页。只有中文，英文界面不显示 */
export function StoryBibleShelf() {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const catalog = useStoryCatalog(locale !== "en");
  const progress = useStoryProgress();
  const groups = groupStoryByBook(catalog);
  if (!catalog || !groups.length) return null;
  const { item: resume, started } = storyResumeTarget(catalog, progress);
  const firsts = groups.map((g) => g.chapters[0]!);
  const rows = started ? [resume, ...firsts.filter((c) => c.file !== resume.file)] : firsts;
  const nameOf = (book: string) => groups.find((g) => g.book === book)?.bookName ?? "";

  return (
    <section className="explore-section" aria-label={zh("故事版圣经")}>
      <ExploreSectionHead title={zh("故事版圣经")} href="/explore/story" more={zh(`全部 ${catalog.chapters.length} 章`)} />
      <div className="story-book-list">
        {rows.slice(0, MAX_ROWS).map((c, i) => (
          <StoryChapterRow
            key={c.file}
            item={c}
            title={c.title}
            sub={`${started && i === 0 ? "接着听，" : ""}${nameOf(c.book)} ${storyChapterLabel(c)}`}
          />
        ))}
      </div>
    </section>
  );
}
