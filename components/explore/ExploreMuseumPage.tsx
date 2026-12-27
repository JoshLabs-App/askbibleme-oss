"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { MUSEUM_ORIGIN, museumPageHref } from "@/lib/explore/museum-shelf";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { resolveKandaoEmbedBottomOffsetPx, resolveKandaoEmbedTopOffsetPx } from "@/lib/read/kandao-embed-offsets";
import { requestKandaoMapFocus } from "@/lib/read/kandao-map-focus";
import "./explore-museum.css";

const LOAD_TIMEOUT_MS = 15_000;

type MuseumMessage = {
  type?: string;
  bookId?: string;
  chapter?: number;
  focus?: unknown;
  landmarkId?: string;
  returnOpen?: string;
};

/**
 * 整页博物馆（D-526）：页面就是「看到」的博物馆（不带地图引擎的轻量入口），这边只管底栏避让和跳转。
 * 读经文进本 App 读经页，去地图看进本 App 地图页；返回时落回刚才那一件。
 */
export function ExploreMuseumPage() {
  const router = useRouter();
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [src] = useState(() => {
    if (typeof window === "undefined") return "";
    const q = new URLSearchParams({
      embed: "1",
      theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
      topOffset: String(resolveKandaoEmbedTopOffsetPx()),
      bottomOffset: String(resolveKandaoEmbedBottomOffsetPx(true)),
    });
    const open = new URLSearchParams(window.location.search).get("open");
    if (open) q.set("open", open);
    return `${MUSEUM_ORIGIN}/museum?${q}`;
  });

  useEffect(() => {
    setState("loading");
    const timer = window.setTimeout(() => setState((s) => (s === "loading" ? "failed" : s)), LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [attempt]);

  useEffect(() => {
    const sendOffsets = () =>
      frameRef.current?.contentWindow?.postMessage(
        {
          type: "askbible:bottom-offset",
          topOffset: resolveKandaoEmbedTopOffsetPx(),
          bottomOffset: resolveKandaoEmbedBottomOffsetPx(true),
        },
        MUSEUM_ORIGIN,
      );
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== MUSEUM_ORIGIN || ev.source !== frameRef.current?.contentWindow) return;
      const d = ev.data as MuseumMessage | null;
      if (d?.type === "kandao:museum-ready") {
        setState("ready");
        sendOffsets();
        return;
      }
      if (d?.type === "kandao:museum-exit") {
        router.push("/explore");
        return;
      }
      if (d?.type !== "kandao:open-scripture" && d?.type !== "kandao:open-map") return;
      // 只改这一条历史的网址，不触发换页动画；返回时按它落回刚才那一件
      const query = museumPageHref(typeof d.returnOpen === "string" ? d.returnOpen : undefined).split("?")[1];
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
      if (d.type === "kandao:open-map") {
        requestKandaoMapFocus({ focus: d.focus, landmarkId: d.landmarkId });
        router.push("/panorama");
        return;
      }
      const book = typeof d.bookId === "string" ? d.bookId.trim().toUpperCase() : "";
      const chapter = Math.floor(Number(d.chapter));
      if (/^[1-3A-Z]{3}$/.test(book) && chapter >= 1) router.push(`/read/${book}/${chapter}`);
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("resize", sendOffsets);
    window.addEventListener("askbible:shell.stateChanged", sendOffsets);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("resize", sendOffsets);
      window.removeEventListener("askbible:shell.stateChanged", sendOffsets);
    };
  }, [router]);

  return (
    <div className="explore-museum-page" data-shell-swipe-nav-exclude>
      {state !== "failed" ? <iframe key={attempt} ref={frameRef} src={src} title={zh("圣经博物馆")} allow="fullscreen" /> : null}
      {state !== "ready" ? (
        <div className="explore-museum-status" role="status">
          <p>{zh(state === "loading" ? "正在打开博物馆…" : "博物馆需要联网打开，现在连不上。")}</p>
          {state === "failed" ? (
            <div className="explore-museum-status-actions">
              <button type="button" onClick={() => setAttempt((n) => n + 1)}>
                {zh("重试")}
              </button>
              <Link href="/explore">{zh("返回探索")}</Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
