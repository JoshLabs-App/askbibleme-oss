"use client";

import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { VERSE_TEXT_HIGHLIGHT_PALETTE } from "@/lib/read/read-verse-text-highlights";

function pick(zh: string, en: string, locale: string) {
  if (locale === "en") return en;
  return locale === "zh-TW" ? toZhTwText(zh) : zh;
}

const ICON = {
  copy: "M9 9h10v10H9zM5 15V5h10",
  share: "M12 3v12M7 8l5-5 5 5M5 13v6h14v-6",
  save: "M7 3h10v18l-5-4-5 4z",
  card: "M4 5h16v14H4zM8 10h8M8 14h5",
  brush: "M4 20c3 0 5-2 5-4l9-9-3-3-9 9c-2 0-2 3-2 7z",
  pray: "M12 3v6M9 6h6M6 21v-7a6 6 0 0 1 12 0v7",
};

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

type Props = {
  count: number;
  reference: string;
  bookmarked: boolean;
  currentColor: string | null;
  onCopy: () => void;
  onShare: () => void;
  onToggleBookmark: () => void;
  onPickColor: (hex: string | null) => void;
  onShareCard: () => void;
  onFineBrush: () => void;
  /** 有就显示「祷告」按钮（这几节在祷告库里有祷告时才传） */
  onPray?: () => void;
  onCancel: () => void;
};

/**
 * 选经文底部操作栏（2026-12-13 重做，替换长按弹出的遮罩小窗）：
 * 顶行写「已选 N 节 · 出处」和关闭，下面一排颜色、一排动作；不遮正文，边看边加选。
 */
export function ReadChapterVerseSelectionBar(p: Props) {
  const { locale } = useLocale();
  const actions = [
    { key: "copy", label: pick("复制", "Copy", locale), icon: ICON.copy, onClick: p.onCopy, primary: true },
    { key: "share", label: pick("分享", "Share", locale), icon: ICON.share, onClick: p.onShare },
    {
      key: "save",
      label: p.bookmarked ? pick("已收藏", "Saved", locale) : pick("收藏", "Save", locale),
      icon: ICON.save,
      onClick: p.onToggleBookmark,
      on: p.bookmarked,
    },
    { key: "card", label: pick("书签图", "Card", locale), icon: ICON.card, onClick: p.onShareCard },
    ...(p.onPray ? [{ key: "pray", label: pick("祷告", "Pray", locale), icon: ICON.pray, onClick: p.onPray }] : []),
    ...(p.count === 1
      ? [{ key: "brush", label: pick("逐字涂", "Brush", locale), icon: ICON.brush, onClick: p.onFineBrush }]
      : []),
  ];
  return (
    <div
      className="read-chapter-selection-bar read-chapter-selection-bar--v2"
      role="toolbar"
      aria-label={pick("选中的经文", "Selected verses", locale)}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="read-chapter-selection-head">
        <div className="read-chapter-selection-head-text">
          <p className="read-chapter-selection-bar-title">
            {pick(`已选 ${p.count} 节`, `${p.count} selected`, locale)}
            <span className="read-chapter-selection-ref"> · {p.reference}</span>
          </p>
          <p className="read-chapter-selection-hint">
            {pick("点其他经节可加选，再点一次取消", "Tap other verses to add or remove", locale)}
          </p>
        </div>
        <button
          type="button"
          className="read-chapter-selection-close"
          aria-label={pick("取消选择", "Cancel selection", locale)}
          onClick={p.onCancel}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="read-chapter-selection-colors" role="group" aria-label={pick("上色", "Highlight", locale)}>
        {VERSE_TEXT_HIGHLIGHT_PALETTE.map((hex) => {
          const on = p.currentColor?.toUpperCase() === hex;
          return (
            <button
              key={hex}
              type="button"
              aria-label={hex}
              aria-pressed={on}
              className={`read-chapter-selection-swatch${on ? " read-chapter-selection-swatch--on" : ""}`}
              style={{ backgroundColor: hex }}
              onClick={() => p.onPickColor(on ? null : hex)}
            />
          );
        })}
        {p.currentColor ? (
          <button
            type="button"
            className="read-chapter-selection-swatch-clear"
            onClick={() => p.onPickColor(null)}
          >
            {pick("清除颜色", "Clear", locale)}
          </button>
        ) : null}
      </div>
      <div className="read-chapter-selection-actions">
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            className={[
              "read-chapter-selection-action",
              "primary" in a && a.primary ? "read-chapter-selection-action--primary" : "",
              "on" in a && a.on ? "read-chapter-selection-action--on" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={a.onClick}
          >
            <Icon d={a.icon} />
            <span>{a.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
