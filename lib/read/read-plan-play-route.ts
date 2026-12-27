/** 今日读经计划播放页（对齐 App `/read/plan-play`）。 */
export function readPlanPlayHref(): "/read/plan-play" {
  return "/read/plan-play";
}

export function isReadPlanPlayPath(pathname: string): boolean {
  const p = pathname.replace(/\/$/, "") || "/";
  return p === "/read/plan-play";
}

/**
 * 今日同行页（网页 `/read/plan-play`，App 底栏「今日」开的 `/plan`，可带 `zh-TW` / `en` 前缀）。
 * 在这页点播放、连播自动下一章都原地播，不跳去经文页（JOSHUA 2026-12-13：播放和看经文两个按钮分开）。
 */
export function isPlanPlayScreenPath(pathname: string): boolean {
  const p = (pathname.replace(/\/$/, "") || "/").replace(/^\/(?:zh-TW|en)(?=\/)/, "");
  return p === "/read/plan-play" || p === "/plan";
}
