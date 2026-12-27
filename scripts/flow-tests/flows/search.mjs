// 经文搜索：边输边搜时，输入框、范围条、结果区外框都不许动，只有结果区里面的内容换。
// 来源：JOSHUA 2026-12-19「搜索时搜索栏和整页一直在动」。同一个搜索组件有三个入口，三处都量。
const INPUT = '.read-scripture-search-input';

/** 输入框 / 范围条 / 结果区外框现在各在哪（四舍五入到整像素） */
function boxes(page) {
  return page.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return 'missing';
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height].map(Math.round).join(',');
    };
    return {
      输入框: box('.read-scripture-search-input'),
      范围条: box('.read-scripture-search-scope'),
      结果区: box('.read-scripture-search-body'),
    };
  });
}

const hitCount = (page) => page.locator('.read-scripture-search-hit').count();

/** 逐字输入、删除，走一遍：很多结果 → 少量 → 直达卡 → 没结果 → 清空，每一步都和最开始比位置 */
async function typeThroughStates({ page, h, step }) {
  const input = page.locator(INPUT);
  await input.waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
  const start = await boxes(page);
  const same = async (when) => {
    const now = await boxes(page);
    for (const k of Object.keys(start)) {
      if (now[k] !== start[k]) throw new Error(`${when}，${k}动了：${start[k]} → ${now[k]}（左,上,宽,高）`);
    }
  };

  step('输入一个字，出很多结果');
  await input.click();
  await input.pressSequentially('神', { delay: 60 });
  await h.waitFor(async () => (await hitCount(page)) > 50, '搜「神」没出结果', 15000);
  await same('结果从没有变成很多');
  const scrolls = await page.evaluate(() => {
    const b = document.querySelector('.read-scripture-search-body');
    return !!b && b.scrollHeight > b.clientHeight + 200;
  });
  if (!scrolls) throw new Error('结果很多时结果区没有自己滚，还是把外框撑长了');

  step('接着逐字输入，结果变少');
  for (const ch of '爱世人') {
    await input.pressSequentially(ch, { delay: 60 });
    await page.waitForTimeout(350);
    await same(`输到「${await input.inputValue()}」`);
  }

  step('逐字删到空');
  for (let i = 0; i < 4; i++) {
    await input.press('Backspace');
    await page.waitForTimeout(300);
    await same(`删到「${await input.inputValue()}」`);
  }

  step('输入章节，出直达卡');
  await input.pressSequentially('约 3:16', { delay: 60 });
  await page.locator('.read-scripture-search-jump').waitFor({ timeout: 5000 });
  await same('直达卡出现');

  step('换成搜不到的词');
  await input.fill('qqzzxxyy');
  await page.locator('.read-scripture-search-empty').waitFor({ timeout: 10000 });
  await same('显示「没有找到」');

  step('点清除');
  await page.locator('.read-scripture-search-field button').click();
  await page.waitForTimeout(400);
  await same('清空输入');
}

export default [
  {
    id: 'search-steady',
    name: '搜索页（手机）：边输边搜，输入框和结果区外框不动',
    async run(ctx) {
      await ctx.go('/read/search');
      await typeThroughStates(ctx);
    },
  },
  {
    id: 'search-steady-wide-panel',
    name: '宽屏圣经目录弹出的搜索面板：边输边搜，面板不伸缩、输入框不动',
    open: { viewport: { width: 1440, height: 900 } },
    async run(ctx) {
      await ctx.go('/read');
      ctx.step('点右上角搜索');
      await ctx.h.tap(ctx.page, '经文搜索');
      await typeThroughStates(ctx);
    },
  },
  {
    id: 'search-steady-wide-sidebar',
    name: '宽屏读经页右侧栏的搜索：边输边搜，输入框不动',
    open: { viewport: { width: 1440, height: 900 } },
    async run(ctx) {
      await ctx.go('/read/JHN/3');
      await ctx.page.locator('[data-verse]').nth(4).waitFor({ timeout: 10000 });
      ctx.step('点右上角搜索');
      await ctx.h.tap(ctx.page, '经文搜索');
      await typeThroughStates(ctx);
    },
  },
];
