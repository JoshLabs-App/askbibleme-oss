"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CompanionSheetPanel } from "@/components/bible/ReadChapterCompanionSheet";
import { groupPointsBySource, type TheologyHint, type TheologyPoint, type TheologySource } from "@/lib/read/theology-hints";
import "@/components/bible/ReadTheologyNotes.css";

type Text = (s: string) => string;

type Props = {
  hints: readonly TheologyHint[];
  points: readonly TheologyPoint[];
  sources: Record<string, TheologySource>;
  zh: Text;
};

const sourceLabel = (s: TheologySource) => `《${s.course}》第 ${s.n} 课`;

/** 神学课融进读经（D-582）：读到用得着的地方给一条「读法」，章末给几句「本章要点」。只有管理员会加载到这个文件。 */
export default function ReadTheologyNotes({ hints, points, sources, zh }: Props) {
  const [lesson, setLesson] = useState<TheologySource | null>(null);
  return (
    <>
      {hints.map((h) => (
        <aside key={`${h.c}:${h.v}`} className="read-theo-hint" data-theology-hint={`${h.c}:${h.v}`} aria-label={zh("读法提示")}>
          <p className="read-theo-label">
            {zh("读法")} · {zh(h.step)}
            <b>{zh(h.skill)}</b>
          </p>
          <p className="read-theo-text">{zh(h.text)}</p>
          <p className="read-theo-foot">
            {h.refs?.map((r) => (
              <Link key={r.label} href={`/read/${r.b}/${r.c}?verse=${r.v}`} className="read-theo-link">
                {zh(`读${r.label}`)} ›
              </Link>
            ))}
            <button type="button" className="read-theo-link read-theo-link--quiet" onClick={() => setLesson(sources[h.src]!)}>
              {zh(`出自${sourceLabel(sources[h.src]!)}`)} ›
            </button>
          </p>
        </aside>
      ))}
      {points.length ? (
        <section className="read-theo-points" data-theology-points="" aria-label={zh("神学课讲这一章")}>
          <h2 className="read-theo-points-title">{zh("神学课讲这一章")}</h2>
          {groupPointsBySource(points).map((g) => (
            <div key={g.src} className="read-theo-group">
              <ul>
                {g.points.map((p) => (
                  <li key={p.text}>
                    {zh(p.text)}
                    {p.contested ? (
                      <span className="read-theo-contested">
                        <b>{zh(`争议 · ${p.contested.topic}`)}</b>
                        {zh(p.contested.note)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <button type="button" className="read-theo-link read-theo-link--quiet" onClick={() => setLesson(sources[g.src]!)}>
                {zh(`${sourceLabel(sources[g.src]!)} ${sources[g.src]!.title}`)} ›
              </button>
            </div>
          ))}
        </section>
      ) : null}
      {lesson ? <LessonSheet lesson={lesson} zh={zh} onClose={() => setLesson(null)} /> : null}
    </>
  );
}

/** 整课用伴读那一块内嵌浮层打开，不离开读经页 */
function LessonSheet({ lesson, zh, onClose }: { lesson: TheologySource; zh: Text; onClose: () => void }) {
  const [frameState, setFrameState] = useState<"loading" | "ready" | "offline">(
    typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "loading",
  );
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);
  useEffect(() => {
    if (frameState !== "loading") return;
    const id = window.setTimeout(() => setFrameState((s) => (s === "loading" ? "offline" : s)), 14000);
    return () => window.clearTimeout(id);
  }, [frameState, reloadKey]);
  return createPortal(
    <div
      className="read-kandao-sheet-scrim"
      role="presentation"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <CompanionSheetPanel
        sheet={{
          module: "theology",
          key: lesson.page,
          brand: zh(`神学课 · ${lesson.course}`),
          subtitle: zh(`第 ${lesson.n} 课 ${lesson.title}`),
          iframeUrl: lesson.page,
          iframeTitle: zh(`神学课：${lesson.title}`),
          loadingText: zh("正在载入整课…"),
          offlineTitle: zh("整课需联网加载"),
          offlineDesc: zh("请检查网络后重试。"),
        }}
        inline={false}
        frameState={frameState}
        reloadKey={reloadKey}
        onClose={onClose}
        onFrameLoad={() => setFrameState("ready")}
        onRetry={() => {
          setReloadKey((k) => k + 1);
          setFrameState("loading");
        }}
        onBeforeOpenApp={() => {}}
      />
    </div>,
    document.body,
  );
}
