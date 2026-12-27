"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReadScripturePlaybackDock } from "@/components/bible/ReadScripturePlaybackDock";
import { ScriptureDockSettingsButton } from "@/components/bible/ScriptureDockSettingsPanel";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useMusicShellPlayback, useMusicShellPlaybackProgress } from "@/components/music/MusicShellPlaybackContext";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { scriptureBooks } from "@/lib/bible/scripture-books";
import { findStoryChapter, storyScriptPath, storyVersionName, useStoryCatalog } from "@/lib/story-bible/story-catalog";
import { useStoryPlayer } from "./use-story-player";
import "./story-bible.css";

/** 播故事版时，统一播放坞换上这一组内容（坞还是那一个，D-309） */
export function StoryAudioDock() {
  const router = useRouter();
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const catalog = useStoryCatalog(true);
  const { current, playing, toggle, step, close } = useStoryPlayer();
  const { seekRatio } = useMusicShellPlayback();
  const { currentSec, durationSec } = useMusicShellPlaybackProgress();
  if (!current) return null;
  const item = findStoryChapter(catalog, current.book, current.chapter, current.teochew);
  const bookName = scriptureBooks.find((b) => b.bookId === current.book)?.bookName ?? current.book;
  const playItem = item ?? { book: current.book, chapter: current.chapter, title: "", sec: 0, file: current.file, teochew: current.teochew };

  return (
    <ReadScripturePlaybackDock
      playing={playing}
      currentSec={currentSec}
      durationSec={durationSec || (item?.sec ?? 0)}
      seekRatio={seekRatio}
      onTogglePlay={() => toggle(playItem)}
      onPrev={() => step(-1)}
      onNext={() => step(1)}
      onOpenCatalog={() => router.push("/explore/story")}
      header={
        <div className="story-dock-head">
          <p>{zh(`${storyVersionName(current)} · ${bookName} ${current.chapter}${item ? ` · ${item.title}` : ""}`)}</p>
          {item?.text ? (
            <Link href={storyScriptPath(item)} aria-label={zh("文字稿")}>
              <ShellMaterialIcon name="subject" size={18} color="currentColor" />
            </Link>
          ) : null}
          <button type="button" aria-label={zh("收起故事版")} onClick={close}>
            <ShellMaterialIcon name="close" size={16} color="currentColor" />
          </button>
        </div>
      }
      trailing={<ScriptureDockSettingsButton />}
    />
  );
}
