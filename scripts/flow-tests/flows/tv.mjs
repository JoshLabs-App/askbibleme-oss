// 电视页（/tv）：数字键、金句连读、电视自己暂停时续播、看门狗不打断正常播放。
// 来源：2026-12-15 ~ 12-18 电视三连修（看门狗退避、自己暂停续播、换节被打断）。
export default [
  {
    id: 'tv',
    name: '电视：9 暂停/继续；金句一节接一节；被浏览器暂停会自己续上；不重复加载',
    open: { viewport: { width: 1280, height: 720 }, audioSeconds: 6 },
    async run({ page, h, step, go, audioHits }) {
      await go('/tv');
      await page.waitForTimeout(1500);
      const music = async () => (await h.mediaState(page)).find((m) => /\/music\//.test(m.src));
      step('按 9 播放音乐');
      await page.keyboard.press('9');
      await h.waitFor(async () => (await music())?.paused === false, '按 9 音乐没开始');
      step('再按 9 暂停');
      await page.keyboard.press('9');
      await h.waitFor(async () => (await music())?.paused === true, '再按 9 音乐没停');
      step('等 5 秒：按 9 停的不该被看门狗续播');
      await page.waitForTimeout(5000);
      if ((await music())?.paused === false) throw new Error('按 9 暂停后被看门狗自己续播了');
      step('按 2 金句朗读');
      await page.keyboard.press('2');
      const verse = async () => (await h.mediaState(page)).find((m) => /golden-verses/.test(m.src) && !m.paused);
      const v1 = await h.waitFor(verse, '按 2 后金句没有开始读');
      const v2 = await h.waitFor(async () => { const v = await verse(); return v && v.src !== v1.src && v; }, '第一节读完没接下一节', 12000);
      step('模拟电视浏览器自己把金句暂停');
      await page.evaluate((src) => { for (const a of document.querySelectorAll('audio')) if ((a.currentSrc || a.src) === src) a.pause(); }, v2.src);
      await h.waitFor(async () => !!(await verse()), '电视自己暂停后没有自动续上（12-18）', 8000);
      step('检查有没有同一节被反复重载');
      const count = {};
      for (const u of audioHits) count[u] = (count[u] || 0) + 1;
      const dup = Object.entries(count).filter(([u, n]) => /golden-verses/.test(u) && n > 2);
      if (dup.length) throw new Error(`同一节被加载了 ${dup[0][1]} 次，看门狗在打断正常播放：${dup[0][0].slice(-50)}`);
    },
  },
  {
    id: 'tv-motion',
    name: '电视：背景会动；换场景还动；「动效」能关能开；系统要求减少动态时不动',
    open: { viewport: { width: 1280, height: 720 } },
    async run({ page, h, step, go }) {
      const state = () => page.evaluate(() => document.querySelector('[data-tv-motion]')?.getAttribute('data-tv-motion'));
      const moving = async () => ['paint', 'drift'].includes(await state());
      const toggle = () => page.locator('[data-tv-controls] button', { hasText: '动效' }).click();
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await go('/tv');
      step('打开就会动');
      await h.waitFor(moving, '电视页背景一直停在静止图', 15000);
      step('按 0 换场景，还会动');
      await page.keyboard.press('0');
      await h.waitFor(moving, '换场景后背景不动了', 15000);
      step('按「动效」关掉，再打开');
      await toggle();
      await h.waitFor(async () => (await state()) === 'still', '关掉动效后背景还在动');
      await toggle();
      await h.waitFor(moving, '重新打开动效后背景不动', 15000);
      step('没选过、系统要求减少动态：不动');
      await page.evaluate(() => localStorage.removeItem('askbible-tv-motion'));
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await go('/tv');
      await page.waitForTimeout(4000);
      if ((await state()) !== 'still') throw new Error('系统要求减少动态效果，电视页背景却在动');
    },
  },
];
