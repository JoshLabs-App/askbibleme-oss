#!/usr/bin/env node
// 定范围 + 出亲属核对题。输出 /tmp/figext/{scope,tasks}.json（不进仓库）。
import { mkdirSync, writeFileSync } from "node:fs";
import { map, people, verified, mainIds, text, loadKin, relWord, nameOf, forms, cmpVk, refZh } from "./lib.mjs";
mkdirSync("/tmp/figext", { recursive: true });
const { kin, sexOf } = loadKin();
const KIN = /生|儿子|女儿|子|兄|弟|父|母|妻|妾|孙|后裔|姐|妹/;
const allVk = new Map(); // id -> all vk（含待复核）
for (const [vk, ids] of Object.entries(map.verses)) for (const id of ids) (allVk.get(id) ?? allVk.set(id, []).get(id)).push(vk);
const scope = [];
const skip = { noName: 0, main: 0, hasCard: 0, noVerified: 0, other: 0 };
for (const p of Object.values(people)) {
  if (mainIds.has(p.id)) { skip.main++; continue; }
  if (p.figure) { skip.hasCard++; continue; }
  if (!p.nameZh) { skip.noName++; continue; }
  const v = verified.get(p.id) ?? [];
  if (!v.length) { skip.noVerified++; continue; }
  let tier = null;
  if ((p.sameName ?? []).length) tier = "same-name";
  else if ((allVk.get(p.id) ?? []).every((vk) => KIN.test(text.get(vk) ?? "") && (map.verses[vk] ?? []).length >= 2)) tier = "genealogy";
  if (!tier) { skip.other++; continue; }
  scope.push({ id: p.id, tier });
}
// 亲属题：证据节必须是双方都已核对的节
const tasks = [];
for (const { id } of scope) {
  const p = people[id], vp = new Set(verified.get(id));
  for (const { rel, to } of kin.get(id) ?? []) {
    const r = people[to]; if (!r || !r.nameZh || to === id) continue;
    const vr = new Set(verified.get(to) ?? []);
    const both = [...vp].filter((vk) => vr.has(vk)).sort(cmpVk);
    const pf = forms(p), rf = forms(r);
    const ev = both.filter((vk) => pf.some((f) => text.get(vk).includes(f)) && rf.some((f) => text.get(vk).includes(f))).slice(0, 3);
    for (const vk of ev) {
      const [b, c, v] = vk.split(".");
      const t = (d) => text.get(`${b}.${c}.${+v + d}`) ?? "";
      tasks.push({ key: `${id}|${rel}|${to}|${vk}`, id, rel, to, vk, ref: refZh(vk), pName: nameOf(p), rName: nameOf(r), word: relWord(rel, sexOf.get(to)), ctx: { m1: t(-1), cur: t(0), p1: t(1) } });
    }
  }
}
writeFileSync("/tmp/figext/scope.json", JSON.stringify(scope));
writeFileSync("/tmp/figext/tasks.json", JSON.stringify(tasks));
const cnt = (t) => scope.filter((s) => s.tier === t).length;
console.log("scope", scope.length, "same-name", cnt("same-name"), "genealogy", cnt("genealogy"), "skip", JSON.stringify(skip), "tasks", tasks.length, "persons-with-tasks", new Set(tasks.map((t) => t.id)).size);
