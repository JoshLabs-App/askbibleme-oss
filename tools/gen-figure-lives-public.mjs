#!/usr/bin/env node
/**
 * 人物馆上线数据（事项 141）：只把「主要人物 165 位」里已写生平、已过审查的内容导出到 data/figure-lives-public.json。
 * 范围：生平（每段带出处）+ 同名「易混淆」提示 + 有登记出处的神学结论；待复核、骨架里的其余人物一律不导出。
 * 用法：node tools/gen-figure-lives-public.mjs [--check]（--check 只核对文件是否最新）
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (f) => JSON.parse(readFileSync(join(ROOT, f), "utf8"));
const map = rd("data/figure-name-map.json"), lives = rd("data/figure-lives.json").lives, main = rd("data/figure-main-people.json").list;
const theo = rd("data/figure-theology.json").people, SRC = rd("data/figure-theology-sources.json").sources;
const profiles = new Set(rd("data/legacy-figures-mobile.json").profiles.map((p) => p.slug));
const mainIds = new Set(main.map((p) => p.id));
const theoBy = new Map(theo.map((p) => [p.id, p.conclusions]));
const out = [];
for (const l of lives) {
  if (!mainIds.has(l.id)) continue;
  const p = map.people[l.id];
  const card = [p.figure, ...(p.figureSlugs ?? [])].filter(Boolean).find((s) => profiles.has(s)) ?? null;
  const confusable = (p.sameName ?? []).map((id) => map.people[id]).filter((q) => q && (q.distinguishZh || q.label)).slice(0, 4)
    .map((q) => ({ nameZh: q.label || q.nameZh, noteZh: q.distinguishZh || "" }));
  const theology = (theoBy.get(l.id) ?? []).filter((c) => (c.sources ?? []).length || c.kind === "divergent").map((c) => ({
    kind: c.kind, textZh: c.textZh, scripture: c.scripture ?? [],
    sources: (c.sources ?? []).filter((s) => SRC[s.src]?.verified).map((s) => ({ nameZh: SRC[s.src].nameZh, ...(s.quote ? { quote: s.quote, slug: s.slug } : {}) })),
  })).filter((c) => c.sources.length);
  out.push({ id: l.id, slug: card ?? `bible-${l.slug}`, card, nameZh: l.nameZh, bookIds: p.bookIds ?? [], confusable, paras: l.paras.map((x) => ({ refs: x.refs, text: x.text })), theology });
}
const json = JSON.stringify({ schema: "figure-lives-public-v1", count: out.length, people: out }) + "\n";
const file = join(ROOT, "data/figure-lives-public.json");
if (process.argv.includes("--check")) { if (!existsSync(file) || readFileSync(file, "utf8") !== json) { console.error("❌ data/figure-lives-public.json 不是最新，跑 node tools/gen-figure-lives-public.mjs"); process.exit(1); } console.log(`✅ 人物馆上线数据是最新的（${out.length} 位）`); }
else { writeFileSync(file, json); console.log(`人物馆上线数据 ${out.length} 位，无页的新人物 ${out.filter((x) => !x.card).length} 位，${(json.length / 1024).toFixed(0)}KB`); }
