#!/usr/bin/env node
// 第一遍判读（脚本 A）：支派 / 国 / 地区 与个人同名。输出 /tmp 或 --out 文件：{ "KEY:ID": [判定, 依据编号] }。
// 判定 Y = 本节这个名字就是该条目的个人；N = 不是该个人（支派/民族/地区或另一人）；缺省 = 判不了，留待人工复核。
import { writeFileSync } from "node:fs";
import { pendingEntries, text, people, inAny, tribalEntry } from "./common.mjs";
import { RULES_BASIS } from "./basis.mjs";

// 名字后紧跟这些字，指集体（支派、民族、地区、王国），不指个人
const COLL_AFTER = /^(百姓|会众|的(百姓|会众)|支派|半支派|人|众人|众|全|族|子孙|后裔|营|山地|山|地|境|门|国|王|家|中|各|城|省|的(地|境|众|各|子孙|人|支派|山|城|王|军|首领|长老|君|诸|百姓|门|民|全|家|神|圣者|列王|国)|列王|诸|民|军|会|圣|神|之地|一带|所有)/;
// 名字前紧跟这些字，指集体
const COLL_BEFORE = /(属|众|全|半|整个|一|各|那|所有)$/;
const PERSON_RANGES = {
  // 十二支派之祖作为个人出场的叙事与家谱位置（创世记 29–48 叙事、出埃及记 1:2-5 名单），创 49 祝福词与民数记族谱不在此内
  sons: ["GEN.29", "GEN.30", "GEN.35", "GEN.37", "GEN.38", "GEN.39", "GEN.41.50-52", "GEN.42", "GEN.43", "GEN.44", "GEN.45", "GEN.46", "GEN.48", "GEN.50.23", "EXO.1.2-5"],
};
const SONS = new Set(["以法莲", "玛拿西", "流便", "利未", "迦得", "拿弗他利", "西缅", "西布伦", "亚设", "以萨迦", "便雅悯", "犹大", "约瑟"]);

const isMainId = (id, ids) => id === [...ids].sort((a, b) => people[b].verseCount - people[a].verseCount)[0];
function classify(name, key, id, ids) {
  const v = text.get(key) ?? "";
  // 「以色列」条目在创世记里多以「雅各」称呼：25–50 章（及出1:1,5）里的「雅各」就是这位族长
  if (name === "以色列" && !v.includes("以色列") && v.includes("雅各") && inAny(key, ["GEN.25-50", "EXO.1.1", "EXO.1.5"])) return [isMainId(id, ids) ? "Y" : "N", "A-jacob-gen"];
  const occ = [...v.matchAll(new RegExp(name, "g"))];
  if (!occ.length) return null;
  const biggest = [...ids].sort((a, b) => people[b].verseCount - people[a].verseCount)[0];
  const isMain = id === biggest;
  const verdicts = new Set();
  const basis = new Set();
  for (const m of occ) {
    const after = v.slice(m.index + name.length, m.index + name.length + 4);
    const before = v.slice(Math.max(0, m.index - 3), m.index);
    if (COLL_AFTER.test(after) || (COLL_BEFORE.test(before) && !/^(说|对|就|的父|的母)/.test(after))) { verdicts.add("N"); basis.add("A-coll"); continue; }
    if (name === "以色列" && /(民|百姓)$/.test(before)) { verdicts.add("N"); basis.add("A-coll"); continue; }
    if (name === "以色列" && inAny(key, ["GEN.25-50", "EXO.1.1", "EXO.1.5"])) { verdicts.add(isMain ? "Y" : "N"); basis.add("A-israel-gen"); continue; }
    if (SONS.has(name) && inAny(key, PERSON_RANGES.sons)) { verdicts.add(isMain ? "Y" : "N"); basis.add("A-son-narr"); continue; }
    verdicts.add("?");
  }
  if (verdicts.has("?") || verdicts.size !== 1) return null;
  return [[...verdicts][0], [...basis].sort().join("+")];
}

const entries = pendingEntries().filter(tribalEntry);
const byName = new Map();
for (const e of entries) (byName.get(e.name) ?? byName.set(e.name, new Set()).get(e.name)).add(e.id);
const out = {};
for (const e of entries) {
  // 以东、迦南、亚兰、摩押、示巴、但、拉玛：只在名字后接集体词时判 N，其余留待复核
  const r = classify(e.name, e.key, e.id, byName.get(e.name));
  if (r) out[`${e.key}:${e.id}`] = r;
}
const outFile = process.argv[2] ?? "/tmp/pass-a.json";
writeFileSync(outFile, JSON.stringify(out));
console.log("A 判出", Object.keys(out).length, "/", entries.length);
