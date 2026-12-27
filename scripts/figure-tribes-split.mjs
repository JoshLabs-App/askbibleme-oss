#!/usr/bin/env node
// 支派/地区逐节拆分（事项 141 第三批）：对 data/figure-tribes-regions.json 每个条目，把对应人物条目的每一节分成
// person（个人用法，已过两遍审查或两遍判读一致）/ collective（支派、民族、地区或别的同名者，两遍一致排除）/ pending（仍待人工复核，不上线）。
// 依据只有：对照表范围 + 待复核清单 + 两份判读文件（规则 A/B、Claude 两遍）。不新增任何判断。输出 data/figure-tribes-regions-split.json。
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (f) => JSON.parse(readFileSync(join(root, f), "utf8"));
const tr = rd("data/figure-tribes-regions.json"), map = rd("data/figure-name-map.json"), review = rd("data/figure-name-map-review.json");
const status = new Map();
for (const f of ["data/figure-adjudication.json", "data/figure-adjudication-claude.json"]) if (existsSync(join(root, f))) for (const g of Object.values(rd(f).groups)) { for (const e of g.Y) status.set(e, "person"); for (const e of g.N) status.set(e, "collective"); }
const pending = new Set(Object.values(review.pending).flat());
const expand = (ranges) => { const out = []; for (const r of ranges) { const [book, rest] = [r.slice(0, 3), r.slice(4)]; for (const seg of rest.split(";")) { const [ch, vs] = seg.split(":"); for (const p of vs.split(",")) { const [a, b] = p.split("-").map(Number); for (let v = a; v <= (b ?? a); v++) out.push(`${book}.${ch}.${v}`); } } } return out; };
const compress = (keys) => { const by = new Map(); for (const k of keys) { const [b, c, v] = k.split("."); const key = `${b} ${c}`; (by.get(key) ?? by.set(key, []).get(key)).push(+v); } const res = {}; for (const [k, vs] of by) { const [b, c] = k.split(" "); const parts = []; let s = vs[0], p = vs[0]; for (const v of vs.slice(1).concat([null])) { if (v === p + 1) { p = v; continue; } parts.push(s === p ? `${s}` : `${s}-${p}`); s = p = v; } (res[b] ??= []).push(`${c}:${parts.join(",")}`); } return Object.entries(res).map(([b, l]) => `${b} ${l.join(";")}`); };
const entries = tr.entries.map((e) => {
  const p = map.people[e.personId]; const keys = expand(p.ranges);
  const groups = { person: [], collective: [], pending: [] };
  for (const vk of keys) { const k = `${vk}:${e.personId}`; if (pending.has(k)) groups.pending.push(vk); else groups[status.get(k) ?? "person"].push(vk); }
  return { id: e.id, nameZh: e.nameZh, kindZh: e.kindZh, personId: e.personId, personLabel: e.personLabel,
    counts: { person: groups.person.length, collective: groups.collective.length, pending: groups.pending.length, total: keys.length },
    person: compress(groups.person), collective: compress(groups.collective), pending: compress(groups.pending),
    noteZh: /^G/.test(e.personId) && e.kindZh.startsWith("支派") ? "此条目指向新约人物，条目分类本身待人工核对。" : undefined };
});
writeFileSync(join(root, "data/figure-tribes-regions-split.json"), JSON.stringify({ schema: "figure-tribes-regions-split-v1", noteZh: "支派/地区逐节拆分：person=个人用法；collective=支派、民族、地区或另一位同名者（两遍判读一致）；pending=仍待人工复核，不上线。只覆盖对应人物条目在对照表里列出的节，其余同名用法（如别的人物条目、地名条目）不在这里。", entries }, null, 0));
for (const e of entries) console.log(e.nameZh, JSON.stringify(e.counts));
