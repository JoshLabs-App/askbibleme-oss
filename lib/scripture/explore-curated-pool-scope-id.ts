/**
 * 探索/首页默认轮播经文池：699 包合并 + 1 句 = 700 句固定列表。
 *
 * 2026-12-14：其中 9 句没有金句朗读音频（R2 404），已移出轮播池 → 691 句。
 * 池 id `explore-curated-700` 不改：它已编进老版 App 与线上路径，改名会让旧端取不到池子。
 */
export const EXPLORE_CURATED_700_POOL_SCOPE_ID = "explore-curated-700" as const;

export const EXPLORE_CURATED_700_TARGET_COUNT = 691;

/** 第 700 句：不在原 699 并集中，补入默认池（哈巴谷书 2:20）。 */
export const EXPLORE_CURATED_700_EXTRA_VERSE_KEY = "HAB.2.20";

/** 剔除和合本并节占位键（如 `EPH.6.3`）后，补入高频非并节金句维持 700 定额。 */
export const EXPLORE_CURATED_700_REPLACEMENT_VERSE_KEY = "ROM.15.13";
