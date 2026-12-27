/**
 * 人物卡骨架 + 支派/地区条目（事项 141 第二阶段第 1 批）。读 data/figure-name-map.json 与 data/figure-name-map-review.json，
 * 写 data/figure-cards-skeleton.json（每个人一张骨架：名字、同名区分、出现经文、审查状态）和 data/figure-tribes-regions.json（支派/地区单独条目）。
 * 先 npm run review:figures 再跑本脚本。publishable=true 的才可进入后续上线批次：名字已定、同名已区分、本人所有节位置两遍一致。
 */
import fs from "node:fs";
const map = JSON.parse(fs.readFileSync("data/figure-name-map.json", "utf8"));
const rev = JSON.parse(fs.readFileSync("data/figure-name-map-review.json", "utf8"));
const rules = JSON.parse(fs.readFileSync("data/figure-name-map-review-rules.json", "utf8"));
const pend = {};
for (const [reason, list] of Object.entries(rev.pending)) for (const x of list) { const id = x.split(":")[1].split("|")[0]; (pend[id] ??= {})[reason] = (pend[id][reason] ?? 0) + 1; }
const collective = new Set(rules.collective);
// 逐条判读（第2批）判为「不是本人」的节：对照表 ranges 里仍带着，须扣除；有这类节的人先不可上线
const excl = {};
if (fs.existsSync("data/figure-adjudication.json")) for (const g of Object.values(JSON.parse(fs.readFileSync("data/figure-adjudication.json", "utf8")).groups)) for (const e of g.N) { const [k, id] = e.split(":"); (excl[id] ??= []).push(k); }
const cards = Object.values(map.people).map((p) => {
  const pending = pend[p.id] ?? {};
  const pendingN = Object.values(pending).reduce((a, b) => a + b, 0);
  const name = p.label ?? p.nameZh;
  const needsDistinct = (p.sameName ?? []).length > 0 && !p.distinguishZh;
  const isCollective = collective.has(p.cuvName ?? p.nameZh);
  const reasons = [];
  if (!p.nameZh) reasons.push("和合本叫法未定");
  if (needsDistinct) reasons.push("同名未区分");
  if (isCollective) reasons.push("与支派/国/地同名，用法未分");
  if (pendingN) reasons.push(`有 ${pendingN} 个节位置待复核`);
  if (excl[p.id]) reasons.push(`ranges 里有 ${excl[p.id].length} 个节已判定不是本人（支派/民族/地区或另一同名者），须扣除后再核`);
  return { id: p.id, nameZh: name ?? "", nameEn: p.nameEn, kindZh: p.kindZh ?? "", first: p.first, ranges: p.ranges, verseCount: p.verseCount, sameName: p.sameName ?? [], distinguishZh: p.distinguishZh ?? "", distinguishFrom: p.distinguishFrom ?? "", disputes: p.disputes ?? [], card: p.figure ?? null, reviewPending: pendingN, excludedVerses: excl[p.id] ?? [], publishable: reasons.length === 0, blockedBy: reasons };
});
fs.writeFileSync("data/figure-cards-skeleton.json", JSON.stringify({ schema: "figure-cards-skeleton-v1", noteZh: "全部人物卡骨架。publishable=false 的有 blockedBy 原因，不上线。", stats: { total: cards.length, publishable: cards.filter((c) => c.publishable).length, hasCard: cards.filter((c) => c.card).length }, cards }, null, 1).replace(/\n {4}/g, " ").replace(/\n {3}\}/g, " }") + "\n");
// 支派 / 地区 / 国：同一个名字既是人名又是支派或地名，单独成条，不与个人混
const NATIONS = new Set(["摩押", "亚扪", "以东", "亚兰", "迦南", "埃及", "示巴"]);
const pick = (n) => Object.values(map.people).filter((p) => (p.cuvName ?? p.nameZh) === n).sort((a, b) => b.verseCount - a.verseCount)[0];
const entries = [];
for (const n of rules.collective) {
  const p = pick(n);
  if (!p) continue;
  entries.push({ id: `${NATIONS.has(n) ? "nation" : "tribe"}:${p.id}`, nameZh: n, kindZh: NATIONS.has(n) ? "邦国/地区" : n === "以色列" ? "民族/国家（同时是雅各的别名）" : n === "犹大" ? "支派/国家（犹大国）" : "支派", personId: p.id, personLabel: p.label ?? p.nameZh, personNoteZh: `作为个人的「${n}」是上述人物条目；经文里作支派、国、地方使用的节，尚未与个人用法逐节分开。`, personRanges: p.ranges, status: "待人工复核：个人用法与支派/地区用法未逐节分开，不上线" });
}
fs.writeFileSync("data/figure-tribes-regions.json", JSON.stringify({ schema: "figure-tribes-regions-v1", noteZh: "JOSHUA 2026-12-22 定：支派、地区单独建条目，不和人物混。本批先建条目与对应的个人，逐节拆分在后续批次。", entries }, null, 1) + "\n");
console.log(`骨架 ${cards.length}，可上线 ${cards.filter((c) => c.publishable).length}；支派/地区条目 ${entries.length}`);
