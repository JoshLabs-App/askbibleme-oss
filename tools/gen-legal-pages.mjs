#!/usr/bin/env node
/**
 * 总站 askbible.me/privacy 与 /terms 静态页（双语）。
 * 唯一文案：components/legal/legal-copy.json（App 内 /privacy、/terms 读同一份）。
 *
 *   node tools/gen-legal-pages.mjs          生成
 *   node tools/gen-legal-pages.mjs --check  只比对，不一致退出 1
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderLegalPage(copy, id) {
  const doc = copy.docs[id];
  const other = id === "privacy" ? "terms" : "privacy";
  const mail = `<a href="mailto:${copy.email}">${copy.email}</a>`;
  const section = (s, l) =>
    [
      `      <h2>${esc(s.title[l])}</h2>`,
      ...(s.paragraphs ?? []).map((p) => `      <p>${esc(p[l])}${s.contact ? ` ${mail}` : ""}</p>`),
      ...(s.items ? ["      <ul>", ...s.items.map((i) => `        <li>${esc(i[l])}</li>`), "      </ul>"] : []),
      ...(s.after ? [`      <p>${esc(s.after[l])}</p>`] : []),
    ].join("\n");
  const body = (l) =>
    [
      `      <p>${l === "zh" ? "更新日期：" : "Last updated: "}${copy.updated}</p>`,
      `      <p>${esc(doc.intro[l])}</p>`,
      ...doc.sections.map((s) => section(s, l)),
      `      <p><a href="/${other}">${esc(copy.docs[other].title[l])}</a></p>`,
    ].join("\n");
  const title = `${doc.title.zh} · ${doc.title.en} · AskBible`;
  const url = `https://askbible.me/${id}`;
  return `<!doctype html>
<!-- 由 tools/gen-legal-pages.mjs 生成，请改 components/legal/legal-copy.json -->
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(doc.description.zh)}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="AskBible 信仰平台" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(doc.description.zh)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="https://askbible.me/hub-assets/icon-askbible.png" />
    <meta name="twitter:card" content="summary" />
    <link rel="icon" href="/hub-assets/icon-askbible.png" type="image/png" />
    <link rel="stylesheet" href="/hub-assets/hub.css" />
  </head>
  <body>
    <main class="hub-doc">
      <a class="hub-back" href="/">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        <span>返回 AskBible 信仰平台</span>
      </a>
      <p><a href="#en">English</a></p>
      <h1>${esc(doc.title.zh)}</h1>
${body("zh")}
      <hr />
      <section id="en" lang="en">
      <h1>${esc(doc.title.en)}</h1>
${body("en")}
      </section>
    </main>
  </body>
</html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const copy = JSON.parse(readFileSync(path.join(ROOT, "components/legal/legal-copy.json"), "utf8"));
  let stale = 0;
  for (const id of ["privacy", "terms"]) {
    const file = path.join(ROOT, `workers/askbible-hub/public/${id}.html`);
    const html = renderLegalPage(copy, id);
    if (!process.argv.includes("--check")) writeFileSync(file, html);
    else if (readFileSync(file, "utf8") !== html) {
      console.error(`${id}.html 与 legal-copy.json 不一致，请跑 node tools/gen-legal-pages.mjs`);
      stale = 1;
    }
  }
  process.exit(stale);
}
