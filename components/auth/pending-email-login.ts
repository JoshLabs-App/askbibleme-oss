/**
 * 等邮件确认的登录挂在页面级：登录表单关掉、重绘、整页重载都接着等（全系列共用 components/shared/email-login）。
 * 表单只发起和订阅结果，不自己问服务器。
 */
import { createEmailLoginWait, type PendingEmailLogin } from "@/components/shared/email-login/email-login";
import { pollAskbibleWebEmailLink } from "@/lib/askbible-web-auth-client";
import { decideLoginPollStep } from "@/lib/auth/login-poll-state";

export type PendingLoginEvent = "waiting" | "done" | "expired" | "stalled";

const wait = createEmailLoginWait("askbible.read.pending-email-login.v1");
const listeners = new Set<(event: PendingLoginEvent) => void>();
const emit = (event: PendingLoginEvent) => listeners.forEach((fn) => fn(event));

export const readPendingEmailLogin = () => wait.pending();
export const clearPendingEmailLogin = () => wait.clear();

export function beginPendingEmailLogin(p: Omit<PendingEmailLogin, "expiresAt">): void {
  wait.save(p);
  resumePendingEmailLogin();
}

/** 会话由 pollAskbibleWebEmailLink 存好并通知 AskbibleUserProvider，这里只负责一直问到有结果 */
export function resumePendingEmailLogin(): void {
  if (!wait.pending()) return;
  let netFails = 0;
  wait.watch<null>({
    poll: async (pendingId) => {
      const result = await pollAskbibleWebEmailLink({ pendingId, locale: document.documentElement.lang || undefined });
      const step = decideLoginPollStep(result, netFails);
      netFails = step.netFails;
      // 连不上时提示，但不停：网络回来照样登进
      if (step.action === "stalled") emit("stalled");
      else if (result === "pending") emit("waiting");
      return result === "ok" ? { status: "ok", session: null } : { status: result };
    },
    onSession: () => emit("done"),
    onExpired: () => emit("expired"),
  });
}

export function subscribePendingEmailLogin(fn: (event: PendingLoginEvent) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
