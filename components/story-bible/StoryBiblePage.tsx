"use client";

import { useState } from "react";
import { ExploreProsePage } from "@/components/explore/ExploreProsePage";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { groupStoryByBook, useStoryCatalog } from "@/lib/story-bible/story-catalog";
import { useStoryProgress } from "@/lib/story-bible/story-progress";
import { StoryBookcase } from "./StoryBookcase";
import { StoryEraList } from "./StoryEraList";
import { StoryResumeCard } from "./StoryResumeCard";
import "./story-bible.css";
import "./story-browse.css";

type View = "era" | "book";
const VIEWS: [View, string][] = [
  ["era", "按故事"],
  ["book", "按书卷"],
];
/** 进了某一卷再退回来，还是刚才那个看法 */
let lastView: View = "era";

/** 探索 →「故事版圣经」（D-533）：上面接着听，下面按故事先后（长卷）或按书卷（书架）找 */
export function StoryBiblePage() {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const catalog = useStoryCatalog(true);
  const progress = useStoryProgress();
  const [view, setView] = useState<View>(lastView);

  return (
    <ExploreProsePage className="story-page">
      <header className="story-page-head">
        <h1>{zh("故事版圣经")}</h1>
        <p>{zh("像听人讲故事一样，一章一章听圣经")}</p>
      </header>
      {catalog ? (
        <>
          <StoryResumeCard catalog={catalog} progress={progress} zh={zh} />
          <div className="story-views" role="group" aria-label={zh("怎么找")}>
            {VIEWS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => {
                  lastView = id;
                  setView(id);
                }}
              >
                {zh(label)}
              </button>
            ))}
          </div>
          {view === "era" ? (
            <StoryEraList catalog={catalog} progress={progress} zh={zh} />
          ) : (
            <StoryBookcase groups={groupStoryByBook(catalog)} progress={progress} zh={zh} />
          )}
        </>
      ) : (
        <p className="story-empty" role="status">
          {zh("正在取目录，需要联网。")}
        </p>
      )}
    </ExploreProsePage>
  );
}
