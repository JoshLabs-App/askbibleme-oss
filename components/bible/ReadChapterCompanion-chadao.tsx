"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";

type Props = {
  bookId: string;
  chapter: number;
};

/**
 * 宽屏伴读栏「查经」标签的就地完整讲义：选中标签后直接把本章查经内容装进本栏，
 * 不经过提问卡片中转，也不带「查到」App 推广栏；加载 / 掉线 / 重试状态自管，
 * 不锁页面滚动，左右栏可同时读。
 */
export function ReadChapterChadaoDirect({ bookId, chapter }: Props) {
  const { locale } = useLocale();
  const zhText = useCallback(
    (text: string) => (locale === "zh-TW" ? toZhTwText(text) : text),
    [locale],
  );
  const [frameState, setFrameState] = useState<"loading" | "ready" | "offline">("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scroller = wrapRef.current?.closest(".read-wide-sidebar-scroll");
    if (scroller) scroller.scrollTop = 0;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setFrameState("offline");
    } else {
      setFrameState("loading");
    }
    const timeoutId = window.setTimeout(() => {
      setFrameState((prev) => (prev === "loading" ? "offline" : prev));
    }, 14000);
    const onOnline = () => {
      setFrameState((prev) => {
        if (prev === "offline") {
          setReloadKey((k) => k + 1);
          return "loading";
        }
        return prev;
      });
    };
    window.addEventListener("online", onOnline);
    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener("online", onOnline);
    };
  }, [bookId, chapter, reloadKey]);

  const refParam = `${bookId}.${chapter}`;
  const embedUrl = `https://cd.askbible.me/app/#/${encodeURIComponent(bookId)}/${chapter}?tab=study&from=askbible&ref=${encodeURIComponent(refParam)}`;
  const title = locale === "en" ? "Chadao Bible Study" : zhText("查到 · 小组查经");

  return (
    <div
      ref={wrapRef}
      className="read-kandao-sheet read-kandao-sheet--inline"
      role="region"
      aria-label={title}
      data-companion-sheet="chadao"
      data-chadao-direct="1"
    >
      <div className="read-kandao-sheet-stage">
        {frameState !== "offline" ? (
          <iframe
            key={`chadao-direct-${bookId}-${chapter}-${reloadKey}`}
            src={embedUrl}
            title={title}
            className="read-kandao-sheet-iframe"
            allow="fullscreen; autoplay"
            onLoad={() => setFrameState("ready")}
          />
        ) : null}
        {frameState === "loading" ? (
          <div className="read-kandao-sheet-state" role="status">
            <p className="read-kandao-sheet-state-title">
              {locale === "en" ? "Loading Chadao study guide…" : zhText("正在载入查到完整讲义…")}
            </p>
          </div>
        ) : null}
        {frameState === "offline" ? (
          <div className="read-kandao-sheet-state" role="status">
            <p className="read-kandao-sheet-state-title">
              {locale === "en"
                ? "Full study guide requires an internet connection"
                : zhText("完整查经讲义需联网加载")}
            </p>
            <p className="read-kandao-sheet-state-desc">
              {locale === "en"
                ? "Scripture remains available offline. Retry once connected."
                : zhText("经文仍可离线安静阅读，联网后可随时重试。")}
            </p>
            <button
              type="button"
              className="read-companion-foot-link read-companion-foot-btn"
              onClick={() => {
                setFrameState("loading");
                setReloadKey((k) => k + 1);
              }}
            >
              <span>{locale === "en" ? "Retry" : zhText("重试加载")}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
