/**
 * 邮箱「确认登录」的轮询决策（单一来源，网页版与原生壳内共用）。
 *
 * 之前的问题：`pollAskbibleWebEmailLink` 失败时会回 "network_error"，
 * 但登录表单只判断 "ok" / "expired" 两个值，"network_error" 两个都不匹配 →
 * 什么也不做、一直转圈，用户看不到任何提示（安卓旧包登录连不上时就是这样）。
 *
 * 现在连续多次连不上就停下并告诉用户，让用户能重试；原生壳内还能就地更新内容再重试。
 */

/** 轮询返回值的全集（与 `pollAskbibleWebEmailLink` 的返回类型一致）。 */
export type LoginPollResult = "ok" | "pending" | "expired" | "network_error";

/** 连不上服务器多少次后停止等待并提示用户。 */
export const LOGIN_POLL_MAX_NET_FAILS = 3;

/**
 * 一步轮询该做什么。
 * - `wait`：继续等（邮件还没点确认，或网络刚好抖了一下）
 * - `done`：登录成功
 * - `expired`：确认链接已失效
 * - `stalled`：连不上服务器次数够了，停下并提示用户
 */
export type LoginPollStep =
  | { action: "wait"; netFails: number }
  | { action: "done"; netFails: number }
  | { action: "expired"; netFails: number }
  | { action: "stalled"; netFails: number };

/**
 * 按一次轮询结果决定下一步。`netFails` 是此前连续「连不上」的次数（成功或等待会清零）。
 */
export function decideLoginPollStep(result: LoginPollResult, netFails: number): LoginPollStep {
  if (result === "ok") return { action: "done", netFails: 0 };
  if (result === "expired") return { action: "expired", netFails: 0 };
  if (result === "pending") return { action: "wait", netFails: 0 };
  const next = netFails + 1;
  return { action: next >= LOGIN_POLL_MAX_NET_FAILS ? "stalled" : "wait", netFails: next };
}
