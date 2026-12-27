/**
 * 生成首页金句池 `public/data/home-prayer-pools/home-golden-v2/`（D-515 清单定稿）。
 *
 * 清单在 `data/scripture/home-golden-v2.json`，增减经文改那里再跑：
 *   npm run build:home-golden-pool
 * 每种语言一个整包 `pack-<语言>.json`；最热门的 24 条另写进 `lib/generated/home-golden-starter.json` 随程序走。
 * 合并条目（`PRO.3.5-PRO.3.6`）要有对应的合并朗读音频，见 scripts/build-merged-golden-verse-audio.py。
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseVerseKey } from "../lib/bible/parse-verse-key";
import { toZhTwText } from "../lib/i18n/zh-tw-text";
import { HOME_GOLDEN_POOL_SCOPE_ID } from "../lib/home-prayer-pools/constants";
import type { HomeGoldenPackVerse } from "../lib/home-prayer-pools/home-golden-pack";
import { readPoolTranslations, resolvePoolVerseTexts } from "../lib/home-prayer-pools/pool-writer-shared";
import type { AppLocale } from "../lib/i18n/config";
import type { HomeVerseEntry } from "../lib/i18n/home-verses";

const cwd = process.cwd();
/** 随程序一起下发的条数：第一次打开、没网时够看几分钟 */
const STARTER_SIZE = 24;
const LOCALES: AppLocale[] = ["zh-CN", "zh-TW", "en"];

/** 去掉乐谱记号、译本小注和说话人标签；引号只剩半边的也去掉（整段话没引全）。 */
function cleanZhLines(lines: string[]): string[] {
  let text = lines
    .join("\n")
    .replace(/（[细細]拉）/g, "")
    .replace(/〔[^〕]*〕/g, "")
    .replace(/（[^）]*(?:有古卷|或作|希腊字母|希臘字母)[^）]*(?:）|$)/g, "")
    .replace(/［[^］]*］/g, "")
    .replace(/，(\s*)，/g, "，$1");
  if (/^（[^）]*）$/.test(text)) text = text.slice(1, -1);
  for (const [open, close] of [["（", "）"], ["「", "」"], ["『", "』"]] as const) {
    if (text.split(open).length !== text.split(close).length) text = text.replaceAll(open, "").replaceAll(close, "");
  }
  return text.split("\n").map((l) => l.trim()).filter(Boolean);
}

async function main(): Promise<void> {
  const list = JSON.parse(readFileSync(path.join(cwd, "data/scripture/home-golden-v2.json"), "utf8")) as {
    entries: { key: string; weight: number }[];
  };
  const excludedFile = JSON.parse(readFileSync(path.join(cwd, "data/scripture/home-golden-audio-excluded.json"), "utf8")) as {
    keys: string[];
    enKeys: string[];
  };
  const excluded = new Set(excludedFile.keys); // 中文朗读（简体、繁体共用）
  const excludedEn = new Set(excludedFile.enKeys);
  const translations = readPoolTranslations(cwd);
  const packs: Record<AppLocale, HomeGoldenPackVerse[]> = { "zh-CN": [], "zh-TW": [], en: [] };
  const add = (locale: AppLocale, key: string, weight: number, entry: HomeVerseEntry) =>
    packs[locale].push([key, weight, entry.ref, entry.lines.join("\n")]);
  for (const { key, weight } of list.entries) {
    const loc = parseVerseKey(key);
    if (!loc) throw new Error(`经文键无法解析：${key}`);
    const texts = await resolvePoolVerseTexts(
      cwd,
      { bookId: loc.bookId, chapter: loc.chapter, verseStart: loc.verse, verseEnd: loc.verseEnd },
      translations,
    );
    if (!texts) throw new Error(`取不到经文：${key}`);
    const { "zh-CN": simp, "zh-TW": trad, en } = texts.locales;
    // 音色/语速不一致的朗读，重配前先不进池（清单见 home-golden-audio-excluded.json）
    if (!excluded.has(key)) {
      add("zh-CN", key, weight, { ref: simp.ref, lines: cleanZhLines(simp.lines) });
      // 出处由简体书名生成，繁体界面要转成繁体
      add("zh-TW", key, weight, { ref: toZhTwText(trad.ref), lines: cleanZhLines(trad.lines) });
    }
    if (!excludedEn.has(key)) add("en", key, weight, en);
  }

  const out = path.join(cwd, "public/data/home-prayer-pools", HOME_GOLDEN_POOL_SCOPE_ID);
  mkdirSync(out, { recursive: true });
  for (const locale of LOCALES) {
    writeFileSync(path.join(out, `pack-${locale}.json`), `${JSON.stringify({ version: 1, verses: packs[locale] })}\n`);
  }
  const starter = {
    hash: createHash("sha256").update(JSON.stringify(packs)).digest("hex").slice(0, 12),
    packs: Object.fromEntries(LOCALES.map((l) => [l, packs[l].slice(0, STARTER_SIZE)])),
  };
  writeFileSync(path.join(cwd, "lib/generated/home-golden-starter.json"), `${JSON.stringify(starter)}\n`);
  console.log(`[home-golden-pool] 中 ${packs["zh-CN"].length} / 英 ${packs.en.length} 条（排除 中 ${excluded.size} 英 ${excludedEn.size}），指纹 ${starter.hash}`);
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
