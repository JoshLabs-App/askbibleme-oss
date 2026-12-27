// 给每段经文拍「看到」地图（飞到事件地点），存 <输出目录>/<id>.png。node daily/capture-maps.mjs <输出目录> [id...]
import { readdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { DAILY } from "../src/daily-data.js";
const npx = join(homedir(), ".npm/_npx");
const core = readdirSync(npx).map((d) => join(npx, d, "node_modules/playwright-core")).find((p) => existsSync(p));
if (!core) throw new Error("找不到 playwright-core：先跑一次 npx playwright-core --version");
const pw = createRequire(import.meta.url)(core);
const [out, ...only] = process.argv.slice(2);
const b = await pw.chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] });
try {
  for (const d of DAILY.filter((x) => !only.length || only.includes(x.id))) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.goto(d.url.kd.replace("?", "?embed=1&"), { timeout: 60000 });
    if (d.scene) {
      await p.waitForTimeout(9000);
      await p.locator('button:has-text("3D 奇观")').first().click();
      await p.waitForTimeout(25000);
    } else await p.waitForTimeout(13000);
    await p.screenshot({ path: join(out, `${d.id}.png`) });
    await p.close();
  }
} finally { await b.close(); }
