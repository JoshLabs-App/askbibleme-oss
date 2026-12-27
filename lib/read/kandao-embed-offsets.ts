import { measureAppShellSafeTopPx } from "@/lib/read/measure-app-shell-safe-top";

/** 嵌「看到」页面（地图、博物馆）时要让开的顶部 / 底部高度，两处共用（D-526） */
export function resolveKandaoEmbedTopOffsetPx(): number {
  if (typeof window === "undefined") return 0;
  const measured = measureAppShellSafeTopPx();
  if (measured > 0) return Math.min(120, measured);
  const rootStyle = getComputedStyle(document.documentElement);
  const customRaw =
    rootStyle.getPropertyValue("--askbible-safe-top").trim() ||
    rootStyle.getPropertyValue("--askbible-top-inset").trim();
  const customPx = Math.round(Number.parseFloat(customRaw) || 0);
  return customPx > 0 ? Math.min(120, customPx) : 0;
}

function readSafeAreaBottomPx(): number {
  // 外壳（手机模型等）显式传入的安全区优先；读不到再量 env(safe-area-inset-bottom)
  const passed = Number.parseFloat(
    document.documentElement?.style?.getPropertyValue?.("--askbible-safe-bottom")?.trim() ?? "",
  );
  if (Number.isFinite(passed) && passed > 0) return Math.round(passed);
  if (!document.body) return 0;
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const px = Math.round(probe.getBoundingClientRect().height || 0);
  probe.remove();
  return px;
}

export function resolveKandaoEmbedBottomOffsetPx(seamlessRead: boolean): number {
  if (!seamlessRead || typeof window === "undefined") return 0;
  const root = document.documentElement;
  const rawClearance = getComputedStyle(root)
    .getPropertyValue("--shell-bottom-dock-clearance")
    .trim();
  const clearancePx = Math.round(Number.parseFloat(rawClearance) || 0);
  // 旧原生壳底栏 / 播放坞是原生画的，网页的 --shell-bottom-dock-clearance 不代表它们的高度，要按原生传值算。
  // D-357 纯轻壳（data-pure-web-shell="1"，现行 iOS / 安卓壳都是）底栏和播放坞都由网页自己画，
  // 实测的 clearance 才是真高度；否则只拿到安全区估算（约 76px），地图「人物」「现场」会掉进播放坞后面（D-383）。
  const isNative = root.getAttribute("data-native-shell") === "1";
  const isPureWebShell = root.getAttribute("data-pure-web-shell") === "1";
  if ((!isNative || isPureWebShell) && clearancePx > 0) return Math.min(320, clearancePx);

  if (isNative) {
    // 新版 App 实测悬浮栏顶边到屏幕最底的距离（含安全区）：卡片外层自带抬高 6 + 内边距 8，减 6 后卡片底边距悬浮栏顶约 8
    const chromeBottom = Number.parseFloat(root.style.getPropertyValue("--askbible-chrome-bottom").trim());
    if (Number.isFinite(chromeBottom) && chromeBottom > 0) return Math.min(320, Math.max(0, Math.round(chromeBottom) - 6));
    // 旧版 App：只有估算的 bottomInset，按估算拼
    const winAny = window as unknown as {
      __ASKBIBLE_INIT__?: { bottomInset?: unknown };
      __ASKBIBLE_INIT_STATE__?: { bottomInset?: unknown };
    };
    const initBottom = Number(
      winAny.__ASKBIBLE_INIT__?.bottomInset ??
        winAny.__ASKBIBLE_INIT_STATE__?.bottomInset ??
        0,
    );
    const cssBottom = Number.parseFloat(
      root.style.getPropertyValue("--askbible-bottom-inset").trim(),
    );
    const rawNative =
      Number.isFinite(initBottom) && initBottom > 0
        ? Math.round(initBottom)
        : Number.isFinite(cssBottom) && cssBottom > 0
          ? Math.round(cssBottom)
          : 0;
    // 原生壳报的 bottomInset 不含手机底部安全区（iPhone 约 34），悬浮底栏要再加上，否则地图卡片被底栏压住
    const safeBottom = readSafeAreaBottomPx();
    if (rawNative > 0) {
      // bottomInset = 底栏 60 + 20 余量；卡片自身再抬 6：减 18 后卡片底边距底栏顶约 8
      return Math.min(320, Math.max(76, rawNative + safeBottom - 18));
    }
    return Math.min(320, 86 + safeBottom);
  }
  return 72;
}
