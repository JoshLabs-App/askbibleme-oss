import type { ReactElement } from "react";
import { markFuzzyQueryInVerse } from "@/lib/bible/scripture-fuzzy-search";
import { splitTextByScriptureSearchKeyword } from "@/lib/bible/scripture-search";

type Props = {
  text: string;
  query: string;
  /** 「相近的经文」：直接给出要高亮的 [起, 止) 位置，不再按整词去找。 */
  marks?: Array<[number, number]>;
  highlightClassName?: string;
};

function renderMarks(text: string, marks: Array<[number, number]>, className: string) {
  const out: Array<string | ReactElement> = [];
  let pos = 0;
  for (const [rawStart, rawEnd] of marks) {
    const start = Math.max(pos, Math.min(rawStart, text.length));
    const end = Math.min(rawEnd, text.length);
    if (end <= start) continue;
    if (start > pos) out.push(text.slice(pos, start));
    out.push(
      <mark key={`m-${start}`} className={className}>
        {text.slice(start, end)}
      </mark>,
    );
    pos = end;
  }
  if (pos < text.length) out.push(text.slice(pos));
  return out;
}

/** 搜索结果 / 章页：在经文片段内高亮搜索词 */
export function ScriptureSearchHighlightedText({
  text,
  query,
  marks,
  highlightClassName = "read-scripture-search-hit-keyword",
}: Props) {
  if (marks && marks.length > 0) return renderMarks(text, marks, highlightClassName);
  const keyword = query.trim();
  if (!keyword) return text;
  const parts = splitTextByScriptureSearchKeyword(text, keyword);
  if (!parts.some((part) => part.match)) {
    /** 原词不在这节里（盲搜结果点进来、或查询里有空格）：标出和查询对上的那些字。 */
    const near = markFuzzyQueryInVerse(text, keyword);
    return near.length > 0 ? renderMarks(text, near, highlightClassName) : text;
  }
  return parts.map((part, idx) =>
    part.match ? (
      <mark key={`${part.text}-${idx}`} className={highlightClassName}>
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
}
