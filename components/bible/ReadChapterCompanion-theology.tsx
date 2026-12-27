"use client";

import { useEffect, useState } from "react";
import {
  SermonPlaybackBar,
  SfChevronVerticalIcon,
  SfExpandIcon,
  SfPauseIcon,
  SfPlayIcon,
} from "@/components/bible/ReadChapterCompanion-parts";
import type { CompanionSermonPlayer } from "@/components/bible/use-companion-sermon-player";
import {
  chapterSpanZh,
  loadTheologyBook,
  theologyAsSermon,
  theologyLessonsFor,
  type TheologyLesson,
} from "@/lib/read/theology-courses";
import "@/components/bible/ReadChapterCompanion-theology.css";

type Props = {
  bookId: string;
  chapter: number;
  locale: string;
  zhText: (text: string) => string;
  player: CompanionSermonPlayer;
  onOpenLesson: (lesson: TheologyLesson) => void;
};

/** 伴读「神学课」：正在讲这一章的课，能播讲解、看要点、打开整课。只有管理员会加载到这个文件（见 ReadChapterCompanionModules）。 */
export default function CompanionTheologyCard({ bookId, chapter, locale, zhText, player, onOpenLesson }: Props) {
  const [lessons, setLessons] = useState<TheologyLesson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    setFailed(false);
    setOpenKey(null);
    loadTheologyBook(bookId).then(
      (b) => {
        if (!off) setLessons(theologyLessonsFor(b, chapter));
      },
      () => {
        if (!off) setFailed(true);
      },
    );
    return () => {
      off = true;
    };
  }, [bookId, chapter]);

  return (
    <div className="read-companion-card" data-companion-module="theology">
      <p className="read-companion-theology-head">{zhText("神学课 · 讲到这一章的课")}</p>
      {failed ? <p className="read-companion-sermon-meta">{zhText("没有取到课程，请联网后再打开这一章。")}</p> : null}
      {lessons?.length === 0 ? <p className="read-companion-sermon-meta">{zhText("这一章还没有专讲的课。")}</p> : null}
      <div className="read-companion-sermon-list">
        {lessons?.map((l) => {
          const current = player.isCurrent(l.audio);
          const playingNow = current && player.playing;
          const open = openKey === l.key;
          const play = () => player.toggle(theologyAsSermon(l));
          return (
            <div key={l.key} className="read-companion-sermon-row" data-current={current ? "true" : undefined}>
              <div className="read-companion-sermon-head">
                <button
                  type="button"
                  className="read-companion-play-btn"
                  data-playing={playingNow ? "true" : "false"}
                  aria-label={zhText(playingNow ? `暂停：${l.title}` : `播放讲解：${l.title}`)}
                  onClick={play}
                >
                  {playingNow ? <SfPauseIcon /> : <SfPlayIcon />}
                </button>
                <button type="button" className="read-companion-sermon-main read-companion-sermon-main-btn" onClick={play}>
                  <span className="read-companion-sermon-title">{zhText(l.title)}</span>
                  <span className="read-companion-sermon-meta">
                    {zhText(`${l.course} · 第 ${l.n} 课 · ${l.speaker} · 约 ${l.minutes} 分钟`)}
                  </span>
                  {l.chapters.length > 1 ? (
                    <span className="read-companion-sermon-meta">{zhText(`这一课讲${chapterSpanZh(l.chapters)}`)}</span>
                  ) : null}
                  <span className="read-companion-sermon-summary">{zhText(l.summary)}</span>
                </button>
              </div>
              {l.contested?.map((c) => (
                <p key={c.topic} className="read-companion-theology-contested">
                  <b>{zhText(`争议 · ${c.stance}`)}</b>
                  {zhText(`${c.topic}：${c.note}`)}
                </p>
              ))}
              {current ? (
                <SermonPlaybackBar
                  playing={player.playing}
                  rate={player.rate}
                  locale={locale}
                  onToggle={play}
                  onSeekRatio={player.seekRatio}
                  onSkip={player.skip}
                  onCycleRate={player.cycleRate}
                />
              ) : null}
              {open ? (
                <ol className="read-companion-theology-points">
                  {l.points.map((p) => (
                    <li key={p.title}>
                      <b>{zhText(p.title)}</b>
                      <span>{zhText(p.body)}</span>
                    </li>
                  ))}
                </ol>
              ) : null}
              <div className="read-companion-card-foot">
                <button
                  type="button"
                  className="read-companion-expand-btn"
                  aria-expanded={open}
                  onClick={() => setOpenKey(open ? null : l.key)}
                >
                  <span>{zhText(open ? "收起要点" : `看 ${l.points.length} 个要点`)}</span>
                  <SfChevronVerticalIcon up={open} />
                </button>
                <button type="button" className="read-companion-foot-link read-companion-foot-btn" onClick={() => onOpenLesson(l)}>
                  <span>{zhText("打开整课")}</span>
                  <SfExpandIcon />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
