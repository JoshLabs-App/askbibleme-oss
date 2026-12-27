/**
 * 电视自带浏览器的 UA 判定 —— 单一真源。
 *
 * 网页端（`lib/dom/is-tv-browser.ts`）与总站 Worker（`workers/askbible-hub`）都从这里取：
 * 改这一处，「App 自动进电视页」与「总站直达电视页」两处行为一起变，不会各改各的走偏。
 *
 * 写成 .mjs：Worker（esbuild 打包）与 `node --test` 都要能直接 import，TS 侧靠 `allowJs` 兜类型。
 */

/** 电视 / 电视盒子浏览器的 UA 特征：LG webOS、三星 Tizen、索尼 BRAVIA、飞利浦 HbbTV、海信 VIDAA、Android TV、Chromecast… */
export const TV_BROWSER_UA_SOURCE =
  "Web0S|webOS|SMART-TV|SmartTV|Tizen|BRAVIA|HbbTV|NetCast|GoogleTV|Android TV|MIBOX|AFT[A-Z0-9]+|CrKey|VIDAA";

export const TV_BROWSER_UA_RE = new RegExp(TV_BROWSER_UA_SOURCE, "i");

/**
 * @param {string | null | undefined} userAgent
 * @returns {boolean} 是否电视自带浏览器
 */
export function isTvBrowserUserAgent(userAgent) {
  return typeof userAgent === "string" && userAgent.length > 0 && TV_BROWSER_UA_RE.test(userAgent);
}
