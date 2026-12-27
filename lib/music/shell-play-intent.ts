/**
 * 壳层「起播意图」号：每次开播或暂停都换一个号。开播途中有等待（取译本、解析音源、播前钩子、等元数据），
 * 等完先看号还是不是自己的；用户中途按了暂停，号已经变了，就不再出声。
 * 以前一章还在加载时按暂停会被忽略，加载完照样开播（JOSHUA 2026-12-16「把加载时暂停也修了」）。
 */
let intent = 0;

/** 开播或暂停时调用：之前还没出声的起播一律作废，返回新号。 */
export function bumpShellPlayIntent(): number {
  intent += 1;
  return intent;
}

export function currentShellPlayIntent(): number {
  return intent;
}

/** 拿到号以后若又有开播或暂停，返回 true。 */
export function shellPlayIntentChanged(since: number): boolean {
  return intent !== since;
}
