#!/usr/bin/env node
/**
 * 待复核逐条判读（事项 141 第二阶段第2批）：合并「第一遍 A」与「第二遍 B（独立写成）」，只收两遍一致的判定；
 * 不一致或只有一遍判出的，一律留在待复核，不上线。输出 data/figure-adjudication.json。
 * 判定：Y = 本节这个名字就是该条目的个人；N = 不是（支派/民族/地区，或另一个同名的人）。
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SPEC_A } from "./figure-adjudication/specs-a.mjs";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const run = (f, ...a) => execFileSync("node", [join(root, "scripts/figure-adjudication", f), ...a], { encoding: "utf8" });
run("pass-a.mjs", "/tmp/adj-pass-a.json"); run("pass-b.mjs", "/tmp/adj-pass-b.json"); run("run-spec.mjs", "A"); run("run-spec.mjs", "B");
const load = (p) => JSON.parse(readFileSync(p, "utf8"));
const A = { ...load("/tmp/adj-pass-a.json"), ...load("/tmp/spec-A.json") };
const B = { ...load("/tmp/adj-pass-b.json"), ...load("/tmp/spec-B.json") };
const { REASONS, pendingEntries, tribalEntry } = await import("./figure-adjudication/common.mjs");
const reasonOf = new Map(pendingEntries().map((e) => [`${e.key}:${e.id}`, REASONS.indexOf(e.reason)]));
const groups = {};
let n = 0, disagree = 0;
for (const [k, a] of Object.entries(A)) {
  const b = B[k]; if (!b) continue;
  if (a[0] !== b[0]) { disagree++; continue; }
  const g = (groups[a[1]] ??= { r: reasonOf.get(k), Y: [], N: [] });
  g[a[0]].push(k); n++;
}
const basis = {
  "A-coll": "名字后紧跟「支派/人/众/子孙/地/王/家/的神」等集体词，或前有「属/众/半」，指支派、民族、地区，不指个人",
  "A-israel-gen": "「以色列」在创世记25–50章、出1:1,5 中无集体词跟随：叙述雅各改名后的个人（其余出现一律是民族）",
  "A-son-narr": "创世记29–48章、创50:23、出1:2-5 里十二支派之祖作为个人出场（起名、生子、说话、家谱名单）；创49 的祝福词与民数记族谱不在此内",
  "A-jacob-gen": "创世记25–50章、出1:1,5 里经文只写「雅各」的节：该族长本人（改名叫以色列的同一人）",
  "A-coll+A-israel-gen": "同上两条", "A-coll+A-son-narr": "同上两条",
};
for (const [name, list] of Object.entries(SPEC_A)) for (const s of list) basis[`A-spec:${name}:${s.id}`] = `${name}：${s.why}`;
const out = {
  schema: "figure-adjudication-v1",
  noteZh: "第一遍 A（我方逐名划定章节/集体词）与第二遍 B（独立写成，用经文字面线索）两遍一致才收；Y=是该个人，N=不是该个人（支派/民族/地区或另一同名者）。每组依据见 basis。不一致与只有一遍判出的留在待复核。",
  basis,
  stats: { resolved: n, disagree, onlyOnePass: Object.keys(A).length + Object.keys(B).length - 2 * n - 2 * disagree },
  groups,
};
const body = JSON.stringify(out, null, 0).replace(/\},"/g, '},\n"');
writeFileSync(join(root, "data/figure-adjudication.json"), body + "\n");
console.log(JSON.stringify(out.stats), "groups", Object.keys(groups).length);
