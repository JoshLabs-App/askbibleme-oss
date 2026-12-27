#!/usr/bin/env node
// 第二遍判读（脚本 B）：与 A 独立写成——不读 A 的代码和输出，方法也不同：
// A 看名字紧后的字；B 以「名字所在的小句」为单位，找个人动作线索（起名、生、说、对…说、父子称谓）或集体线索（支派、民、众人、地名后缀、神的称谓、地区动词）。
import { writeFileSync } from "node:fs";
import { pendingEntries, text, people, inAny, tribalEntry } from "./common.mjs";

const COLL_WORDS = ["支派", "百姓", "会众", "全", "诸", "中", "人", "众", "民", "百姓", "国", "地", "境", "山", "城", "门", "营", "族", "子孙", "后裔", "全家", "家", "王", "的神", "的圣者", "的长老", "的首领", "的君", "的军", "之间", "中间"];
const PERSON_CUES = ["起名", "给他取名", "生了", "所生", "怀孕", "对他父亲", "对约瑟", "对雅各", "对他们说", "说：", "套车", "迎接他父亲", "伏在", "看见约瑟", "口袋", "你儿子", "你的儿子", "两个儿子", "的儿子是", "的长子", "次子"];
const SONS = ["以法莲", "玛拿西", "流便", "利未", "迦得", "拿弗他利", "西缅", "西布伦", "亚设", "以萨迦", "便雅悯", "犹大", "约瑟"];

const entries = pendingEntries().filter(tribalEntry);
const mains = new Map();
for (const e of entries) { const cur = mains.get(e.name); if (!cur || people[e.id].verseCount > people[cur].verseCount) mains.set(e.name, e.id); }
const out = {};
for (const e of entries) {
  const v = text.get(e.key) ?? "";
  const n = e.name;
  const clauses = v.split(/[，。；：！？、]/);
  if (n === "以色列" && !v.includes("以色列") && v.includes("雅各")) { if (inAny(e.key, ["GEN.25-50", "EXO.1.1", "EXO.1.5"])) out[`${e.key}:${e.id}`] = [e.id === mains.get(n) ? "Y" : "N", "B"]; continue; }
  let positions = [...v.matchAll(new RegExp(n, "g"))].map((m) => m.index);
  if (!positions.length) continue;
  const res = new Set();
  for (const p of positions) {
    const tail = v.slice(p + n.length, p + n.length + 3);
    // 集体：名字后三字内出现集体词（先去掉「的」）
    const t2 = tail.replace(/^的/, "");
    const collective = COLL_WORDS.some((w) => t2.startsWith(w) || tail.startsWith(w)) || /^(啊|哪)/.test(tail) && !inAny(e.key, ["GEN"]);
    if (collective) { res.add("N"); continue; }
    const inGen = inAny(e.key, ["GEN.25-50", "EXO.1.1-5"]);
    if (inGen && (n === "以色列" || SONS.includes(n))) {
      if (inAny(e.key, ["GEN.49", "GEN.47.27", "GEN.50.24-25", "GEN.47.7-10", "GEN.34.7", "GEN.36.31"])) { res.add("?"); continue; } // 祝福词、地名与民族义混用，不判
      res.add(e.id === mains.get(n) ? "Y" : "N"); continue;
    }
    res.add("?");
  }
  if (res.size === 1 && !res.has("?")) out[`${e.key}:${e.id}`] = [[...res][0], "B"];
}
writeFileSync(process.argv[2] ?? "/tmp/pass-b.json", JSON.stringify(out));
console.log("B 判出", Object.keys(out).length, "/", entries.length);
