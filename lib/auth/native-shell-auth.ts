"use client";

import { sanitizeAuthNextPath } from "@/lib/auth/safe-auth-redirect";

type NativeBridgeWindow = Window & {
  AskBibleBridge?: {
    platform?: string;
    call: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  };
  AskBibleNative?: {
    call: (method: string, paramsJson?: string) => Promise<string | unknown> | string | unknown;
  };
  askbibleNativeBridge?: {
    callBridge?: (id: string, method: string, paramsJson: string) => void;
  };
  webkit?: {
    messageHandlers?: {
      askbibleBridge?: unknown;
      askbible?: unknown;
    };
  };
};

export function isNativeAppShellRuntime(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof document !== "undefined" && document.documentElement.dataset.nativeShell === "1") {
    return true;
  }
  const w = window as NativeBridgeWindow;
  if (w.AskBibleBridge?.platform === "ios" || w.AskBibleBridge?.platform === "android") {
    return true;
  }
  if (
    w.AskBibleNative ||
    w.askbibleNativeBridge ||
    w.webkit?.messageHandlers?.askbibleBridge ||
    w.webkit?.messageHandlers?.askbible
  ) {
    return true;
  }
  if (
    window.location?.protocol === "askbible-pack:" ||
    window.location?.hostname === "pack.askbible.local"
  ) {
    return true;
  }
  return false;
}

export async function callNativeBridgeMethod<T = Record<string, unknown>>(
  method: string,
  params: Record<string, unknown> = {},
): Promise<T | null> {
  if (typeof window === "undefined" || !isNativeAppShellRuntime()) return null;
  const w = window as NativeBridgeWindow;
  try {
    if (w.AskBibleBridge?.call) {
      return (await w.AskBibleBridge.call(method, params)) as T;
    }
    if (w.AskBibleNative?.call) {
      const raw = await w.AskBibleNative.call(method, JSON.stringify(params));
      return (typeof raw === "string" ? JSON.parse(raw) : raw) as T;
    }
  } catch {
    return null;
  }
  return null;
}

export function buildLoginHrefForCurrentPath(rawPath?: string | null): string {
  const path =
    rawPath ??
    (typeof window !== "undefined"
      ? `${window.location.pathname || "/"}${window.location.search || ""}`
      : "/explore");
  const safeNext = sanitizeAuthNextPath(path, "/explore");
  return `/login?next=${encodeURIComponent(safeNext)}`;
}

/**
 * 统一登录入口：一律走网页 `/login`（携带当前路由 `next=`，登录或点返回都能精确回到原页面，如 `/explore`）。
 *
 * 为什么不再问原生 `auth.signIn`（2026-12-14）：
 * - 原生登录界面早已移除（D-388：Apple / Google 登录已删，只剩邮箱登录），两端 `auth.signIn` 都是空操作。
 * - 旧壳回的是 `ok: true / openedNativeAuth: true`，前端据此以为「原生已经拉起登录界面」就不再退回网页——
 *   结果**点「登录」什么都不会发生**（iOS 1.1.18 就是这样，安卓 1.0.106 之前也是）。
 * - 原生那份返回值烧在二进制里，**热更改不了**；要靠「原生回 ok:false」来修，就得为这个发一版商店包。
 * - 所以这里干脆不问：一律进网页 `/login`，邮箱登录（发信 + 邮件里点配对数字）在网页里完成，WebView 内同样可用。
 *   这样**任何已上架的旧壳热更后点登录都正常**，不必等商店发版。
 * - 邮箱「确认登录 + 配对数字」需要轮询服务端才能拿会话，这个轮询只能发生在网页里（原生那边不存网页会话）。
 */
export function openAskBibleSignIn(
  pushRoute: (href: string) => void,
  currentPath?: string | null,
): void {
  pushRoute(buildLoginHrefForCurrentPath(currentPath));
}
