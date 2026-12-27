#!/usr/bin/env node
/**
 * 路线小图的淡海岸线：从 Natural Earth（公有领域，naturalearthdata.com）的 1:10m 海岸线和湖泊里
 * 只截圣经地域、抽稀后写成 data/read-illustration-coast.json。只有海岸、两处内陆水面（加利利海、死海）
 * 和四条大河（约旦河、尼罗河含三角洲两支、幼发拉底河、底格里斯河，取自 1:10m rivers + lake centerlines），不含任何国界，也不带现代名称。
 *
 * 用法：node tools/gen-read-illustration-coast.mjs <放 ne_10m_coastline.geojson、ne_10m_lakes.geojson、ne_10m_rivers_lake_centerlines.geojson 的目录>
 * 原始文件不进仓（各约 5MB），取自 https://github.com/nvkelso/natural-earth-vector 的 geojson/ 目录。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = process.argv[2];
if (!dir) {
  console.error("用法：node tools/gen-read-illustration-coast.mjs <Natural Earth geojson 所在目录>");
  process.exit(1);
}
/** 圣经地域：西到意大利以西，东到波斯湾，南到红海南段，北到黑海 */
const BOX = [5, 10, 56, 47];
/** 抽稀容差（度）：圣地一带近景多，留细（约 400 米）；别处多是远景，粗一些（约 1.5 公里）。存储精度五百分之一度 */
const NEAR = [31.5, 27, 37, 34.5];
const TOL_NEAR = 0.004;
const TOL_FAR = 0.014;
const Q = 500;
const tolFor = (l) => (l.some((p) => p[0] >= NEAR[0] && p[0] <= NEAR[2] && p[1] >= NEAR[1] && p[1] <= NEAR[3]) ? TOL_NEAR : TOL_FAR);
const LAKES = /^(Dead Sea|Lake Tiberias|Sea of Galilee)$/i;
/** 四条大河在数据里的各段名字（土耳其、叙利亚境内的上游段另有名字），只用来挑线，不写进产物 */
const RIVERS = /^(Jordan|Nile|Rosetta Branch|Damietta Branch|Euphrates|Al Furat|Firat|Tigris|Dicle)$/;

const inBox = (p) => p[0] >= BOX[0] && p[0] <= BOX[2] && p[1] >= BOX[1] && p[1] <= BOX[3];

/** 把一条线在圣地近景框的边上切开，框内框外各用各的容差 */
function splitNear(line) {
  const near = (p) => p[0] >= NEAR[0] && p[0] <= NEAR[2] && p[1] >= NEAR[1] && p[1] <= NEAR[3];
  const out = [];
  let cur = [line[0]];
  for (let i = 1; i < line.length; i++) {
    cur.push(line[i]);
    if (near(line[i]) !== near(line[i - 1]) && i < line.length - 1) {
      out.push(cur);
      cur = [line[i]];
    }
  }
  out.push(cur);
  return out.filter((l) => l.length > 1);
}

/** 把一条线按范围切成若干段（出框就断开，各留一个框外点让线画到边） */
function clip(line) {
  const out = [];
  let cur = [];
  for (let i = 0; i < line.length; i++) {
    const p = line[i];
    if (inBox(p)) {
      if (!cur.length && i > 0) cur.push(line[i - 1]);
      cur.push(p);
    } else if (cur.length) {
      cur.push(p);
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1e-12;
    let worst = -1;
    let dist = tol;
    for (let i = a + 1; i < b; i++) {
      const d = dx === 0 && dy === 0 ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay) : Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / len;
      if (d > dist) {
        dist = d;
        worst = i;
      }
    }
    if (worst > 0) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** 存成整数：首点绝对值，其后逐点差值（压缩后小很多） */
function pack(pts) {
  const out = [];
  let px = 0;
  let py = 0;
  for (const p of pts) {
    const x = Math.round(p[0] * Q);
    const y = Math.round(p[1] * Q);
    if (out.length && x === px && y === py) continue;
    out.push(x - px, y - py);
    px = x;
    py = y;
  }
  return out;
}

const read = (name) => JSON.parse(readFileSync(join(dir, name), "utf8")).features;
const raw = [];
for (const f of read("ne_10m_coastline.geojson")) {
  const g = f.geometry;
  for (const line of g.type === "MultiLineString" ? g.coordinates : [g.coordinates]) raw.push(...clip(line));
}
const lakeNames = [];
for (const f of read("ne_10m_lakes.geojson")) {
  const name = f.properties?.name ?? "";
  if (!LAKES.test(name)) continue;
  lakeNames.push(name);
  const g = f.geometry;
  for (const poly of g.type === "MultiPolygon" ? g.coordinates : [g.coordinates]) raw.push(poly[0]);
}
const rawRivers = [];
for (const f of read("ne_10m_rivers_lake_centerlines.geojson")) {
  if (!RIVERS.test(f.properties?.name ?? "") || !f.geometry) continue;
  const g = f.geometry;
  for (const line of g.type === "MultiLineString" ? g.coordinates : [g.coordinates]) rawRivers.push(...clip(line));
}
const rivers = rawRivers
  .flatMap(splitNear)
  .map((l) => simplify(l, tolFor(l.slice(1, -1).length ? l.slice(1, -1) : l)))
  .map(pack)
  .filter((l) => l.length >= 4);

const lines = raw
  .flatMap(splitNear)
  .map((l) => simplify(l, tolFor(l.slice(1, -1).length ? l.slice(1, -1) : l)))
  /* 碎岛礁不要（圣地一带小于约 3 公里，别处小于约 12 公里）：小图上只是噪点 */
  .filter((l) => {
    const xs = l.map((p) => p[0]);
    const ys = l.map((p) => p[1]);
    return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) > (tolFor(l) === TOL_NEAR ? 0.03 : 0.12);
  })
  .map(pack)
  .filter((l) => l.length >= 4);

const out = { source: "Natural Earth 1:10m coastline + lakes + rivers (public domain), naturalearthdata.com", q: Q, lines, rivers };
writeFileSync(join(ROOT, "data/read-illustration-coast.json"), JSON.stringify(out) + "\n");
console.log(`大河 ${rivers.length} 段，${rivers.reduce((n, l) => n + l.length / 2, 0)} 个点`);
console.log(`海岸线 ${lines.length} 条，${lines.reduce((n, l) => n + l.length / 2, 0)} 个点；湖：${lakeNames.join("、") || "无"}`);
