"use client";

import { renderSfVectorGlyph } from "@/components/shell/sf-vector-glyphs";

type Props = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  clearLabel: string;
  onEnter?: () => void;
  onFocus?: () => void;
  /** 输入框左侧显示放大镜 */
  showSearchIcon?: boolean;
  autoFocus?: boolean;
};

/** 搜索框：经文搜索页与探索页的讲道入口共用同一个（令牌色、清除钮、可选放大镜）。 */
export function ScriptureSearchField({
  value,
  onChange,
  placeholder,
  clearLabel,
  onEnter,
  onFocus,
  showSearchIcon = false,
  autoFocus = false,
}: Props) {
  return (
    <label className="read-scripture-search-field relative">
      <span className="sr-only">{placeholder}</span>
      {showSearchIcon ? (
        <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ab-umber-500">
          {renderSfVectorGlyph("search", 18)}
        </span>
      ) : null}
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        placeholder={placeholder}
        className="read-scripture-search-input pr-9"
        style={showSearchIcon ? { paddingLeft: "2.6rem" } : undefined}
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
      />
      {value ? (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={() => onChange("")}
          className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border-0 bg-black/10 text-xs text-ab-umber-500 dark:bg-white/10 dark:text-[var(--ab-c-cream-200)]"
        >
          {renderSfVectorGlyph("close", 13)}
        </button>
      ) : null}
    </label>
  );
}
