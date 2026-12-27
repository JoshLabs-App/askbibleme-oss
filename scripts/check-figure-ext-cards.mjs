#!/usr/bin/env node
/**
 * 同名组人名卡 + 族谱最简人名卡门禁（事项 141）：data/figure-ext-cards.json
 * 卡片只能有：名字、同名区分、亲属、出处节。逐项复核：
 *  人物在对照表且不是主要人物；出处节 = 对照表「已核对」节（扣除待复核与判为非本人）且经文里有该名字；
 *  同名者与对照表一致；亲属的证据节双方都已核对、两个名字都在该节、且有两遍独立核对记录（A、B 都 Y）；
 *  区分句只能由已收亲属或人工区分生成；不得出现生平、神学字段。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cardVerses, people, verified, mainIds, text, forms, nameOf, refZh, root } from "./figure-ext-cards/lib.mjs";

const data = JSON.parse(readFileSync(join(root, "data/figure-ext-cards.json"), "utf8"));
const bad = [];
const err = (c, m) => bad.length < 60 && bad.push(`${c?.nameZh ?? ""}(${c?.id}): ${m}`);
const KEYS = new Set(["id", "tier", "nameZh", "nameEn", "sex", "distinguish", "sameName", "relatives", "refs", "verseCount"]);
const RELS = { father: "父亲", mother: "母亲", spouse: ["妻子", "丈夫"], child: ["儿子", "女儿"] };
const ORDER = { father: 0, mother: 1, spouse: 2, child: 3 };
const FORBID = /生平|神学|教会传统|一般认为|传统上|象征|预表/;
const has = (vk, p) => forms(p).some((f) => (text.get(vk) ?? "").includes(f));
// 与 merge.mjs 同一套紧凑写法，用于复算
const { compactRefs } = await import("./figure-ext-cards/compact.mjs");
if (data.schema !== "figure-ext-cards-v1") bad.push("schema 不对");
const seen = new Set();
let relCount = 0;
for (const c of data.cards) {
  const p = people[c.id];
  if (!p) { err(c, "不在对照表"); continue; }
  if (seen.has(c.id)) err(c, "重复"); seen.add(c.id);
  for (const k of Object.keys(c)) if (!KEYS.has(k)) err(c, `不允许的字段 ${k}`);
  if (mainIds.has(c.id) || p.figure) err(c, "已有人物页/主要人物，不归本文件");
  if (!["same-name", "genealogy"].includes(c.tier)) err(c, "tier 非法");
  if (c.nameZh !== nameOf(p)) err(c, "名字与对照表不一致");
  const v = cardVerses(c.id);
  if (!v.length) err(c, "没有已核对的节");
  if (c.refs !== compactRefs(v) || c.verseCount !== v.length) err(c, "出处节与对照表已核对节不一致（对照表或判读变过，需重跑 merge）");
  if (nameOf(p).length < 2) err(c, "单字叫法不收");
  const sn = new Set(p.sameName ?? []);
  if (c.tier === "same-name" && !sn.size) err(c, "同名组卡但对照表无同名者");
  if (c.tier === "genealogy" && sn.size) err(c, "族谱最简卡不能有同名者");
  if (c.sameName.length !== sn.size || c.sameName.some((s) => !sn.has(s.id) || !s.note)) err(c, "同名者清单与对照表不一致或缺区分说明");
  const fm = new Map();
  let prev = -1;
  for (const r of c.relatives) {
    relCount++;
    const q = people[r.id];
    if (!q || !RELS[r.rel]) { err(c, `亲属 ${r.id} 非法`); continue; }
    if (ORDER[r.rel] < prev) err(c, "亲属顺序不对"); prev = ORDER[r.rel];
    const [, , , vk] = r.key.split("|");
    if (r.key.split("|").slice(0, 3).join("|") !== `${c.id}|${r.rel}|${r.id}`) err(c, `亲属 key 对不上 ${r.key}`);
    if (!(verified.get(c.id) ?? []).includes(vk) || !(verified.get(r.id) ?? []).includes(vk)) err(c, `亲属 ${r.nameZh} 的证据节 ${vk} 双方未都核对`);
    if (!has(vk, p) || !has(vk, q)) err(c, `亲属 ${r.nameZh} 的证据节里没有两个名字`);
    if (r.nameZh !== nameOf(q) || r.ref !== refZh(vk)) err(c, `亲属 ${r.nameZh} 名字或出处对不上`);
    const a = data.audit[r.key];
    if (!a || a.A !== "Y" || a.B !== "Y" || a.C !== "Y") err(c, `亲属 ${r.nameZh} 缺三遍独立核对记录`);
    const w = RELS[r.rel]; if (!(Array.isArray(w) ? w : [w]).includes(r.relZh)) err(c, `亲属称谓 ${r.relZh} 与关系不符`);
    if (r.rel === "father" || r.rel === "mother") { if (fm.has(r.rel)) err(c, `两个${r.relZh}`); fm.set(r.rel, 1); }
  }
  const auto = c.relatives.slice(0, 2).map((r) => `其${r.relZh}是${r.nameZh}`).join("，");
  const curated = p.distinguishFrom === "curated" ? p.distinguishZh : "";
  const okDis = c.relatives.length ? c.distinguish === auto : c.distinguish === curated || (c.tier === "same-name" && c.distinguish === "仅能以出处区分") || (c.tier === "genealogy" && c.distinguish === "");
  if (!okDis) err(c, `区分句不是由已收亲属/人工区分生成：${c.distinguish}`);
  for (const s of [c.distinguish, ...c.sameName.map((x) => x.note)]) if (FORBID.test(s)) err(c, "出现生平/神学用语");
}
const s = data.stats;
if (s.cards !== data.cards.length || s.relatives !== relCount) bad.push("stats 与内容不一致");
const orphan = Object.keys(data.audit).filter((k) => !data.cards.some((c) => c.relatives.some((r) => r.key === k)));
if (orphan.length) bad.push(`审计记录里有未用于任何卡的 ${orphan.length} 条`);
if (bad.length) { console.error(`❌ 人名卡扩展门禁未通过：\n  ${bad.join("\n  ")}`); process.exit(1); }
console.log(`✅ 人名卡扩展门禁通过（${data.cards.length} 张：同名组 ${s.sameName}、族谱最简 ${s.genealogy}；亲属 ${relCount} 条均有三遍独立核对；待复核 ${data.pending.claims.length} 条亲属、${data.pending.persons.length} 人）`);
