#!/usr/bin/env node
/**
 * 对照表「第二遍独立审查」（事项 141，JOSHUA 要求）。
 * 独立性：审查者只读和合本经文 + data/figure-name-map-review-rules.json 里的字面线索，重新判断「某节里的某个名字是谁」，
 *        不读第一遍对照表的节位置来做判断；判完才与第一遍对比。两遍不一致、或经文字面无法独立判定的，列入「待人工复核」，不上线。
 * 用法：node scripts/review-figure-map.mjs          写 data/figure-name-map-review.json
 *       node scripts/review-figure-map.mjs --check  只核对已存的审查结果与现算一致（给 npm run check 用）
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const mapRaw = read("data/figure-name-map.json");
const map = JSON.parse(mapRaw);
const rules = JSON.parse(read("data/figure-name-map-review-rules.json"));
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
const text = new Map(db.prepare("SELECT book_id b, chapter c, verse v, text t FROM verse").all().map((r) => [`${r.b}.${r.c}.${r.v}`, r.t.replace(/〔[^〕]*〕/g, "")]));
const lastVerse = new Map();
for (const k of text.keys()) { const [b, c, v] = k.split("."); const key = `${b}.${c}`; lastVerse.set(key, Math.max(lastVerse.get(key) ?? 0, +v)); }
const norm = (t) => t.replaceAll("麻风", "麻疯");

/* 位置匹配：BOOK / BOOK.c / BOOK.c.v / BOOK.c-d / BOOK.c.v-w */
const whereHit = (key, spec) => {
  const [b, c, v] = key.split("."); const [sb, sc, sv] = spec.split(".");
  if (b !== sb) return false;
  if (sc === undefined) return true;
  const cr = sc.split("-").map(Number);
  if (+c < cr[0] || +c > (cr[1] ?? cr[0])) return false;
  if (sv === undefined) return true;
  const vr = sv.split("-").map(Number);
  return +v >= vr[0] && +v <= (vr[1] ?? vr[0]);
};

/* ── 第二遍：不看对照表，只用经文字面线索判读 ── */
const judge = (name, key) => {
  const rs = rules.rules[name];
  if (!rs) return null;
  const v = text.get(key) ?? "";
  const [b, c, vn] = key.split(".");
  const win = [];
  for (let i = -3; i <= 3; i++) { const t = text.get(`${b}.${c}.${+vn + i}`); if (t) win.push(t); }
  const w = win.join("");
  const hit = [];
  for (const r of rs) {
    const reV = r.verse ? new RegExp(r.verse) : null, reW = r.window ? new RegExp(r.window) : null;
    let ok = reV || reW ? Boolean((reV && reV.test(v)) || (reW && reW.test(w))) : true;
    if (ok && r.where) ok = r.where.some((s) => whereHit(key, s));
    if (ok && r.notWhere && r.notWhere.some((s) => whereHit(key, s))) ok = false;
    if (!r.where && !reV && !reW) ok = false;
    if (ok && !hit.includes(r.id)) hit.push(r.id);
  }
  return hit;
};

/* ── 第一遍的结论（只在对比阶段读取） ── */
const first = new Map(); // key -> Map(nameZh -> Set(id))
const peopleByName = new Map();
for (const [id, p] of Object.entries(map.people)) {
  const nk = p.cuvName ?? p.nameZh;
  (peopleByName.get(nk) ?? peopleByName.set(nk, []).get(nk)).push(id);
}
for (const [key, ids] of Object.entries(map.verses)) {
  const m = new Map();
  for (const id of ids) { const n = map.people[id].cuvName ?? map.people[id].nameZh; if (!n) continue; (m.get(n) ?? m.set(n, new Set()).get(n)).add(id); }
  first.set(key, m);
}

