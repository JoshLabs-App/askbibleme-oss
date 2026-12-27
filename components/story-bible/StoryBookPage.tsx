"use client";

import { ExploreProsePage } from "@/components/explore/ExploreProsePage";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { scriptureBooks } from "@/lib/bible/scripture-books";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { groupStoryByBook, storyChapterLabel, useStoryCatalog, type StoryChapter } from "@/lib/story-bible/story-catalog";
import { storyBookParts } from "@/lib/story-bible/story-eras";
import { storyHeard, storyResumeSec, useStoryProgress, type StoryProgress } from "@/lib/story-bible/story-progress";
import { StoryChapterRow } from "./StoryChapterRow";
import { useStoryPlayer } from "./use-story-player";
import "./story-bible.css";
import "./story-browse.css";

/** 故事版的一卷（D-533）：章名从头列到尾，长书分段可跳，右上一键接着听 */
export function StoryBookPage({ bookId }: { bookId: string }) {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const catalog = useStoryCatalog(true);
  const progress = useStoryProgress();
  const { current, playing, toggle } = useStoryPlayer();
  const meta = scriptureBooks.find((b) => b.bookId === bookId);
  const chapters = groupStoryByBook(catalog).find((g) => g.book === bookId)?.chapters ?? [];
  const total = meta?.chapters ?? 0;
  const unit = bookId === "PSA" ? "篇" : "章";
  const heard = chapters.filter((c) => storyHeard(progress, c)).length;
  const parts = storyBookParts(bookId, total)
    .map((p) => ({ ...p, items: chapters.filter((c) => c.chapter >= p.from && c.chapter <= p.to) }))
    .filter((p) => p.items.length);
  const mine = chapters.find((c) => c.file === current?.file);
  const next = mine ?? nextInBook(chapters, progress);
  const on = Boolean(mine) && playing;
  const begun = Boolean(mine) || chapters.some((c) => progress[`${c.book}-${c.chapter}`]);

  return (
    <ExploreProsePage className="story-page">
      <header className="story-page-head story-book-top">
        <div>
          <h1>{zh(meta?.bookName ?? bookId)}</h1>
          {chapters.length ? (
            <p>{zh(`${chapters.length === total ? `全 ${total} ${unit}` : `已录 ${chapters.length} ${unit}，共 ${total} ${unit}`}${heard ? `，听过 ${heard}` : ""}`)}</p>
          ) : null}
        </div>
        {next ? (
          <button type="button" className="story-go" aria-pressed={on} onClick={() => toggle(next)}>
            <ShellMaterialIcon name={on ? "pause" : "play-arrow"} size={22} color="currentColor" />
            {zh(on ? "暂停" : begun ? "接着听" : "从头听")}
          </button>
        ) : null}
      </header>
      {chapters.length === 0 ? (
        <p className="story-empty" role="status">
          {zh(catalog ? "这一卷还没录。" : "正在取目录，需要联网。")}
        </p>
      ) : null}
      {parts.length > 1 ? (
        <nav className="story-jump" aria-label={zh("跳到")} data-shell-swipe-nav-exclude>
          {parts.map((p) => (
            <button key={p.from} type="button" onClick={() => document.getElementById(`story-part-${p.from}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              {zh(p.name)}
              <span>{`${p.from}–${p.to}`}</span>
            </button>
          ))}
        </nav>
      ) : null}
      {parts.map((p) => (
        <section key={p.from} id={`story-part-${p.from}`} className="story-part">
          {p.name && parts.length > 1 ? <h2>{zh(p.name)}</h2> : null}
          <div className="story-lines" data-cols>
            {p.items.map((c) => (
              <StoryChapterRow key={c.file} item={c} title={c.title} sub={storyChapterLabel(c)} heard={storyHeard(progress, c)} />
            ))}
          </div>
        </section>
      ))}
    </ExploreProsePage>
  );
}

/** 这一卷该听哪章：停在半路的优先，再是第一个没听过的，都听过就从头 */
function nextInBook(chapters: StoryChapter[], p: StoryProgress): StoryChapter | undefined {
  return chapters.find((c) => storyResumeSec(p, c) > 0) ?? chapters.find((c) => !storyHeard(p, c)) ?? chapters[0];
}
