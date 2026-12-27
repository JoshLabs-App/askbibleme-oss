import { describe, expect, it } from "vitest";
import { buildHandoffIntentUrl, handoffWebUrl, parseHandoffApp } from "./app-handoff";

describe("app handoff", () => {
  it("只认名单里的 App", () => {
    expect(parseHandoffApp("kandao")).toBe("kandao");
    expect(parseHandoffApp("evil")).toBeNull();
    expect(parseHandoffApp("toString")).toBeNull();
    expect(parseHandoffApp(null)).toBeNull();
  });

  it("票据定向交给看到的包名", () => {
    const t = "b".repeat(64);
    expect(buildHandoffIntentUrl("kandao", `${handoffWebUrl("kandao")}#sso=${t}`)).toBe(
      `intent://open?route=%2Fauth-return%23sso%3D${t}#Intent;scheme=seebible;package=me.askbible.seebible;end`,
    );
  });

  it("听到、查到、唱到各自定向到自己的包名", () => {
    const t = "c".repeat(64);
    const link = (app: "tingdao" | "chadao" | "tovcore") => buildHandoffIntentUrl(app, `${handoffWebUrl(app)}#sso=${t}`);
    expect(link("tingdao")).toContain("scheme=tingdao;package=app.joshlabs.tingdao;end");
    expect(link("chadao")).toContain("scheme=chadao;package=app.joshlabs.chadao;end");
    expect(link("tovcore")).toContain("scheme=tovcore;package=com.tovcore.app;end");
  });

  it("没签到票据就不跳", () => {
    expect(buildHandoffIntentUrl("kandao", handoffWebUrl("kandao"))).toBeNull();
  });
});
