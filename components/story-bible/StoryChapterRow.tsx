"use client";

import Link from "next/link";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { useMusicShellPlaybackProgress } from "@/components/music/MusicShellPlaybackContext";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { findStoryChapter, storyScriptPath, useStoryCatalog, type StoryChapter } from "@/lib/story-bible/story-catalog";
import { useStoryPlayer } from "./use-story-player";
import "./story-bible.css";

function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * 一章故事版：左边播放键，中间标题和时长，右边打开文字稿；正在播的这一条多一道进度线。听过的换成对勾。读经页、探索列表、书页、文字稿页共用。
 * 同一章也录了潮语的，行里多一个「潮语」键直接听潮语那一版（一份故事版、两个语言版本）；lang={false} 不出（读经页两版各一行）。
 */
export function StoryChapterRow({ item, title, sub, script = true, heard = false, lang = true, onToggle }: { item: StoryChapter; title: string; sub: string; script?: boolean; heard?: boolean; lang?: boolean; onToggle?: () => void }) {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const { current, playing, toggle } = useStoryPlayer();
  const catalog = useStoryCatalog(lang && !item.teochew);
  const teochew = lang && !item.teochew ? findStoryChapter(catalog, item.book, item.chapter, true) : null;
  const mine = current?.file === item.file;
  const on = mine && playing;
  const teoMine = Boolean(teochew) && current?.file === teochew?.file;
  const teoOn = teoMine && playing;

  return (
    <div className="story-row" data-current={mine || undefined} data-heard={(heard && !mine) || undefined}>
      <button
        type="button"
        className="story-row-main"
        aria-pressed={on}
        aria-label={`${on ? "暂停" : "播放"} ${zh(title)} ${zh(sub)}${heard ? zh("，听过") : ""}`}
        onClick={onToggle ?? (() => toggle(item))}
      >
        <span className="story-row-play" aria-hidden>
          <ShellMaterialIcon name={on ? "pause" : heard && !mine ? "check" : "play-arrow"} size={20} color="currentColor" />
        </span>
        <span className="story-row-text">
          <strong>{zh(title)}</strong>
          <span>{zh(sub)}</span>
        </span>
        {mine ? <StoryRowProgress total={item.sec} /> : teoMine ? <StoryRowProgress total={teochew!.sec} /> : <span className="story-row-time">{clock(item.sec)}</span>}
      </button>
      {teochew ? (
        <button
          type="button"
          className="story-row-lang"
          aria-pressed={teoOn}
          aria-label={`${teoOn ? "暂停" : "播放"} ${zh(title)} ${zh("潮语")}`}
          onClick={() => toggle(teochew)}
        >
          {teoOn ? <ShellMaterialIcon name="pause" size={16} color="currentColor" /> : null}
          {zh("潮语")}
        </button>
      ) : null}
      {script && item.text ? (
        <Link href={storyScriptPath(item)} className="story-row-script" aria-label={`${zh("文字稿")} ${zh(item.title)}`}>
          <ShellMaterialIcon name="subject" size={20} color="currentColor" />
        </Link>
      ) : null}
    </div>
  );
}

function StoryRowProgress({ total }: { total: number }) {
  const { currentSec, durationSec } = useMusicShellPlaybackProgress();
  const dur = durationSec > 0 ? durationSec : total;
  return (
    <>
      <span className="story-row-time">{`${clock(currentSec)} / ${clock(dur)}`}</span>
      <span className="story-row-bar" aria-hidden>
        <span style={{ transform: `scaleX(${Math.min(1, currentSec / dur)})` }} />
      </span>
    </>
  );
}
