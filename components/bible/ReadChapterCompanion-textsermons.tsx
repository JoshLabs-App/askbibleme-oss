"use client";

import { useCallback } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import type { ReactNode } from "react";
import type { CompanionTingdaoTextSermon } from "@/lib/read/companion-modules-prefs";
import { SfDocIcon, SfPlayIcon } from "@/components/bible/ReadChapterCompanion-parts";

type Props = {
  items: CompanionTingdaoTextSermon[];
  total: number;
  /** 有音频讲道时，文字讲道排在后面并加一行小标题 */
  afterAudio: boolean;
  /** 自定义小标题；传 null 不显示（搜索结果用） */
  groupLabel?: string | null;
  /** 本章所在书卷名，没有专讲时用来写「以下是○○的相关讲道」（搜索结果不传） */
  bookName?: string;
  onOpen: (sermon: CompanionTingdaoTextSermon) => void;
  /** 搜索结果用：标题自带高亮 */
  renderTitle?: (sermon: CompanionTingdaoTextSermon) => ReactNode;
  /** 搜索结果用：有声的卡片用播放图标，纯文字用文档图标 */
  isAudio?: (sermon: CompanionTingdaoTextSermon) => boolean;
};

/** 章末「文字讲道」：没有音频的讲道，只有摘要 + 原文链接。点开用听到的文字讲道页（摘要卡 + 原文链接）。 */
export function CompanionTextSermons({ items, total, afterAudio, groupLabel, bookName, onOpen, renderTitle, isAudio }: Props) {
  const { locale } = useLocale();
  const zhText = useCallback((text: string) => (locale === "zh-TW" ? toZhTwText(text) : text), [locale]);
  if (items.length === 0) return null;
  // 本章没有专讲时，后台借的是邻近章或同卷的讲道：必须写明，不能让人以为是讲本章的
  const borrowed = Boolean(bookName) && items.every((x) => x.b === "邻近章节" || x.b === "同卷讲道");
  // 只是讲道里引用到本章（主经文不是本章），同样不是专讲
  const citedOnly = Boolean(bookName) && !afterAudio && items.every((x) => x.b === "引用本章");
  return (
    <div className="read-companion-text-sermons" data-after-audio={afterAudio ? "true" : undefined}>
      {groupLabel === null ? null : (
        <p className="read-companion-sermon-group">
          {groupLabel ??
            (borrowed
              ? locale === "en"
                ? `No sermon on this chapter yet. Related sermons on ${bookName}`
                : zhText(`本章暂无专讲，以下是${bookName}的相关讲道（摘要 + 原文）`)
              : citedOnly
                ? locale === "en"
                  ? "No sermon on this chapter yet. These sermons quote it"
                  : zhText("本章暂无专讲，以下讲道引用了本章（摘要 + 原文）")
                : locale === "en"
                  ? `Text sermons · ${total}`
                  : zhText(`文字讲道 · ${total} 篇（摘要 + 原文）`))}
        </p>
      )}
      <div className="read-companion-sermon-list">
        {items.map((sermon) => {
          const audio = isAudio?.(sermon) ?? false;
          const meta = [sermon.s, sermon.d ? sermon.d.slice(0, 7) : "", sermon.b].filter(Boolean).join(" · ");
          return (
            <div key={sermon.k} className="read-companion-sermon-row">
              <div className="read-companion-sermon-head">
                <button type="button" className="read-companion-sermon-main read-companion-sermon-main-btn" onClick={() => onOpen(sermon)}>
                  <span className="read-companion-sermon-title">{renderTitle ? renderTitle(sermon) : zhText(sermon.t)}</span>
                  {meta ? <span className="read-companion-sermon-meta">{zhText(meta)}</span> : null}
                  {sermon.sm ? <span className="read-companion-sermon-summary">{zhText(sermon.sm)}</span> : null}
                </button>
                <button
                  type="button"
                  className="read-companion-doc-btn"
                  aria-label={audio ? (locale === "en" ? "Audio sermon" : zhText("有声讲道")) : locale === "en" ? "Summary & source" : zhText("摘要与原文")}
                  title={audio ? (locale === "en" ? "Audio sermon" : zhText("有声讲道")) : locale === "en" ? "Summary & source" : zhText("摘要与原文")}
                  onClick={() => onOpen(sermon)}
                >
                  {audio ? <SfPlayIcon /> : <SfDocIcon />}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
