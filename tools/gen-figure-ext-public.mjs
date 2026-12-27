#!/usr/bin/env node
/**
 * 人物馆扩展上线数据（事项 141）：非主要人物里「有叙事的人」生平（data/figure-ext-lives.json 的 lives，pending 不收）
 * + 同名组/族谱最简人名卡（data/figure-ext-cards.json 的 cards，pending 的亲属已在源文件里剔除）。
 * 同一人两边都有时合成一页。页面 slug = p-<编号小写>。输出 data/figure-ext-public.json（浏览器端按需 import）。
 * 用法：node tools/gen-figure-ext-public.mjs [--check]
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (f) => JSON.parse(readFileSync(join(ROOT, f), "utf8"));
const map = rd("data/figure-name-map.json");
const lives = rd("data/figure-ext-lives.json").lives, cards = rd("data/figure-ext-cards.json").cards;
const mainIds = new Set(rd("data/figure-main-people.json").list.map((p) => p.id));
// 反审（上线前抽样/全量复判，scripts/figure-ext/reaudit.mjs）判有错的人名卡不上线；记录在 data/figure-ext-cards-reaudit-drop.json
const dropFile = join(ROOT, "data/figure-ext-cards-reaudit-drop.json");
const dropped = new Set(existsSync(dropFile) ? rd("data/figure-ext-cards-reaudit-drop.json").dropped.map((x) => x.id) : []);
const cardBy = new Map(cards.filter((c) => !dropped.has(c.id)).map((c) => [c.id, c]));
const ids = [...new Set([...lives.map((l) => l.id), ...cardBy.keys()])];
const lifeBy = new Map(lives.map((l) => [l.id, l]));
const out = [];
for (const id of ids) {
  if (mainIds.has(id)) continue;
  const l = lifeBy.get(id), c = cardBy.get(id), p = map.people[id];
  if (!p) continue;
  const confusable = c
    ? c.sameName.map((s) => ({ nameZh: s.nameZh, noteZh: s.note }))
    : (p.sameName ?? []).map((q) => map.people[q]).filter((q) => q && (q.distinguishZh || q.label)).slice(0, 4).map((q) => ({ nameZh: q.label || q.nameZh, noteZh: q.distinguishZh || "" }));
  out.push({
    id, slug: `p-${id.toLowerCase()}`, card: null, nameZh: l?.nameZh ?? c.nameZh, confusable,
    paras: (l?.paras ?? []).map((x) => ({ refs: x.refs, text: x.text })), theology: [],
    ...(c ? { distinguish: c.distinguish, kin: c.relatives.map((r) => ({ relZh: r.relZh, nameZh: r.nameZh, ref: r.ref })), refs: c.refs } : {}),
  });
}
const json = JSON.stringify({ schema: "figure-ext-public-v1", count: out.length, people: out }) + "\n";
const file = join(ROOT, "data/figure-ext-public.json");
if (process.argv.includes("--check")) {
  if (!existsSync(file) || readFileSync(file, "utf8") !== json) { console.error("❌ data/figure-ext-public.json 不是最新，跑 node tools/gen-figure-ext-public.mjs"); process.exit(1); }
  console.log(`✅ 人物馆扩展上线数据是最新的（${out.length} 页：生平 ${out.filter((x) => x.paras.length).length}、人名卡 ${out.filter((x) => x.refs).length}）`);
} else { writeFileSync(file, json); console.log(`人物馆扩展数据 ${out.length} 页，${(json.length / 1024).toFixed(0)}KB`); }
