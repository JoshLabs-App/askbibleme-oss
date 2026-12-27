#!/usr/bin/env node
// 第三遍（终审）：对 merge 出的每条已收亲属，再开全新会话，读更宽的经文（前后各 2 节）只重判这一条。
import { readFileSync, writeFileSync } from "node:fs";
import { text } from "./lib.mjs";
const all = JSON.parse(readFileSync("/tmp/figext/tasks.json", "utf8"));
const byKey = new Map(all.map((t) => [t.key, t]));
const cards = JSON.parse(readFileSync("data/figure-ext-cards.json", "utf8")).cards;
const out = [];
for (const c of cards) for (const r of c.relatives) {
  const t = byKey.get(r.key); const [b, ch, v] = t.vk.split(".");
  const g = (d) => text.get(`${b}.${ch}.${+v + d}`) ?? "";
  out.push({ ...t, ctx: { m2: g(-2), m1: g(-1), cur: g(0), p1: g(1), p2: g(2) } });
}
writeFileSync("/tmp/figext/tasksC.json", JSON.stringify(out));
console.log("C tasks", out.length);
