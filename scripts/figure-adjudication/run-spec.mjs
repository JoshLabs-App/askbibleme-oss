// 同名多人：执行 A 或 B 的规格，输出 { "KEY:ID": [Y|N, 依据] }。
import { writeFileSync } from "node:fs";
import { pendingEntries, text, inAny, tribalEntry } from "./common.mjs";
const which = process.argv[2];
const { SPEC_A } = await import("./specs-a.mjs");
const { SPEC_B } = await import("./specs-b.mjs");
const entries = pendingEntries().filter((e) => e.reason.startsWith("同名") && !tribalEntry(e));
const byKeyName = new Map();
for (const e of entries) { const k = `${e.key}|${e.name}`; (byKeyName.get(k) ?? byKeyName.set(k, []).get(k)).push(e); }
const winText = (key) => { const [b, c, v] = key.split("."); return [-3, -2, -1, 0, 1, 2, 3].map((d) => text.get(`${b}.${c}.${+v + d}`) ?? "").join(""); };
const hitA = (name, key) => (SPEC_A[name] ?? []).filter((s) => inAny(key, s.where) && !(s.not && inAny(key, s.not))).map((s) => s.id);
const hitB = (name, key) => {
  const v = text.get(key) ?? "", w = winText(key);
  return (SPEC_B[name] ?? []).filter((s) => {
    if (s.verse && !new RegExp(s.verse).test(v) && !(s.win && new RegExp(s.win).test(w) && !s.verse)) return false;
    if (s.win && !new RegExp(s.win).test(w)) return false;
    if (s.neg && new RegExp(s.neg).test(w)) return false;
    if (s.negVerse && new RegExp(s.negVerse).test(v)) return false;
    return true;
  }).map((s) => s.id);
};
const out = {};
for (const [k, es] of byKeyName) {
  const name = es[0].name, key = es[0].key;
  const forms = name === "耶稣" ? /耶稣|基督/ : new RegExp(name);
  if (!forms.test(text.get(key) ?? "")) continue;
  const hits = which === "A" ? hitA(name, key) : hitB(name, key);
  if (hits.length !== 1) continue;
  const spec = (which === "A" ? SPEC_A : SPEC_B)[name];
  for (const e of es) out[`${e.key}:${e.id}`] = [e.id === hits[0] ? "Y" : "N", which === "A" ? `A-spec:${name}:${hits[0]}` : `B-spec:${name}:${hits[0]}`];
}
writeFileSync(`/tmp/spec-${which}.json`, JSON.stringify(out));
console.log(which, Object.keys(out).length);
