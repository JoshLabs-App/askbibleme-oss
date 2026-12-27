import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { DisputePanel } from "@/components/disputes/DisputeFlagView";
import { DisputeFlag } from "@/components/disputes/DisputeFlag";
import data from "@/data/disputes.json";
import { marksFor, type DisputeData } from "./dispute-data";

const d = data as unknown as DisputeData;

describe("分歧标记（事项 242）", () => {
  it("每条标记的话题都存在，key 不重复", () => {
    const ids = new Set(d.topics.map((t) => t.id));
    const seen = new Set<string>();
    for (const m of d.marks) {
      expect(m.topics.length).toBeGreaterThan(0);
      for (const t of m.topics) expect(ids.has(t)).toBe(true);
      expect(seen.has(m.id)).toBe(false);
      seen.add(m.id);
    }
  });
  it("按 surface 和 key 能取到", () => {
    expect(marksFor(d, "doctrine", "charismatic")?.topics[0]?.id).toBe("gifts");
    expect(marksFor(d, "ctx", "1CO:12")).not.toBeNull();
    expect(marksFor(d, "ctx", "GEN:1")).toBeNull();
    expect(marksFor(null, "ctx", "1CO:12")).toBeNull();
  });
  it("非管理员（没有登录环境）什么都不渲染，页面里没有标记文字", () => {
    const html = renderToStaticMarkup(createElement(DisputeFlag, { surface: "doctrine", k: "charismatic" }));
    expect(html).toBe("");
  });
  it("管理员面板：有话题、各家看法、依据经文", () => {
    const hit = marksFor(d, "doctrine", "charismatic")!;
    const html = renderToStaticMarkup(createElement(DisputePanel, { hit }));
    expect(html).toContain("分歧：");
    expect(html).toContain("圣灵恩赐");
    expect(html).toContain("依据经文");
  });
});
