"use client";

import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { scriptureBooks } from "@/lib/bible/scripture-books";
import { findStoryChapter, storyChapterLabel, type StoryCatalog } from "@/lib/story-bible/story-catalog";
import { storyResumeSec, storyResumeTarget, type StoryProgress } from "@/lib/story-bible/story-progress";
import { useStoryPlayer } from "./use-story-player";

/** 页顶那张深色卡：正在播就是这一章，没在播就是上次停下的地方，第一次来从第一章开始 */
export function StoryResumeCard({ catalog, progress, zh }: { catalog: StoryCatalog; progress: StoryProgress; zh: (s: string) => string }) {
  const { current, playing, toggle } = useStoryPlayer();
  const target = storyResumeTarget(catalog, progress);
  const loaded = current ? findStoryChapter(catalog, current.book, current.chapter, current.teochew) : null;
  const item = loaded ?? target.item;
  const on = Boolean(loaded) && playing;
  const bookName = scriptureBooks.find((b) => b.bookId === item.book)?.bookName ?? item.book;
  const label = on ? "正在听" : loaded || target.started ? "接着听" : "从这里开始";
  const ratio = Math.min(1, storyResumeSec(progress, item) / item.sec);

  return (
    <button
      type="button"
      className="story-resume"
      aria-pressed={on}
      aria-label={zh(`${on ? "暂停" : label} ${item.title} ${bookName} ${storyChapterLabel(item)}`)}
      onClick={() => toggle(item)}
    >
      <span className="story-resume-play" aria-hidden>
        <ShellMaterialIcon name={on ? "pause" : "play-arrow"} size={26} color="currentColor" />
      </span>
      <span className="story-resume-text">
        <span>{zh(`${label}，${bookName} ${storyChapterLabel(item)}${item.teochew ? "（潮语）" : ""}`)}</span>
        <strong>{zh(item.title)}</strong>
        {ratio > 0 ? (
          <span className="story-resume-bar" aria-hidden>
            <span style={{ transform: `scaleX(${ratio})` }} />
          </span>
        ) : null}
      </span>
    </button>
  );
}
