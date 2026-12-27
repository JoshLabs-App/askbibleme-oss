"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import canon from "@/data/bible/scripture_canon_catalog.json";
import { scriptureBooks } from "@/lib/bible/scripture-books";
import { storyBookPath, type StoryBookGroup } from "@/lib/story-bible/story-catalog";
import { storyHeard, type StoryProgress } from "@/lib/story-bible/story-progress";

/** 书架：66 卷按正典分类摆开，书脊越宽章数越多，暗下去的一截是听过的；没录的只留虚框 */
export function StoryBookcase({ groups, progress, zh }: { groups: StoryBookGroup[]; progress: StoryProgress; zh: (s: string) => string }) {
  const byBook = new Map(groups.map((g) => [g.book, g]));
  return (
    <div className="story-case">
      {canon.sections.map((sec) => (
        <section key={sec.sectionId} style={{ "--story-spine": `var(--ab-c-${sec.sectionId})` } as CSSProperties}>
          <h2>{zh(sec.title)}</h2>
          <div className="story-shelf">
            {sec.bookIds.map((id) => {
              const book = scriptureBooks.find((b) => b.bookId === id)!;
              const group = byBook.get(id);
              const heard = group?.chapters.filter((c) => storyHeard(progress, c)).length ?? 0;
              const style = { "--story-spine-w": (1.9 + Math.sqrt(book.chapters) * 0.17).toFixed(2) } as CSSProperties;
              const name = zh(book.bookName);
              if (!group)
                return (
                  <span key={id} className="story-spine" data-empty style={style} role="img" aria-label={zh(`${book.bookName}，还没录`)}>
                    <span>{name}</span>
                  </span>
                );
              return (
                <Link
                  key={id}
                  href={storyBookPath(id)}
                  className="story-spine"
                  style={style}
                  aria-label={zh(`${book.bookName}，已录 ${group.chapters.length} 章${heard ? `，听过 ${heard} 章` : ""}`)}
                >
                  <i style={{ height: `${(heard / book.chapters) * 100}%` }} />
                  <span>{name}</span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
