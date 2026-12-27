import { copyPlainText } from "@/lib/read/copy-plain-text";

type BridgeLike = { platform?: string; call?: (method: string, args?: Record<string, unknown>) => Promise<unknown> };

/** 分享沿用读经页的做法（useReadVerseSelection.share）：壳里走原生分享，网页走 navigator.share，都没有就复制。返回 "copied" 表示已复制 */
export async function sharePrayerText(text: string): Promise<"shared" | "copied" | "failed"> {
  const bridge = typeof window === "undefined" ? null : (window as unknown as { AskBibleBridge?: BridgeLike }).AskBibleBridge ?? null;
  const native = bridge?.platform === "ios" || bridge?.platform === "android";
  if (native && bridge?.call) {
    try {
      await bridge.call("sys.shareImage", { text });
      return "shared";
    } catch {
      /* 落到复制 */
    }
  } else if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ text });
    } catch {
      /* 用户取消分享：什么也不做 */
    }
    return "shared";
  }
  return (await copyPlainText(text)) ? "copied" : "failed";
}
