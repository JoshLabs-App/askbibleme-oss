// 待复核逐条判读的共用读入（事项 141 第二阶段第2批）。判读脚本 A、B 各自独立，只共用「读经文」和「读待复核清单」。
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
export const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const readJson = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const db = new DatabaseSync(join(root, "data/bible/sqlite/cuv-simp.sqlite"), { readOnly: true });
export const text = new Map(db.prepare("SELECT book_id b, chapter c, verse v, text t FROM verse").all().map((r) => [`${r.b}.${r.c}.${r.v}`, r.t.replace(/〔[^〕]*〕/g, "").replaceAll("麻风", "麻疯")]));
export const map = readJson("data/figure-name-map.json");
export const people = map.people;
export const nameOf = (id) => people[id].cuvName ?? people[id].nameZh;
/** 只取两类待复核：同名线索不足 / 集体名称；「名字不在本节」「两遍不一致」不在本批范围 */
export const REASONS = ["集体名称或同名组：经文字面无法独立判定", "同名组：经文字面线索不足"];
export function pendingEntries() {
  const review = readJson("data/figure-name-map-review.json");
  const out = [];
  for (const reason of REASONS) for (const e of review.pending[reason] ?? []) { const [key, id] = e.split(":"); out.push({ key, id, reason, name: nameOf(id) }); }
  // 已判定的条目（review 里已扣除）也并回来：判读脚本每次都从完整的 8160 条出发，结果可重复
  let adj = null;
  try { adj = readJson("data/figure-adjudication.json"); } catch { /* 首次运行 */ }
  for (const g of Object.values(adj?.groups ?? {})) for (const v of ["Y", "N"]) for (const e of g[v]) { const [key, id] = e.split(":"); out.push({ key, id, reason: REASONS[g.r], name: nameOf(id) }); }
  return out;
}
export const [vk, vv] = [(k) => k.split(".")[0], (k) => Number(k.split(".")[2])];
/** 位置规格 BOOK / BOOK.c / BOOK.c.v / BOOK.c-d / BOOK.c.v-w */
export const where = (key, spec) => {
  const [b, c, v] = key.split("."); const [sb, sc, sv] = spec.split(".");
  if (b !== sb) return false; if (sc === undefined) return true;
  const cr = sc.split("-").map(Number); if (+c < cr[0] || +c > (cr[1] ?? cr[0])) return false;
  if (sv === undefined) return true;
  const vr = sv.split("-").map(Number); return +v >= vr[0] && +v <= (vr[1] ?? vr[0]);
};
export const inAny = (key, specs) => specs.some((s) => where(key, s));
export const NT = new Set(["MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV"]);
/** 支派/民族与个人同名的判读范围：集体名称类，加上犹大、约瑟的旧约节 */
export const tribalEntry = (e) => e.reason.startsWith("集体") || (["犹大", "约瑟"].includes(e.name) && !NT.has(e.key.split(".")[0]));
