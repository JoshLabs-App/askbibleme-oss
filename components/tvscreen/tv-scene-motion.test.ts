import { describe, expect, it } from "vitest";
import natureSettings from "@/data/nature-settings.json";
import { getSceneFxPreset } from "@/lib/scene-fx";
import { createFrameWatch, resolveTvMotion, tvCloudSpeed, TV_LAKE_CLOUD_SPEED } from "./tv-scene-motion";
import { toTvScenes } from "./tv-scenes";

/** 按给定帧率喂 seconds 秒，返回结束时间 */
function feed(watch: ReturnType<typeof createFrameWatch>, from: number, fps: number, seconds: number) {
  let t = from;
  for (const end = from + seconds * 1000; t < end; t += 1000 / fps) watch.frame(t);
  return t;
}

describe("电视背景动效", () => {
  it("每个场景都有动效可画，底图和首页是同一张", () => {
    const scenes = toTvScenes(natureSettings);
    expect(scenes.length).toBe(natureSettings.videos.length);
    scenes.forEach((s, i) => {
      expect(getSceneFxPreset(s.fxPresetId ?? "")).toBeTruthy();
      expect(s.posterSrc).toBe(natureSettings.videos[i].stillSrc);
    });
  });

  it("没有配套底图的场景不画动效（改用推拉），底图退回视频首帧", () => {
    const [s] = toTvScenes({ videos: [{ id: "a", previewFrameSrc: "/p.jpg", fxPresetId: "snow-lake" }] });
    expect(s.posterSrc).toBe("/p.jpg");
    expect(s.fxPresetId).toBe(undefined);
  });

  it("跟得上（15 / 20 帧）不降档", () => {
    for (const fps of [15, 20]) {
      let slow = 0;
      feed(createFrameWatch(() => { slow += 1; }), 0, fps, 60);
      expect(slow).toBe(0);
    }
  });

  it("一直画不动：约 8 秒内报慢，重新量之后还慢就再报", () => {
    const at: number[] = [];
    let now = 0;
    const watch = createFrameWatch(() => { at.push(now); });
    for (; now < 20000; now += 200) watch.frame(now);
    expect(at.length).toBe(2);
    expect(at[0] <= 8000).toBe(true);
  });

  it("只卡一下不算慢", () => {
    let slow = 0;
    const watch = createFrameWatch(() => { slow += 1; });
    let t = feed(watch, 0, 20, 5);
    t = feed(watch, t + 2500, 20, 10);
    feed(watch, t + 2500, 20, 10);
    expect(slow).toBe(0);
  });

  it("已经稳定跑了半分多钟，后面再慢（电视弹菜单）也不降", () => {
    let slow = 0;
    const watch = createFrameWatch(() => { slow += 1; });
    const t = feed(watch, 0, 20, 40);
    feed(watch, t, 5, 30);
    expect(slow).toBe(0);
    watch.reset();
    feed(watch, t + 30000, 5, 10);
    expect(slow).toBe(1);
  });

  it("电视湖景云流降到十分之一，其余场景原速", () => {
    expect(TV_LAKE_CLOUD_SPEED).toBe(0.1);
    expect(tvCloudSpeed("snow-lake")).toBe(0.1);
    expect(tvCloudSpeed("dusk-lake")).toBe(0.1);
    expect(tvCloudSpeed("cloud-sea")).toBe(1);
    expect(tvCloudSpeed("rain-night")).toBe(1);
  });

  it("人按过开关就听人的，没按过才看系统要不要减少动态", () => {
    expect(resolveTvMotion(null, false)).toBe(true);
    expect(resolveTvMotion(null, true)).toBe(false);
    expect(resolveTvMotion("1", true)).toBe(true);
    expect(resolveTvMotion("0", false)).toBe(false);
  });
});
