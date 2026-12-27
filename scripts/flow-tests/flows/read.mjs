// 读经页（/read/书/章）底部播放坞与轻点经文。来源：#102 #105。
// 只点经文正文：带「查看经文关联」小按钮的那几节点中了会开关联面板，那是另一个功能
async function plainVerse(page, skip = 0) {
  const idx = await page.evaluate((skip) => {
    const all = [...document.querySelectorAll('[data-verse]')];
    return all.map((e, i) => (e.querySelector('button') ? -1 : i)).filter((i) => i >= 0)[skip] ?? 0;
  }, skip);
  return page.locator('[data-verse]').nth(idx);
}

export default [
  {
    id: 'read-dock',
    name: '读经页：播放坞单点就播；轻点经文不收起顶栏和底部图标',
    async run({ page, h, step, go }) {
      await go('/read/JHN/3');
      await page.locator('[data-verse]').nth(4).waitFor({ timeout: 10000 });
      step('点经文');
      await (await plainVerse(page, 1)).click();
      await page.waitForTimeout(700);
      // 顶栏随正文滚走是正常的；底部播放栏和底部图标必须还在屏幕上
      for (const name of ['播放今日读经', '下一读经章', '圣经']) {
        if (!(await h.onScreen(page, name))) throw new Error(`轻点经文后「${name}」被收起了（#105）`);
      }
      step('点播放坞的播放（只点一下）');
      await h.tap(page, '播放今日读经');
      await h.waitFor(() => h.anyPlaying(page), '播放坞点一下没开始播（#102）');
      step('再点经文');
      await (await plainVerse(page, 3)).click();
      await page.waitForTimeout(700);
      if (!(await h.onScreen(page, '暂停'))) throw new Error('播放中轻点经文后，播放栏的暂停按钮不见了（#105）');
    },
  },
];
