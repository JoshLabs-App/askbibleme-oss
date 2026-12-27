import { describe, expect, it } from "vitest";
import {
  decideLoginPollStep,
  LOGIN_POLL_MAX_NET_FAILS,
} from "@/lib/auth/login-poll-state";

/**
 * 登录轮询的决策逻辑。
 *
 * 真实故障（2026-12-14）：安卓旧包登录连不上服务器时，`pollAskbibleWebEmailLink`
 * 回 "network_error"，而登录表单只判断 "ok" / "expired"，于是既不成功也不报错，
 * 永远转圈。这组用例锁住「连不上就停下并提示」的行为，别让它退回静默。
 */
describe("登录轮询决策", () => {
  it("登录成功：停轮询并清零失败计数", () => {
    expect(decideLoginPollStep("ok", 2)).toEqual({ action: "done", netFails: 0 });
  });

  it("链接过期：停轮询并提示重新发送", () => {
    expect(decideLoginPollStep("expired", 1)).toEqual({ action: "expired", netFails: 0 });
  });

  it("还在等用户点邮件：继续等，且不算失败", () => {
    expect(decideLoginPollStep("pending", 0)).toEqual({ action: "wait", netFails: 0 });
  });

  it("连不上服务器：先继续等，并累计失败次数", () => {
    expect(decideLoginPollStep("network_error", 0)).toEqual({ action: "wait", netFails: 1 });
    expect(decideLoginPollStep("network_error", 1)).toEqual({ action: "wait", netFails: 2 });
  });

  it("连不上服务器达到上限：停下并提示用户", () => {
    const last = decideLoginPollStep("network_error", LOGIN_POLL_MAX_NET_FAILS - 1);
    expect(last).toEqual({ action: "stalled", netFails: LOGIN_POLL_MAX_NET_FAILS });
  });

  it("「等邮件」会把之前的失败计数清零（网络抖动后恢复就该重新开始数）", () => {
    expect(decideLoginPollStep("pending", 2)).toEqual({ action: "wait", netFails: 0 });
  });

  it("上限至少是 3 次（避免一次网络抖动就误报）", () => {
    expect(LOGIN_POLL_MAX_NET_FAILS).toBeGreaterThanOrEqual(3);
  });
});
