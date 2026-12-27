/** 主要人物名单（事项 141，JOSHUA 2026-12-22 定「约 120–150 位」）：现有人物卡 + 出场节数高的 + 救恩历史关键人物。写 data/figure-main-people.json 与 docs/figure-main-people.md */
import fs from "node:fs";
const map = JSON.parse(fs.readFileSync("data/figure-name-map.json", "utf8"));
const rules = JSON.parse(fs.readFileSync("data/figure-name-map-review-rules.json", "utf8"));
const coll = new Set(rules.collective.filter((n) => !["雅各", "约瑟"].includes(n)));
const P = Object.values(map.people);
// 人工加入：救恩历史里的位置（新约使徒与同工、家谱与先祖、重要妇女），依据写明
const MANUAL = {
  "G2385G": "十二使徒，西庇太的儿子，徒12 第一位殉道的使徒", "G0066": "", 
};
const keyNames = { 安得烈: "十二使徒，彼得的兄弟", 多马: "十二使徒", 巴多罗买: "十二使徒", 撒罗米: "十字架旁与坟墓前的妇女", 约亚拿: "供给耶稣的妇女，坟墓前的妇女", 马可: "福音书作者约翰马可，保罗同工", 路加: "路加福音、使徒行传作者，保罗同工", 西拉: "保罗同工", 亚波罗: "亚历山大来的传道人", 百夫长: "", 以撒: "", 亚伯: "" };
const chosen = new Map();
const why = (p, t) => chosen.set(p.id, [...(chosen.get(p.id) ?? []), t]);
for (const p of P) { if (p.figure) why(p, "现有人物卡"); }
for (const p of P) { const nm = p.cuvName ?? p.nameZh; if (!p.figure && p.verseCount >= 25 && !coll.has(nm)) why(p, `出场 ${p.verseCount} 节`); }
for (const p of P) { const nm = p.cuvName ?? p.nameZh; if (!p.figure && keyNames[nm] && p.verseCount >= 3 && /^G/.test(p.id)) why(p, keyNames[nm]); }
// 同名组：所有已入选者的同名者里，新约出场 ≥8 节的一并入选（防同名认错）
for (const p of P) for (const q of (p.sameName ?? [])) { const o = map.people[q]; if (chosen.has(p.id) && o && !chosen.has(q) && /^G/.test(q) && o.verseCount >= 8) why(o, `与「${p.label ?? p.nameZh}」同名，新约 ${o.verseCount} 节`); }
const list = [...chosen.entries()].map(([id, reasons]) => { const p = map.people[id]; return { id, nameZh: p.label ?? p.nameZh ?? p.nameEn, kindZh: p.kindZh ?? "", verseCount: p.verseCount, testament: /^G/.test(id) ? "新约" : "旧约", card: p.figure ?? null, reasons }; }).sort((a, b) => (a.testament === b.testament ? b.verseCount - a.verseCount : a.testament === "旧约" ? -1 : 1));
fs.writeFileSync("data/figure-main-people.json", JSON.stringify({ schema: "figure-main-people-v1", count: list.length, list }, null, 1) + "\n");
const row = (x) => `${x.nameZh}（${x.verseCount}）`;
const md = `# 主要人物名单（事项 141，待 JOSHUA 过目）\n\n共 **${list.length}** 位，由 \`node tools/gen-figure-main-people.mjs\` 生成（\`data/figure-main-people.json\`）。入选依据：① 现有 134 张人物卡（对上 132 人）；② 非支派名且出场 ≥25 节；③ 救恩历史关键的使徒、同工与妇女（安得烈、多马、巴多罗买、撒罗米、约亚拿、马可、路加、西拉、亚波罗等，出场 ≥3 节）；④ 与已入选者同名的新约人物（≥8 节，防同名认错）。括号内是出场节数。\n\n生平故事与神学总结的第一批改为这份名单，仍按每批过三道门禁。\n\n## 旧约（${list.filter((x) => x.testament === "旧约").length}）\n${list.filter((x) => x.testament === "旧约").map(row).join("、")}\n\n## 新约（${list.filter((x) => x.testament === "新约").length}）\n${list.filter((x) => x.testament === "新约").map(row).join("、")}\n`;
fs.writeFileSync("docs/figure-main-people.md", md);
console.log(list.length, "旧", list.filter((x) => x.testament === "旧约").length);
