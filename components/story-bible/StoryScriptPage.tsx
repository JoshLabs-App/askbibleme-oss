"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExploreProsePage } from "@/components/explore/ExploreProsePage";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useMusicShellPlayback, useMusicShellPlaybackProgress } from "@/components/music/MusicShellPlaybackContext";
import { scriptureBooks } from "@/lib/bible/scripture-books";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import {
  fetchStoryScript,
  findStoryChapter,
  storyLangName,
  storyParagraphAt,
  storyScriptPath,
  useStoryCatalog,
  type StoryScript,
} from "@/lib/story-bible/story-catalog";
import { StoryChapterRow } from "./StoryChapterRow";
import { useStoryPlayer } from "./use-story-player";
import "./story-bible.css";

/** 一章故事版的文字稿（D-528）：和录音逐字一样；正在播这一章时标出念到哪段，点一段从那里听 */
export function StoryScriptPage({ bookId, chapter, teochew = false }: { bookId: string; chapter: number; teochew?: boolean }) {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const catalog = useStoryCatalog(true);
  const item = findStoryChapter(catalog, bookId, chapter, teochew);
  const [script, setScript] = useState<StoryScript | null>(null);
  const [failed, setFailed] = useState(false);
  const text = item?.text;
  useEffect(() => {
    if (!text) return;
    let alive = true;
    fetchStoryScript(text).then(
      (s) => alive && (setScript(s), setFailed(false)),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [text]);

  const bookName = scriptureBooks.find((b) => b.bookId === bookId)?.bookName ?? bookId;
  const unit = bookId === "PSA" ? "篇" : "章";
  const prev = findStoryChapter(catalog, bookId, chapter - 1, teochew);
  const next = findStoryChapter(catalog, bookId, chapter + 1, teochew);
  // 同一章两种语言：都录了就在顶上切换
  const langs = [findStoryChapter(catalog, bookId, chapter), findStoryChapter(catalog, bookId, chapter, true)].filter((x) => x !== null);

  return (
    <ExploreProsePage>
      <header className="explore-prose-header text-center">
        <h1 className="explore-prose-title">{zh(item?.title ?? "故事版圣经")}</h1>
        <p className="explore-prose-subtitle">{zh(`${bookName} 第 ${chapter} ${unit} · 故事版文字稿`)}</p>
      </header>
      {langs.length > 1 ? (
        <nav className="story-lang-switch" aria-label={zh("语言")}>
          {langs.map((c) => (
            <Link key={c.file} href={storyScriptPath(c)} replace aria-current={Boolean(c.teochew) === teochew ? "page" : undefined}>
              {zh(storyLangName(c))}
            </Link>
          ))}
        </nav>
      ) : null}
      {item ? (
        <div className="story-book-list story-script-play">
          <StoryChapterRow item={item} title="听这一章" sub={teochew ? "潮语，附普通话对照" : "边听边看"} script={false} />
        </div>
      ) : null}
      {script && item ? (
        <StoryScriptBody script={script} file={item.file} zh={zh} />
      ) : (
        <p className="story-empty" role="status">
          {zh(failed ? "文字稿没有取到，请连上网再打开。" : catalog && !text ? "这一章还没有文字稿。" : "正在取文字稿。")}
        </p>
      )}
      <nav className="story-script-foot" aria-label={zh("其他章")}>
        {prev ? <Link href={storyScriptPath(prev)}>{zh(`上一${unit}：${prev.title}`)}</Link> : null}
        <Link href={`/read/${bookId}/${chapter}`}>{zh(`读${bookName}第 ${chapter} ${unit}`)}</Link>
        {next ? <Link href={storyScriptPath(next)}>{zh(`下一${unit}：${next.title}`)}</Link> : null}
      </nav>
    </ExploreProsePage>
  );
}

function StoryScriptBody({ script, file, zh }: { script: StoryScript; file: string; zh: (s: string) => string }) {
  const { current } = useStoryPlayer();
  const { seekRatio } = useMusicShellPlayback();
  const { currentSec, durationSec } = useMusicShellPlaybackProgress();
  const following = current?.file === file && durationSec > 0;
  const now = following ? storyParagraphAt(script, currentSec) : -1;

  const seek = (sec: number) => {
    if (!following || window.getSelection()?.toString()) return;
    seekRatio(sec / durationSec);
  };

  return (
    <article className="story-script" data-following={following || undefined}>
      {script.parts.map((part, i) => (
        <section key={i} data-bible={part.bible || undefined}>
          {part.h ? <h2>{zh(part.h)}</h2> : null}
          {part.p.map(([sec, line, mandarin]) => (
            <p key={sec} data-now={sec === now || undefined} onClick={() => seek(sec)}>
              {zh(line)}
              {mandarin ? <span className="story-script-zh">{zh(mandarin)}</span> : null}
            </p>
          ))}
        </section>
      ))}
    </article>
  );
}
