"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SceneFxController, SceneFxPresetId } from "@/lib/scene-fx/types";
import { createFrameWatch, resolveTvMotion, tvCloudSpeed, TV_SCENE_PIXELS } from "./tv-scene-motion";
import { tvBeacon } from "./tv-audio-player";
import styles from "./TvSceneBackground.module.css";

const MOTION_KEY = "askbible-tv-motion";
/** 先让经文显示、遥控器有反应，再去准备动效 */
const START_DELAY_MS = 1200;

/** 电视页动效开关：默认开；系统要求减少动态效果时默认关；人按过按钮就记住他的选择。 */
export function useTvMotion(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let saved: string | null = null;
    try { saved = localStorage.getItem(MOTION_KEY); } catch { /* 电视可能不给存 */ }
    const reduced = Boolean(query?.matches);
    setOn(resolveTvMotion(saved, reduced));
    if (reduced) tvBeacon({ what: "scene-motion", state: "system-reduced", saved });
  }, []);
  const choose = useCallback((next: boolean) => {
    setOn(next);
    try { localStorage.setItem(MOTION_KEY, next ? "1" : "0"); } catch { /* 存不了就只管这一次 */ }
  }, []);
  return [on, choose];
}

/**
 * 电视页背景：底图永远在，上面盖一层和首页同一套的场景动效（云、水、雨、雾）。
 * 动效是画出来的，不是视频：电视同时只放得了一路媒体，放视频会把音乐挤停（11 月因此改成过静止图）。
 * 画不动就降清晰度，再不行（或电视没有 WebGL）改成慢慢推拉底图，不会停在静止图上。
 */
export function TvSceneBackground({ stillSrc, presetId, motion }: { stillSrc: string; presetId?: string; motion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<SceneFxController | null>(null);
  const watchRef = useRef<ReturnType<typeof createFrameWatch> | null>(null);
  const sceneRef = useRef({ stillSrc, presetId });
  const [ready, setReady] = useState(false);
  /** 这台电视画不了动效 */
  const [failed, setFailed] = useState(false);
  const paint = motion && !failed && Boolean(presetId);
  const drift = motion && !paint;

  useEffect(() => {
    if (!paint) return;
    let live = true;
    let level = 0;
    let controller: SceneFxController | null = null;
    const giveUp = (why: string) => {
      if (!live) return;
      tvBeacon({ what: "scene-motion", state: "drift", why: why.slice(0, 160) });
      setFailed(true);
    };
    const watch = createFrameWatch((fps) => {
      level += 1;
      if (level >= TV_SCENE_PIXELS.length) {
        giveUp(`slow:${fps}`);
        return;
      }
      tvBeacon({ what: "scene-motion", state: "lower", fps });
      controller?.setMaxPixels(TV_SCENE_PIXELS[level]);
    });
    watchRef.current = watch;
    const onVisible = () => watch.reset();
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setTimeout(() => {
      void import("@/lib/scene-fx/engine").then(({ createSceneFxController }) => {
        const canvas = canvasRef.current;
        const scene = sceneRef.current;
        if (!live || !canvas || !scene.presetId) return;
        controller = createSceneFxController(canvas, {
          stillSrc: scene.stillSrc,
          presetId: scene.presetId as SceneFxPresetId,
          cloudSpeed: tvCloudSpeed,
          maxPixels: TV_SCENE_PIXELS[0],
          onFrame: watch.frame,
          onReady: () => {
            if (!live) return;
            setReady(true);
            tvBeacon({ what: "scene-motion", state: "painting", scene: sceneRef.current.presetId });
          },
          onFallback: giveUp,
        });
        controllerRef.current = controller;
      }).catch((e: unknown) => giveUp(String((e as Error | null)?.message ?? e)));
    }, START_DELAY_MS);
    return () => {
      live = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      controller?.destroy();
      controllerRef.current = null;
      watchRef.current = null;
      setReady(false);
    };
  }, [paint]);

  // 换场景：先露出新底图，动效接上了再盖回去
  useEffect(() => {
    sceneRef.current = { stillSrc, presetId };
    if (!presetId || !controllerRef.current) return;
    setReady(false);
    watchRef.current?.reset();
    controllerRef.current.updateScene(stillSrc, presetId as SceneFxPresetId);
  }, [stillSrc, presetId]);

  return (
    <div className={styles.layer} data-tv-motion={drift ? "drift" : paint && ready ? "paint" : "still"} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- 全屏底图，动效没起来时就看它 */}
      <img src={stillSrc} alt="" className={`${styles.layer} ${styles.still} ${drift ? styles.drift : ""}`} />
      {paint ? <canvas ref={canvasRef} className={`${styles.layer} ${styles.canvas} ${ready ? styles.ready : ""}`} /> : null}
    </div>
  );
}
