import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildLoginHrefForCurrentPath,
  isNativeAppShellRuntime,
  openAskBibleSignIn,
} from "./native-shell-auth";

describe("native-shell-auth", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("builds login href preserving /explore and inner paths instead of dropping to /web", () => {
    expect(buildLoginHrefForCurrentPath("/explore")).toBe("/login?next=%2Fexplore");
    expect(buildLoginHrefForCurrentPath("/read/JHN/3")).toBe("/login?next=%2Fread%2FJHN%2F3");
    expect(buildLoginHrefForCurrentPath("/")).toBe("/login?next=%2Fexplore");
  });

  it("goes straight to the web /login inside the native shell (no auth.signIn round-trip)", () => {
    // D-388 起原生已无登录界面；旧壳回 ok:true 会让前端以为「原生拉起了登录界面」→ 点登录没反应。
    // 一律直接进网页 /login：任何已上架的旧壳热更后点登录都正常，不必等商店发版。
    const callSpy = vi.fn().mockResolvedValue({ ok: true, openedNativeAuth: true });
    vi.stubGlobal("document", {
      documentElement: { dataset: { nativeShell: "1" } },
    });
    vi.stubGlobal("window", {
      location: { pathname: "/explore", search: "" },
      AskBibleBridge: { platform: "android", call: callSpy },
    });

    const pushSpy = vi.fn();
    expect(isNativeAppShellRuntime()).toBe(true);
    openAskBibleSignIn(pushSpy, "/explore");

    expect(callSpy).not.toHaveBeenCalled();
    expect(pushSpy).toHaveBeenCalledWith("/login?next=%2Fexplore");
  });

  it("navigates to /login?next=/explore on web browser", () => {
    vi.stubGlobal("document", {
      documentElement: { dataset: {} },
    });
    vi.stubGlobal("window", {
      location: { pathname: "/explore", search: "" },
    });

    const pushSpy = vi.fn();
    expect(isNativeAppShellRuntime()).toBe(false);
    openAskBibleSignIn(pushSpy, "/explore");
    expect(pushSpy).toHaveBeenCalledWith("/login?next=%2Fexplore");
  });

  it("keeps the current route in next= so login returns to where the user was", () => {
    vi.stubGlobal("document", {
      documentElement: { dataset: { nativeShell: "1" } },
    });
    vi.stubGlobal("window", {
      location: { pathname: "/read/JHN/3", search: "" },
    });

    const pushSpy = vi.fn();
    openAskBibleSignIn(pushSpy, "/read/JHN/3");
    expect(pushSpy).toHaveBeenCalledWith("/login?next=%2Fread%2FJHN%2F3");
  });
});
