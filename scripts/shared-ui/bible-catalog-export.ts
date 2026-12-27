import { buildBibleCatalogSections } from "@/components/bible/read-bible-catalog-data";
import type { BibleCatalogSection } from "@/components/shared/bible-catalog/bible-catalog";
import { STATIC_PALETTE_TOKENS } from "@/lib/theme-palette";

const HEAD = "由 01AskBible `npm run shared:sync` 生成（D-392），不要手改";
const VAR_RE = /^var\(--ab-canon-([a-z-]+)\)$/;

function canonKey(section: BibleCatalogSection): string {
  const key = section.accent.match(VAR_RE)?.[1];
  if (!key) throw new Error(`${section.id} 的分类色不是 --ab-canon-*：${section.accent}`);
  return key;
}

/** 兄弟仓库用的简体书卷数据；颜色换成随组件分发的 --bcat-canon-* */
export function exportCatalogSections(): BibleCatalogSection[] {
  return buildBibleCatalogSections("zh-CN").map((s) => ({ ...s, accent: `var(--bcat-canon-${canonKey(s)})` }));
}

export function renderCatalogDataTs(): string {
  const rows = exportCatalogSections()
    .map(({ books, ...section }) => {
      const list = books.map((b) => `      ${JSON.stringify(b)},`).join("\n");
      const head = Object.entries(section).map(([k, v]) => `    ${k}: ${JSON.stringify(v)},`).join("\n");
      return `  {\n${head}\n    books: [\n${list}\n    ],\n  },`;
    })
    .join("\n");
  return `/** 66 卷书目数据：名称、章数、分段、简介、文体、年代。${HEAD}。 */\nimport type { BibleCatalogSection } from "./bible-catalog";\n\nexport const BIBLE_CATALOG_SECTIONS: BibleCatalogSection[] = [\n${rows}\n];\n`;
}

export function renderCatalogColorsCss(systemDark = false): string {
  const keys = buildBibleCatalogSections("zh-CN").map(canonKey);
  const hex = (key: string) => {
    const value = STATIC_PALETTE_TOKENS[`--ab-c-canon-${key}`];
    if (!value) throw new Error(`色板里没有 --ab-c-canon-${key}`);
    return value;
  };
  const light = keys.map((k) => `  --bcat-canon-${k}: ${hex(k)};`).join("\n");
  const dark = keys.map((k) => `  --bcat-canon-${k}: color-mix(in srgb, ${hex(k)} 55%, white);`).join("\n");
  const bySystem = systemDark
    ? `\n@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n${dark.replace(/^/gm, "  ")}\n  }\n}\n`
    : "";
  return `/* 圣经目录十段分类色，${HEAD} */\n:root {\n  --bcat-accent: var(--bcat-canon-${keys[0]});\n${light}\n}\n\n[data-theme="dark"] {\n${dark}\n}\n${bySystem}`;
}
