import { bookName, bookOf } from "./lib.mjs";
// 节列表 → 「创世记 4:1-3,5；5:1」
export const compactRefs = (vks) => {
  const out = []; let cur = null;
  for (const vk of vks) {
    const [b, c, v] = vk.split("."); const n = +v;
    if (cur && cur.b === b && cur.c === c && cur.e + 1 === n) { cur.e = n; continue; }
    if (cur) out.push(cur);
    cur = { b, c, s: n, e: n };
  }
  if (cur) out.push(cur);
  const by = [];
  for (const r of out) {
    const bz = bookName.get(bookOf(r.b)) ?? r.b; const seg = `${r.c}:${r.s}${r.e > r.s ? "-" + r.e : ""}`;
    const last = by[by.length - 1];
    if (last && last.b === bz) last.s.push(seg); else by.push({ b: bz, s: [seg] });
  }
  return by.map((x) => `${x.b} ${x.s.join(",")}`).join("；");
};
