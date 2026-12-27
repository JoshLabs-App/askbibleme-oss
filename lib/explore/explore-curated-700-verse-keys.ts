import { scriptureBooks } from "@/lib/bible/scripture-books";
import {
  EXPLORE_CURATED_700_TARGET_COUNT,
} from "@/lib/scripture/explore-curated-pool-scope-id";
import {
  HOME_VERSE_POOL_SCOPE_KEYS,
  homeVersePoolAllPriority,
} from "@/lib/explore/explore-home-verse-pool-scopes";

export { EXPLORE_CURATED_700_EXTRA_VERSE_KEY } from "@/lib/scripture/explore-curated-pool-scope-id";



/**
 * 这 9 句从来没生成过金句朗读音频（R2 上取不到，404）。
 * 留在轮播池里，电视与手机首页读到它们时就会「点了没声音」，所以先移出轮播池；
 * 它们在探索页的分类内容里照常出现（`罗 5:3-5`、`加 5:22-23` 等整段引用不变）。
 * 补齐音频后可以把这里删掉、池子恢复 700 句。
 */
export const EXPLORE_CURATED_VERSE_KEYS_WITHOUT_AUDIO = new Set<string>([
  "ROM.5.3",
  "ROM.5.4",
  "GAL.5.22",
  "EPH.5.22",
  "EPH.5.24",
  "1CO.13.4",
  "1CO.13.5",
  "1CO.13.6",
  "MAT.15.4",
]);

/** 与探索「全部」范围一致：按子库优先级排序（`all` scope 轮播顺序）。 */
function sortExploreCurated700VerseKeysForRotation(keys: Iterable<string>): string[] {
  return [...keys]
    .map((key, idx) => ({ key, idx, p: homeVersePoolAllPriority(key) }))
    .sort((a, b) => (a.p !== b.p ? a.p - b.p : a.idx - b.idx))
    .map((row) => row.key);
}

export const EXPLORE_CURATED_700_VERSE_KEYS = sortExploreCurated700VerseKeysForRotation(
  HOME_VERSE_POOL_SCOPE_KEYS.all,
).filter((key) => !EXPLORE_CURATED_VERSE_KEYS_WITHOUT_AUDIO.has(key));

if (EXPLORE_CURATED_700_VERSE_KEYS.length !== EXPLORE_CURATED_700_TARGET_COUNT) {
  throw new Error(
    `EXPLORE_CURATED_700_VERSE_KEYS expected ${EXPLORE_CURATED_700_TARGET_COUNT}, got ${EXPLORE_CURATED_700_VERSE_KEYS.length}`,
  );
}
