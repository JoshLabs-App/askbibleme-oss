/**
 * 电视自带浏览器（LG webOS、三星 Tizen、索尼 / 飞利浦 / Fire TV / Android TV 等）。遥控器操作不了界面，要自动进入电视模式。
 *
 * UA 特征表在 `./tv-browser-ua.mjs`：网页端与总站 Worker 共用同一份，改一处两边一起变。
 */
import { isTvBrowserUserAgent, TV_BROWSER_UA_RE } from "./tv-browser-ua.mjs";

export { TV_BROWSER_UA_RE };

export function isTvBrowser(userAgent?: string): boolean {
  const ua = userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  return isTvBrowserUserAgent(ua);
}
