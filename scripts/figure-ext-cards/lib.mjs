// 人名卡共用：已核对节集合 V、节文本、TIPNR 亲属线索（只当线索，必须经文两遍核对才收）
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
export const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const readJson = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
export const map = readJson("data/figure-name-map.json");
const review = readJson("data/figure-name-map-review.json");
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
export const text = new Map(db.prepare("SELECT book_id b, chapter c, verse v, text t FROM verse").all().map((r) => [`${r.b}.${r.c}.${r.v}`, r.t.replace(/〔[^〕]*〕/g, "")]));
export const bookName = new Map([...readFileSync(join(root, "lib/bible/scripture-books.ts"), "utf8").matchAll(/bookId: "(\w+)", bookName: "([^"]+)"/g)].map((m) => [m[1], m[2]]));
const b3 = new Map([...bookName.keys()].map((k) => [k.toUpperCase().slice(0, 3), k]));
export const bookOf = (b) => b3.get(b) ?? b;
export const refZh = (vk) => { const [b, c, v] = vk.split("."); return `${bookName.get(bookOf(b)) ?? b} ${c}:${v}`; };
const order = [...new Set(Object.keys(map.verses).map((k) => k.split(".")[0]))];
export const cmpVk = (a, b) => { const x = a.split("."), y = b.split("."); return order.indexOf(x[0]) - order.indexOf(y[0]) || x[1] - y[1] || x[2] - y[2]; };
// 待复核 + 判读为「不是本人」的条目一律不算已核对
const bad = new Set(Object.values(review.pending).flat().map((e) => e.split("|")[0]));
for (const f of ["data/figure-adjudication.json", "data/figure-adjudication-claude.json"]) if (existsSync(join(root, f))) for (const g of Object.values(readJson(f).groups)) for (const e of g.N) bad.add(e);
export const verified = new Map(); // id -> sorted vk[]
for (const [vk, ids] of Object.entries(map.verses)) for (const id of ids) if (!bad.has(`${vk}:${id}`)) (verified.get(id) ?? verified.set(id, []).get(id)).push(vk);
for (const l of verified.values()) l.sort(cmpVk);
export const mainIds = new Set(readJson("data/figure-main-people.json").list.map((x) => x.id));
export const people = map.people;
export const nameOf = (p) => p.cuvName || p.nameZh;
export const forms = (p) => [p.cuvName, p.nameZh, ...(p.altZh ?? [])].filter((x) => x && x.length >= 2);
// TIPNR 亲属线索
const TIPNR = process.env.TIPNR_SRC ?? join(homedir(), "Desktop/APP/TEMP/AskBible-TEMP/figure-src/stepbible-tipnr.txt");
export const loadKin = () => {
  const byUni = new Map(), rows = [];
  let sect = "";
  for (const raw of readFileSync(TIPNR, "utf8").split("\n")) {
    const mh = raw.match(/^\$=+\s*(\S+)/); if (mh) { sect = mh[1]; continue; }
    if (sect !== "PERSON(s)" || raw.startsWith("@") || raw.startsWith("‖") || raw.trimStart().startsWith("– ")) continue;
    const c = raw.split("\t"); if (!c[0].includes("=") || c.length < 8) continue;
    const [uni, id] = c[0].split("="); byUni.set(uni.trim(), id); rows.push({ id, c });
  }
  const res = (s) => { const k = s.trim().replace(/\(.\)$/, ""); if (!k || /^(father|mother|wife|husband|son|daughter)_of_/.test(k)) return null; return byUni.get(k) ?? null; };
  const sexOf = new Map(rows.map((r) => [r.id, r.c[8]?.trim()]));
  const kin = new Map();
  for (const { id, c } of rows) {
    const [f, m] = (c[2] ?? "").split("+");
    const list = [];
    const fa = f && res(f), mo = m && res(m);
    if (fa) list.push({ rel: "father", to: fa }); if (mo) list.push({ rel: "mother", to: mo });
    for (const s of (c[4] ?? "").split(",")) { const t = res(s); if (t) list.push({ rel: "spouse", to: t }); }
    for (const s of (c[5] ?? "").split(",")) { const t = res(s); if (t) list.push({ rel: "child", to: t }); }
    kin.set(id, list);
  }
  return { kin, sexOf };
};
export const relWord = (rel, toSex) => ({ father: "父亲", mother: "母亲", spouse: toSex === "Female" ? "妻子" : "丈夫", child: toSex === "Female" ? "女儿" : "儿子" })[rel];
// 卡片出处节：已核对节里，经文字面出现该名字的节（代词「他」指代的节不收）
export const cardVerses = (id) => (verified.get(id) ?? []).filter((vk) => forms(people[id]).some((f) => (text.get(vk) ?? "").includes(f)));
