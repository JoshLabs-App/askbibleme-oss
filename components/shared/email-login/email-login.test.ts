import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askbibleHandoffUrl, createEmailLoginWait, readAuthReturn, type EmailLinkPoll } from "./email-login";

const KEY = "t.pending";
let visibility = "visible";
const store = new Map<string, string>();
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  store.clear();
  visibility = "visible";
  const doc = new EventTarget();
  Object.defineProperty(doc, "visibilityState", { get: () => visibility });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", Object.assign(new EventTarget(), {
    setInterval: (fn: () => void, ms: number) => setInterval(fn, ms),
    clearInterval: (id: ReturnType<typeof setInterval>) => clearInterval(id),
  }));
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const begin = () => {
  const wait = createEmailLoginWait(KEY);
  wait.save({ pendingId: "p1", pick: 42, email: "a@b.co" });
  return wait;
};

describe("email login wait", () => {
  it("守望被停掉后才领到的会话照样交出", async () => {
    const wait = begin();
    let release!: (r: EmailLinkPoll<string>) => void;
    const got: string[] = [];
    const stop = wait.watch<string>({ poll: () => new Promise((r) => { release = r; }), onSession: (s) => got.push(s) });
    stop();
    release({ status: "ok", session: "S" });
    await flush();
    expect(got).toEqual(["S"]);
    expect(wait.pending()).toBeNull();
  });

  it("整页重载后用同一个 pendingId 接着等", async () => {
    begin();
    const asked: string[] = [];
    const got: string[] = [];
    createEmailLoginWait(KEY).watch<string>({
      poll: async (id) => { asked.push(id); return { status: "ok", session: "S" }; },
      onSession: (s) => got.push(s),
    });
    await flush();
    expect(asked).toEqual(["p1"]);
    expect(got).toEqual(["S"]);
  });

  it("在后台不问，回前台立刻问", async () => {
    const wait = begin();
    visibility = "hidden";
    const poll = vi.fn(async () => ({ status: "pending" as const }));
    wait.watch({ poll, onSession: () => {} });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(poll).not.toHaveBeenCalled();
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it("断网或抛错接着等，恢复后登进", async () => {
    const wait = begin();
    const answers: Array<() => EmailLinkPoll<string>> = [
      () => { throw new Error("offline"); },
      () => ({ status: "network_error" }),
      () => ({ status: "ok", session: "S" }),
    ];
    const got: string[] = [];
    const onExpired = vi.fn();
    wait.watch<string>({ poll: async () => answers.shift()!(), onSession: (s) => got.push(s), onExpired });
    await vi.advanceTimersByTimeAsync(4_100);
    expect(got).toEqual(["S"]);
    expect(onExpired).not.toHaveBeenCalled();
  });

  it("失效和超时会提示；换邮箱主动清掉不算过期", async () => {
    const gone = vi.fn();
    begin().watch({ poll: async () => ({ status: "expired" }), onSession: () => {}, onExpired: gone });
    await flush();
    expect(gone).toHaveBeenCalledTimes(1);

    const late = vi.fn();
    begin().watch({ poll: async () => ({ status: "pending" }), onSession: () => {}, onExpired: late });
    await vi.advanceTimersByTimeAsync(10 * 60_000 + 2_000);
    expect(late).toHaveBeenCalledTimes(1);

    const changed = vi.fn();
    const wait = begin();
    wait.watch({ poll: async () => ({ status: "pending" }), onSession: () => {}, onExpired: changed });
    await flush();
    wait.clear();
    await vi.advanceTimersByTimeAsync(4_000);
    expect(changed).not.toHaveBeenCalled();
  });
});

describe("借寻到登录的回跳", () => {
  it("只认 /auth-return，票据格式不对当没带", () => {
    const t = "A".repeat(64);
    expect(readAuthReturn(`/auth-return#sso=${t}`)).toBe("a".repeat(64));
    expect(readAuthReturn("/auth-return")).toBe("");
    expect(readAuthReturn("/auth-return#sso=xyz")).toBe("");
    expect(readAuthReturn("/auth-returned")).toBeNull();
    expect(readAuthReturn("#/me")).toBeNull();
    expect(askbibleHandoffUrl("tingdao")).toBe("https://xd.askbible.me/login?handoff=tingdao");
  });
});
