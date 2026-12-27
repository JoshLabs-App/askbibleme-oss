import { beforeEach, describe, expect, it, vi } from "vitest";

const SESSION_KEY = "askbible.web.member-session.v2";

let store: Map<string, string>;

function seedSession(id: string) {
  store.set(
    SESSION_KEY,
    JSON.stringify({
      sessionToken: `tok-${id}`,
      expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      user: { id, email: `${id.toLowerCase()}@example.com`, name: id, isAdmin: false, createdAt: null },
    }),
  );
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  store = new Map();
  const ls = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  vi.stubGlobal("window", { localStorage: ls });
  vi.stubGlobal("localStorage", ls);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    }),
  );
});

describe("askbible-sync web auth client", () => {
  it("signs out the deleted owner after confirmed account deletion", async () => {
    seedSession("A");
    const m = await import("./askbible-web-auth-client");
    expect(await m.deleteAskbibleWebAccount()).toEqual({ ok: true });
    expect(m.readStoredAskbibleWebSession()).toBeNull();
  });

  it("a rejected deletion keeps the account signed in", async () => {
    seedSession("A");
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ ok: false, error: "try_again" }),
    } as Response);
    const m = await import("./askbible-web-auth-client");
    expect(await m.deleteAskbibleWebAccount()).toEqual({
      ok: false,
      error: "try_again",
      code: undefined,
    });
    expect(m.readStoredAskbibleWebSession()?.user.id).toBe("A");
  });

  it("does not sign out B when A's deletion response arrives after switching to B", async () => {
    seedSession("A");
    const m = await import("./askbible-web-auth-client");
    vi.mocked(fetch).mockImplementationOnce(async () => {
      // Simulate user logging into B while A's delete request is in flight
      await m.verifyAskbibleWebOtp({ email: "b@example.com", token: "123456" });
      return { ok: true, status: 200, json: async () => ({ ok: true }) } as Response;
    });
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        sessionToken: "tok-B",
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
        user: { id: "B", email: "b@example.com", name: "B", isAdmin: false, createdAt: null },
      }),
    } as Response);

    expect(await m.deleteAskbibleWebAccount()).toEqual({ ok: true });
    expect(m.readStoredAskbibleWebSession()?.user.id).toBe("B");
  });

  it("a delayed logout for A cannot sign out current B", async () => {
    seedSession("B");
    const m = await import("./askbible-web-auth-client");
    await m.signOutAskbibleWeb("A");
    expect(m.readStoredAskbibleWebSession()?.user.id).toBe("B");
  });

  it("retains local session on transient 503 during session refresh", async () => {
    seedSession("A");
    vi.mocked(fetch).mockResolvedValue({ ok: false, status: 503 } as Response);
    const m = await import("./askbible-web-auth-client");
    const res = await m.fetchAskbibleWebSessionUser();
    expect(res.user?.id).toBe("A");
  });
});

/**
 * 原生 App 壳内 WebView 不是受信 Origin（android `appassets.androidplatform.net` /
 * `pack.askbible.local`、iOS `askbible-pack://app`），服务端对这些 origin 只回
 * `Access-Control-Allow-Origin: *`（不带 Allow-Credentials）。按 CORS 规范，跨域请求一旦带
 * `credentials: "include"`，通配符 ACAO 一律判失败——浏览器在本地就拦下请求，请求根本发不出去。
 *
 * 真实故障（2026-12-14）：安卓 App 邮箱登录，邮件里点对配对数字后 App 里收不到登录；
 * 服务端 D1 那条记录一直停在 approved 从没被取走，users 表里也没建出用户。
 * 根因就是轮询请求（`pollAskbibleWebEmailLink`）带了 credentials，被 CORS 拦在本地。
 *
 * 现在原生壳内一律不带 credentials（会话认证全靠 Authorization: Bearer）；
 * 网页版（受信 origin）仍要带 Cookie 做 SSO 自动登录，保持原样。
 */
describe("askbible-web-auth-client · 原生壳内不带 credentials", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  const stubNativeShell = (nativeShell: boolean) => {
    vi.stubGlobal("document", {
      documentElement: {
        dataset: nativeShell ? { nativeShell: "1" } : {},
        getAttribute: (name: string) => (name === "data-native-shell" && nativeShell ? "1" : null),
      },
    });
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => null,
        setItem: () => undefined,
        removeItem: () => undefined,
      },
      location: { pathname: "/explore", search: "", hash: "" },
      history: { replaceState: () => undefined },
    });
    vi.stubGlobal("navigator", { platform: "Linux" });
  };

  const mockPending = () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return {
        ok: false,
        status: 409,
        json: async () => ({ ok: false, code: "link_pending" }),
      } as Response;
    });
    return calls;
  };

  it("原生壳内轮询配对登录时不带 credentials（否则 CORS 在本地就拦死，请求发不出去）", async () => {
    stubNativeShell(true);
    const calls = mockPending();
    const m = await import("./askbible-web-auth-client");

    const r = await m.pollAskbibleWebEmailLink({ pendingId: "pending-token", locale: "zh-Hans" });

    expect(r).toBe("pending");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toContain("/v1/auth/otp/verify");
    expect(calls[0]!.init.credentials).toBeUndefined();
  });

  it("网页版轮询配对登录仍带 credentials（SSO 自动登录要 Cookie）", async () => {
    stubNativeShell(false);
    const calls = mockPending();
    const m = await import("./askbible-web-auth-client");

    await m.pollAskbibleWebEmailLink({ pendingId: "pending-token", locale: "zh-Hans" });

    expect(calls).toHaveLength(1);
    expect(calls[0]!.init.credentials).toBe("include");
  });

  it("原生壳内验证码登录也不带 credentials", async () => {
    stubNativeShell(true);
    const calls = mockPending();
    const m = await import("./askbible-web-auth-client");

    await m.verifyAskbibleWebOtp({ email: "a@b.com", token: "123456", locale: "zh-Hans" });

    expect(calls).toHaveLength(1);
    expect(calls[0]!.init.credentials).toBeUndefined();
  });
});
