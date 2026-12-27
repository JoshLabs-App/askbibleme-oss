#!/usr/bin/env node
// 把第一轮审查里被指出有问题的段落删掉，剩下 ≥3 段且过门禁的写到 /tmp/figure-ext/ok2，交第二轮独立审查（OUT=/tmp/figure-ext/audit2 SRC=/tmp/figure-ext/ok2）。
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
mkdirSync("/tmp/figure-ext/ok2", { recursive: true });
let n = 0;
for (const f of readdirSync("/tmp/figure-ext/audit")) {
  const a = JSON.parse(readFileSync("/tmp/figure-ext/audit/" + f, "utf8")); if (a.pass) continue;
  const life = JSON.parse(readFileSync("/tmp/figure-ext/ok/" + f, "utf8"));
  const drop = new Set(a.issues.map((l) => +l.match(/^\s*(\d+)/)[1] - 1));
  life.paras = life.paras.filter((_, i) => !drop.has(i));
  if (life.paras.length >= 3) { writeFileSync("/tmp/figure-ext/ok2/" + f, JSON.stringify(life)); n++; }
}
console.log("待二审", n);
