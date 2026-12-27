#!/usr/bin/env node
// 把待复核（同名组线索不足、集体名称）整理成逐处提问：每处 = 一节经文里的一个名字，候选 = 该节对照表里同名的条目。
// 输出 /tmp/figure-claude-tasks.json（不进仓库，可重生成）。
import { readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const map = JSON.parse(readFileSync(join(root, "data/figure-name-map.json"), "utf8"));
const review = JSON.parse(readFileSync(join(root, "data/figure-name-map-review.json"), "utf8"));
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const names = [...readFileSync(join(root, "lib/bible/scripture-books.ts"), "utf8").matchAll(/bookId: "(\w+)", bookName: "([^"]+)"/g)].map((m) => [m[1], m[2]]);
const bookName = new Map(names), q = db.prepare("SELECT text t FROM verse WHERE book_id=? AND chapter=? AND verse=?");
const clean = (t) => (t ?? "").replace(/〔[^〕]*〕/g, "");
const vt = (b, c, v) => clean(q.get(b, c, v)?.t);
const take = ["同名组：经文字面线索不足", "集体名称或同名组：经文字面无法独立判定"];
const tasks = new Map();
for (const reason of take) for (const e of review.pending[reason]) {
  const [vk, id] = e.split(":"); const [b3, c, v] = vk.split(".");
  const person = map.people[id]; const name = person.cuvName || person.nameZh;
  const key = `${vk}:${name}`;
  let t = tasks.get(key);
  if (!t) {
    const bid = [...bookName.keys()].find((k) => k.toUpperCase().startsWith(b3)) ?? null;
    t = { key, vk, name, entries: [], cands: new Set() };
    tasks.set(key, t);
  }
  t.entries.push(e);
  for (const x of map.verses[vk] ?? []) if ((map.people[x].cuvName || map.people[x].nameZh) === name) t.cands.add(x);
  t.cands.add(id);
}
// book id：用 bookId 大写前 3 位对照；对不上的按 bookId 表顺序（GEN→GEN 等）
const idMap = new Map(names.map(([id]) => [id.toUpperCase().slice(0, 3), id]));
const out = [];
for (const t of tasks.values()) {
  const [b3, c, v] = t.vk.split(".");
  const bid = idMap.get(b3);
  if (!bid) throw new Error("no book " + b3);
  const text = (d) => vt(bid, +c, +v + d);
  out.push({ key: t.key, ref: `${bookName.get(bid)} ${c}:${v}`, name: t.name, entries: t.entries, cands: [...t.cands].map((id) => ({ id, label: map.people[id].distinguishZh || map.people[id].label || map.people[id].nameZh })),
    ctx: { m2: text(-2), m1: text(-1), cur: text(0), p1: text(1), p2: text(2) } });
}
writeFileSync("/tmp/figure-claude-tasks.json", JSON.stringify(out));
console.log("tasks", out.length, "entries", out.reduce((s, t) => s + t.entries.length, 0), "emptyCur", out.filter((t) => !t.ctx.cur).length);
