/** 电视背景动效的画质档位，从高到低；最低一档还跟不上，就改用只推拉图片的轻动效。 */
export const TV_SCENE_PIXELS = [1280 * 720, 960 * 540] as const;

const SETTLE_MS = 1500;
const WINDOW_MS = 3000;
const MIN_FPS = 12;
const SLOW_WINDOWS = 2;
const GOOD_WINDOWS = 10;

/**
 * 看电视画不画得动：每画一帧喂一次时间。
 * 开头 1.5 秒（编译、传图）不算；每 3 秒量一次帧率，连续两次不到 12 帧才算慢，一次卡顿不算。
 * 连续 10 次都跟得上就不再量，免得以后电视弹个菜单也被当成画不动。
 */
export function createFrameWatch(onSlow: (fps: number) => void) {
  let begin = -1;
  let windowAt = -1;
  let frames = 0;
  let slow = 0;
  let good = 0;

  const reset = () => {
    begin = -1;
    windowAt = -1;
    frames = 0;
    slow = 0;
    good = 0;
  };

  return {
    /** 换场景 / 换档 / 从后台回来：重新量 */
    reset,
    frame(now: number) {
      if (good >= GOOD_WINDOWS) return;
      if (begin < 0) begin = now;
      if (now - begin < SETTLE_MS) return;
      if (windowAt < 0) {
        windowAt = now;
        frames = 0;
        return;
      }
      frames += 1;
      const span = now - windowAt;
      if (span < WINDOW_MS) return;
      const fps = (frames * 1000) / span;
      windowAt = now;
      frames = 0;
      if (fps >= MIN_FPS) {
        slow = 0;
        good += 1;
        return;
      }
      good = 0;
      slow += 1;
      if (slow < SLOW_WINDOWS) return;
      reset();
      onSlow(Math.round(fps * 10) / 10);
    },
  };
}

/** 电视湖景（雪山湖 / 暮湖）云流倍率：大屏上原速太快，降到十分之一，盯着看才微微动（JOSHUA 2026-12-27「云太快了，可以非常慢」）。只慢云，水面、飞鸟不变；首页不传此倍率，保持原速。 */
export const TV_LAKE_CLOUD_SPEED = 0.1;

export function tvCloudSpeed(presetId: string): number {
  return presetId === "snow-lake" || presetId === "dusk-lake" ? TV_LAKE_CLOUD_SPEED : 1;
}

/** 人在电视上按过「动效」就照他按的；没按过才看系统有没有要求减少动态效果。 */
export function resolveTvMotion(saved: string | null, systemReduced: boolean): boolean {
  if (saved === "1") return true;
  if (saved === "0") return false;
  return !systemReduced;
}
