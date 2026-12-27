"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale } from "@/components/i18n/LocaleProvider";
import {
  latestReleaseNote,
  markReleaseNoteSeen,
  shouldShowReleaseNudge,
} from "@/lib/explore/release-notes";
import "./release-notes-nudge.css";

const SHOW_DELAY_MS = 2_500;
const AUTO_HIDE_MS = 9_000;
/** 这些页面不提示：探索页本身就有更新说明；欢迎 / 大屏模式不打扰 */
const SKIP_PATH_RE = /^\/(explore|welcome|tv|tvscreen)(\/|$)/;

/**
 * 新版轻提示（JOSHUA 2026-12-13「有更新时打开有一个提示，不打扰，又知道软件在更新」）：
 * 最新一条更新说明比本机看过的新时，打开 App 后顶部浮出一条小胶囊，几秒后自己收起；
 * 点「看看」去探索页底部的更新说明，点 × 关掉。每条更新只提示一次，不弹窗、不挡操作。
 */
export function ReleaseNotesNudge() {
  const { locale } = useLocale();
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "shown" | "leaving">("idle");
  const hideTimer = useRef<number | null>(null);
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (SKIP_PATH_RE.test(pathRef.current)) {
        // 已经在探索页：底部更新说明会在看到时记成已看过
        return;
      }
      if (!shouldShowReleaseNudge()) return;
      markReleaseNoteSeen();
      setPhase("shown");
    }, SHOW_DELAY_MS);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (phase !== "shown") return;
    hideTimer.current = window.setTimeout(() => setPhase("leaving"), AUTO_HIDE_MS);
    return () => {
      if (hideTimer.current != null) window.clearTimeout(hideTimer.current);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const t = window.setTimeout(() => setPhase("idle"), 320);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (phase === "idle") return null;
  const note = latestReleaseNote(locale);
  if (!note) return null;

  const label = locale === "en" ? "Updated" : locale === "zh-TW" ? "有更新" : "有更新";
  const open = locale === "en" ? "See" : "看看";
  const close = locale === "en" ? "Dismiss" : "关闭";

  const pauseAutoHide = () => {
    if (hideTimer.current != null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  return (
    <div
      className={`release-notes-nudge${phase === "leaving" ? " is-leaving" : ""}`}
      role="status"
      aria-live="polite"
      onPointerDown={pauseAutoHide}
    >
      <button
        type="button"
        className="release-notes-nudge__main"
        onClick={() => {
          setPhase("leaving");
          router.push("/explore#updates");
        }}
      >
        <span aria-hidden className="release-notes-nudge__dot" />
        <span className="release-notes-nudge__text">
          <span className="release-notes-nudge__label">{label}</span>
          <span className="release-notes-nudge__title">{note.title}</span>
        </span>
        <span className="release-notes-nudge__open">{open} ›</span>
      </button>
      <button
        type="button"
        className="release-notes-nudge__close"
        aria-label={close}
        onClick={() => setPhase("leaving")}
      >
        ×
      </button>
    </div>
  );
}
