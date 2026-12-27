#!/usr/bin/env node
// 合并两遍核对结果 → data/figure-ext-cards.json。A、B 都 Y 才收；其余进 pending 人工复核。
import { readFileSync, writeFileSync } from "node:fs";
import { cardVerses } from "./lib.mjs";
import { compactRefs } from "./compact.mjs";
import { map, people, verified, text, nameOf, refZh, loadKin, readJson, bookName, bookOf, cmpVk } from "./lib.mjs";
const load = (p) => new Map(readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => { const o = JSON.parse(l); return [o.key, o]; }));
const A = load("/tmp/figext/A.jsonl"), B = load("/tmp/figext/B.jsonl");
import { existsSync } from "node:fs";
const C = existsSync("/tmp/figext/C.jsonl") ? load("/tmp/figext/C.jsonl") : null;
const tasks = JSON.parse(readFileSync("/tmp/figext/tasks.json", "utf8"));
const scope = JSON.parse(readFileSync("/tmp/figext/scope.json", "utf8"));
const { sexOf } = loadKin();
const ZH = { father: "父亲", mother: "母亲" };
const claims = new Map(); // id|rel|to -> {ev:[], dis:[]}
const audit = {};
for (const t of tasks) {
  const a = A.get(t.key)?.ans ?? "-", b = B.get(t.key)?.ans ?? "-";
  const ck = `${t.id}|${t.rel}|${t.to}`;
  const c = claims.get(ck) ?? claims.set(ck, { t, ok: [], other: [] }).get(ck);
  if (a === "Y" && b === "Y") { c.ok.push(t.vk); }
  else c.other.push(`${t.vk} A=${a} B=${b}`);
}
// 同一人两个不同的父亲/母亲 → 都不收
const byRel = new Map();
for (const [ck, c] of claims) if (c.ok.length && (c.t.rel === "father" || c.t.rel === "mother")) { const k = `${c.t.id}|${c.t.rel}`; (byRel.get(k) ?? byRel.set(k, []).get(k)).push(ck); }
const conflict = new Set([...byRel.values()].filter((l) => l.length > 1).flat());
if (C) for (const [ck, c] of claims) if (c.ok.length) {
  const k = `${ck}|${c.ok[0]}`;
  if (C.get(k)?.ans !== "Y") { c.other.push(`${c.ok[0]} 终审=${C.get(k)?.ans ?? "-"}`); c.ok = []; }
}
for (const [ck, c] of claims) if (c.ok.length) audit[`${ck}|${c.ok[0]}`] = C ? { A: "Y", B: "Y", C: "Y" } : { A: "Y", B: "Y" };
const pending = { claims: [], persons: [] };
const rels = new Map();
for (const [ck, c] of claims) {
  const t = c.t;
  if (conflict.has(ck)) { pending.claims.push({ claim: ck, why: "同一人出现两个不同的父/母" }); const _ = 0; delete audit[`${ck}|${c.ok[0]}`]; continue; }
  if (!c.ok.length) { pending.claims.push({ claim: ck, why: "两遍不一致或经文没明写：" + c.other.join("；") }); continue; }
  const vk = c.ok[0];
  (rels.get(t.id) ?? rels.set(t.id, []).get(t.id)).push({ rel: t.rel, relZh: t.word, id: t.to, nameZh: t.rName, ref: refZh(vk), vk, key: `${ck}|${vk}` });
}
const relOrder = { father: 0, mother: 1, spouse: 2, child: 3 };
const cards = [];
const phrase = (id) => {
  const r = (rels.get(id) ?? []).slice().sort((a, b) => relOrder[a.rel] - relOrder[b.rel])[0];
  return r ? `其${r.relZh}是${r.nameZh}` : null;
};
for (const { id, tier } of scope) {
  const p = people[id], v = cardVerses(id);
  if (nameOf(p).length < 2) { pending.persons.push({ id, why: "和合本叫法只有一个字，无法在经文里核对名字" }); continue; }
  if (!v.length) { pending.persons.push({ id, why: "已核对节里都没有字面出现该名字（多为代词指代）" }); continue; }
  const rl = (rels.get(id) ?? []).sort((a, b) => relOrder[a.rel] - relOrder[b.rel] || cmpVk(a.vk, b.vk));
  const curated = p.distinguishFrom === "curated" ? p.distinguishZh : "";
  const dis = rl.length ? rl.slice(0, 2).map((r) => `其${r.relZh}是${r.nameZh}`).join("，") : curated || "";
  const sameName = (p.sameName ?? []).map((o) => {
    const q = people[o]; if (!q) return null;
    const note = phrase(o) ?? (q.distinguishFrom === "curated" ? q.distinguishZh : "") ?? "";
    const ov = verified.get(o);
    return { id: o, nameZh: q.label ?? q.nameZh, note: note || (ov?.length ? `出处如 ${refZh(ov[0])}` : "出处待复核") };
  }).filter(Boolean);
  const card = { id, tier, nameZh: nameOf(p), nameEn: p.nameEn, sex: sexOf.get(id) ?? "", distinguish: dis || (tier === "same-name" ? "仅能以出处区分" : ""), sameName, relatives: rl.map(({ rel, relZh, id: rid, nameZh, ref, key }) => ({ rel, relZh, id: rid, nameZh, ref, key })), refs: compactRefs(v), verseCount: v.length };
  if (tier === "same-name" && !sameName.length) { pending.persons.push({ id, why: "同名者对照缺失" }); continue; }
  cards.push(card);
}
const stats = { cards: cards.length, sameName: cards.filter((c) => c.tier === "same-name").length, genealogy: cards.filter((c) => c.tier === "genealogy").length, withRelatives: cards.filter((c) => c.relatives.length).length, relatives: cards.reduce((s, c) => s + c.relatives.length, 0), claimsPending: pending.claims.length };
writeFileSync("data/figure-ext-cards.json", JSON.stringify({ schema: "figure-ext-cards-v1", noteZh: "事项 141 三档之「同名组人名卡」「族谱最简人名卡」。只写：名字、同名区分、亲属（经文两遍独立核对）、出处节；不写生平不写神学。出处节只含对照表已两遍核对的节；亲属线索来自 TIPNR，只有「经文本身明写」且两遍独立会话都判 Y 才收，其余在 pending。", stats, cards, audit, pending }, null, 1) + "\n");
console.log(JSON.stringify(stats));
