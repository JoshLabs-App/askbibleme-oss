"use client";

import { useState } from "react";
import Link from "next/link";
import { MUSEUM_ORIGIN } from "@/lib/explore/museum-shelf";
import { scriptureBooks } from "@/lib/bible/scripture-books";
import { storyBookPath, storyChapterLabel, type StoryCatalog, type StoryChapter } from "@/lib/story-bible/story-catalog";
import { STORY_ERAS, storyEraOf, type StoryEra } from "@/lib/story-bible/story-eras";
import { storyHeard, storyResumeTarget, type StoryProgress } from "@/lib/story-bible/story-progress";
import { StoryChapterRow } from "./StoryChapterRow";

const MAX_PICKS = 5;
/** undefined＝还没点过，展开接着听的那一段；空串＝都收起 */
let lastOpen: string | undefined;

type Zh = (s: string) => string;

/** 长卷：整本圣经按先后 11 段，点一段就地展开；还没录的段只留名字 */
export function StoryEraList({ catalog, progress, zh }: { catalog: StoryCatalog; progress: StoryProgress; zh: Zh }) {
  const [open, setOpen] = useState(() => {
    if (lastOpen !== undefined) return lastOpen;
    const { item } = storyResumeTarget(catalog, progress);
    return storyEraOf(item.book, item.chapter)?.id ?? "";
  });
  const toggle = (id: string) => {
    lastOpen = open === id ? "" : id;
    setOpen(lastOpen);
  };

  return (
    <ol className="story-eras">
      {STORY_ERAS.map((era) => (
        <StoryEraItem
          key={era.id}
          era={era}
          chapters={catalog.chapters.filter((c) => storyEraOf(c.book, c.chapter) === era)}
          progress={progress}
          open={open === era.id}
          onToggle={() => toggle(era.id)}
          zh={zh}
        />
      ))}
    </ol>
  );
}

function StoryEraItem(props: { era: StoryEra; chapters: StoryChapter[]; progress: StoryProgress; open: boolean; onToggle: () => void; zh: Zh }) {
  const { era, chapters, progress, zh } = props;
  const total = chapters.length;
  const heard = chapters.filter((c) => storyHeard(progress, c)).length;
  const open = props.open && total > 0;
  const image = `${MUSEUM_ORIGIN}/museum-thumbs/scenes/${era.scene}.webp`;
  const count = !total ? "还没录" : heard ? `听过 ${heard} / ${total} 章` : `${total} 章`;

  return (
    <li className="story-era" data-empty={!total || undefined} data-heard={heard === 0 ? undefined : heard === total ? "all" : "some"}>
      <button type="button" className="story-era-head" disabled={!total} aria-expanded={total ? open : undefined} onClick={props.onToggle}>
        <span className="story-era-text">
          <strong>{zh(era.name)}</strong>
          <span>{zh(total ? `${era.about}，${count}` : count)}</span>
        </span>
        {open || !total ? null : <img src={image} alt="" loading="lazy" decoding="async" />}
      </button>
      {open ? (
        <div className="story-era-body">
          <img src={image} alt="" decoding="async" />
          <div>
            <div className="story-lines">
              {eraPicks(era, chapters).map((c) => (
                <StoryChapterRow
                  key={c.file}
                  item={c}
                  title={c.title}
                  sub={`${bookNameOf(c.book)} ${storyChapterLabel(c)}`}
                  heard={storyHeard(progress, c)}
                />
              ))}
            </div>
            <div className="story-era-books">
              {era.ranges.map(({ book }) => {
                const n = chapters.filter((c) => c.book === book).length;
                return n ? (
                  <Link key={book} href={storyBookPath(book)}>
                    {zh(bookNameOf(book))}
                    <span>{n}</span>
                  </Link>
                ) : null;
              })}
            </div>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function bookNameOf(book: string): string {
  return scriptureBooks.find((b) => b.bookId === book)?.bookName ?? book;
}

/** 先摆选好的那几章，没录够就用这一段已录的补；按书卷章次排 */
function eraPicks(era: StoryEra, chapters: StoryChapter[]): StoryChapter[] {
  const picked = chapters.filter((c) => era.picks.some(([b, n]) => b === c.book && n === c.chapter));
  const rest = chapters.filter((c) => !picked.includes(c));
  const order = (c: StoryChapter) => era.ranges.findIndex((x) => x.book === c.book) * 1000 + c.chapter;
  return [...picked, ...rest].slice(0, MAX_PICKS).sort((a, b) => order(a) - order(b));
}
