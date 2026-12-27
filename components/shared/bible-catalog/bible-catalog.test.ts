import { describe, expect, it } from "vitest";
import { continueChapter } from "./bible-catalog";
import { exportCatalogSections, renderCatalogColorsCss } from "@/scripts/shared-ui/bible-catalog-export";

describe("共用目录：接着读", () => {
  it("没读过、读完了都不给", () => {
    expect(continueChapter(4, new Set())).toBeNull();
    expect(continueChapter(4, new Set([1, 2, 3, 4]))).toBeNull();
  });
  it("最大已读 + 1；读到末章则补最小未读", () => {
    expect(continueChapter(50, new Set([1, 3, 5]))).toBe(6);
    expect(continueChapter(4, new Set([1, 4]))).toBe(2);
  });
});

describe("分发给兄弟仓库的数据", () => {
  const sections = exportCatalogSections();
  const books = sections.flatMap((s) => s.books);
  it("66 卷按正典顺序、1189 章、每卷有简介", () => {
    expect(books.map((b) => b.number)).toEqual(Array.from({ length: 66 }, (_, i) => i + 1));
    expect(books.reduce((n, b) => n + b.chapters, 0)).toBe(1189);
    expect(books.filter((b) => !b.summary || !b.name)).toEqual([]);
  });
  it("每段的分类色都随样式一起分发", () => {
    const css = renderCatalogColorsCss();
    for (const s of sections) expect(css).toContain(`${s.accent.slice(4, -1)}: #`);
  });
});
