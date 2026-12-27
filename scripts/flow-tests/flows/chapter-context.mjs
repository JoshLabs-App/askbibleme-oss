// 章前背景条与全书导读：默认展开、有字、词可点开同一批卡、第 1 章能进全书导读页。
export default [
  {
    id: 'chapter-context',
    name: '章前背景：默认展开 → 点词条开卡；第 1 章进全书导读',
    async run({ page, h, step, go }) {
      step('使徒行传 10 章');
      await go('/web/read/ACT/10');
      await h.waitFor(() => page.evaluate(() => Boolean(document.querySelector('.read-chapter-context-text'))), '没有本章背景条', 20000);
      const text = await page.evaluate(() => document.querySelector('.read-chapter-context-text')?.textContent ?? '');
      if (text.length < 20 || text.length > 100) throw new Error(`背景文字长度不对：${text.length}`);
      if (/把握|仅供参考|置信/.test(text)) throw new Error('背景条不该出现把握字样');
      step('点背景条里的词');
      const marks = await page.evaluate(() => document.querySelectorAll('.read-chapter-context-text .read-illust-mark').length);
      if (marks < 1) throw new Error('背景条里没有可点的词');
      await page.click('.read-chapter-context-text .read-illust-mark');
      await h.waitFor(() => page.evaluate(() => Boolean(document.querySelector('[role="dialog"]'))), '点词后没有弹出卡片', 6000);

      step('创世记 1 章：背景没有可说的就不出，全书导读在章首卡上');
      await go('/web/read/GEN/1');
      await h.waitFor(() => page.evaluate(() => Boolean(document.querySelector('.read-chapter-head a[href$="/read/intro/GEN"]'))), '创 1 章首卡没有全书导读入口', 20000);
      if (await page.evaluate(() => Boolean(document.querySelector('.read-chapter-context-text')))) throw new Error('创 1 不该有背景文字');

      step('约翰福音 1 章 → 全书导读');
      await go('/web/read/JHN/1');
      await h.waitFor(() => page.evaluate(() => Boolean(document.querySelector('.read-chapter-context-text'))), '约 1 没有背景条', 20000);
      await h.waitFor(() => page.evaluate(() => Boolean(document.querySelector('a[href$="/read/intro/JHN"]'))), '第 1 章没有全书导读入口', 6000);
      const one = await page.evaluate(() => ({ cards: document.querySelectorAll('.read-chapter-head').length, how: /怎样读/.test(document.querySelector('.read-chapter-head-top')?.textContent ?? ''), oldParallels: document.querySelectorAll('.book-guide-parallels').length }));
      if (one.cards !== 1 || !one.how || one.oldParallels) throw new Error(`章头应只有一张卡：${JSON.stringify(one)}`);
      await page.click('a[href$="/read/intro/JHN"]');
      await h.waitFor(() => page.evaluate(() => /写的|没有署名|没有写出/.test(document.body.textContent ?? '')), '全书导读页没有作者句', 8000);
    },
  },
];
