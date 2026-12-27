/**
 * 清掉浏览器里的旧缓存后重新载入（电视页 5 键用）。
 * 只清网页缓存（Cache Storage + Service Worker），不碰 localStorage 里的进度和设置。
 * 老电视上某一步不支持或卡住也不影响：最多等 3 秒就照样带新参数重载。
 */
export async function clearCachesAndReload(): Promise<void> {
  const work = (async () => {
    try {
      if (typeof caches !== "undefined") {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      /* 不支持就跳过 */
    }
    try {
      const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
      await Promise.all(regs.map((r) => r.unregister()));
    } catch {
      /* 不支持就跳过 */
    }
  })();
  await Promise.race([work, new Promise((r) => window.setTimeout(r, 3000))]);
  const url = new URL(window.location.href);
  url.searchParams.set("_r", String(Date.now()));
  window.location.replace(url.toString());
}