const out = { passed: 0, pending: {}, omissions: {}, personCounts: {} };
const push = (reason, item) => ((out.pending[reason] ??= []).push(item));
const collective = new Set(rules.collective);
for (const [key, byName] of first) {
  const v = norm(text.get(key) ?? "");
  for (const [name, ids] of byName) {
    const members = peopleByName.get(name) ?? [];
    const nameForms = (id) => [map.people[id].cuvName ?? map.people[id].nameZh, ...(map.people[id].altZh ?? [])];
    // 第二遍判读
    const hits = judge(name, key);
    const present = [...ids].filter((id) => nameForms(id).some((f) => f && v.includes(f)));
    if (!present.length) { for (const id of ids) push("名字不在本节经文里", `${key}:${id}`); continue; }
    const group = members.length > 1 || collective.has(name);
    if (!group) { out.passed += ids.size; continue; }
    let hits2 = hits;
    if ((!hits2 || !hits2.length) && members.length > 1) {
      // 补充线索：本节及前后 1 节里出现了某个候选人的亲属名（父亲、配偶、子女），且只有一个候选人命中
      const [b, c, vn] = key.split(".");
      const w = [-1, 0, 1].map((d) => norm(text.get(`${b}.${c}.${+vn + d}`) ?? "")).join("");
      // 严格句式：「父名的儿子/女儿 + 本名」或「本名 + 父名的儿子/女儿」，亲属名不能只是出现在附近
      const cand = members.filter((id) => (map.people[id].relNames ?? []).some((r) => new RegExp(`${r}的(儿子|女儿|妻子|丈夫)[^，。；、]{0,3}${name}|${name}[^，。；、]{0,3}${r}的(儿子|女儿|妻子|丈夫)|${name}[，、]?${r}的`).test(w)));
      if (cand.length === 1 && ids.size === 1) hits2 = cand;
    }
    if (!hits2 || !hits2.length) { for (const id of ids) push(collective.has(name) && !hits ? "集体名称或同名组：经文字面无法独立判定" : "同名组：经文字面线索不足", `${key}:${id}`); continue; }
    const a = [...ids].sort().join(","), b = [...hits2].sort().join(",");
    if (a === b) out.passed += ids.size;
    else for (const id of ids) push(`两遍不一致`, `${key}:${id}|第二遍=${b}`);
  }
}
// 反向：经文里字面出现了对照表里有的人名（≥2 字），第一遍却没有在这一节收录
const names = [...peopleByName.keys()].filter((n) => n && n.length >= 2).sort((a, b) => b.length - a.length);
const re = new RegExp(names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
let missing = 0;
const missByName = {};
for (const [key, t] of text) {
  const seen = new Set();
  for (const m of norm(t).matchAll(re)) seen.add(m[0]);
  const have = first.get(key);
  for (const n of seen) if (!collective.has(n) && !have?.has(n)) { missing++; missByName[n] = (missByName[n] ?? 0) + 1; }
}
out.omissions = { total: missing, top: Object.entries(missByName).sort((a, b) => b[1] - a[1]).slice(0, 40) };
// 第二阶段第2批：逐条判读（data/figure-adjudication.json，A/B 两遍一致才收）已判定的条目，从待复核里扣除
const adjFiles = ["data/figure-adjudication.json", "data/figure-adjudication-claude.json"].filter((f) => existsSync(join(root, f)));
const adjRaw = adjFiles.length ? adjFiles.map((f) => read(f)).join("") : null;
const adjudicated = { confirmed: 0, excluded: 0 };
if (adjRaw) {
  const done = new Set();
  const rawPending = new Set(Object.values(out.pending).flat());
  for (const f of adjFiles) for (const g of Object.values(JSON.parse(read(f)).groups)) for (const v of ["Y", "N"]) for (const e of g[v]) {
    if (!rawPending.has(e)) { console.error(`❌ 判读文件 ${f} 里的 ${e} 不在待复核清单里（对照表或规则改过，需要重跑判读）`); process.exit(1); }
    if (done.has(e)) { console.error(`❌ ${e} 在判读文件里出现了两次`); process.exit(1); }
    done.add(e); adjudicated[v === "Y" ? "confirmed" : "excluded"]++;
  }
  for (const r of Object.keys(out.pending)) out.pending[r] = out.pending[r].filter((e) => !done.has(e));
}
const pendingTotal = Object.values(out.pending).reduce((s, l) => s + l.length, 0);
const result = {
  schema: "figure-name-map-review-v1",
  mapSha: createHash("sha256").update(mapRaw).digest("hex").slice(0, 16),
  rulesSha: createHash("sha256").update(read("data/figure-name-map-review-rules.json")).digest("hex").slice(0, 16),
  adjudicationSha: adjRaw ? createHash("sha256").update(adjRaw).digest("hex").slice(0, 16) : null,
  summary: { entries: map.stats.verseEntries, passed: out.passed, pending: pendingTotal, adjudicated, pendingByReason: Object.fromEntries(Object.entries(out.pending).map(([k, l]) => [k, l.length])), literalNameNotTabled: out.omissions.total },
  omissionsTop: out.omissions.top,
  pending: out.pending,
};
const file = "data/figure-name-map-review.json";
const body = JSON.stringify(result, (k, v) => v, 1);
if (process.argv.includes("--check")) {
  const saved = JSON.parse(read(file));
  const bad = [];
  if (saved.mapSha !== result.mapSha) bad.push("对照表已变，审查结果过期");
  if (saved.rulesSha !== result.rulesSha) bad.push("审查规则已变，审查结果过期");
  if ((saved.adjudicationSha ?? null) !== result.adjudicationSha) bad.push("逐条判读文件已变，审查结果过期");
  if (JSON.stringify(saved.summary) !== JSON.stringify(result.summary)) bad.push("现算结果与已存审查结果不一致");
  if (bad.length) { console.error(`❌ 对照表第二遍审查未通过：${bad.join("；")}。重跑 node scripts/review-figure-map.mjs 并看待复核清单`); process.exit(1); }
  console.log(`✅ 对照表第二遍审查在案：${result.summary.entries} 条，通过 ${result.summary.passed}，待人工复核 ${result.summary.pending}（这些不上线）`);
} else {
  writeFileSync(join(root, file), body + "\n");
  console.log(JSON.stringify(result.summary, null, 1));
}
