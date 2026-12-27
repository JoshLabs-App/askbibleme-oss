import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ensureEnMessages, getMessages } from "@/lib/i18n/messages";

describe("getMessages", () => {
  it("英文没下载完先给中文，不给空对象；下载完给英文", async () => {
    expect(getMessages("en").pages.explore.figuresTitle).toBe(getMessages("zh-CN").pages.explore.figuresTitle);
    await ensureEnMessages();
    expect(getMessages("en").pages.explore.figuresTitle).not.toBe(getMessages("zh-CN").pages.explore.figuresTitle);
  });
});

describe("文案键", () => {
  it("界面里写死的文案键都有对应文字（不然会把 pages.explore.xxx 原样显示给用户）", () => {
    const files = ["components", "kernel/src"].flatMap((dir) =>
      (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\.tsx$/.test(f)).map((f) => join(dir, f)),
    );
    const lookup = (key: string) =>
      key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], getMessages("zh-CN"));
    const missing = new Set<string>();
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/(?:\bt\(\s*|Key(?::|=\{?)\s*)"([a-zA-Z]+(?:\.[a-zA-Z0-9_-]+)+)"/g)) {
        if (typeof lookup(m[1]!) !== "string") missing.add(`${file} ${m[1]}`);
      }
    }
    expect([...missing]).toEqual([]);
  });
});
