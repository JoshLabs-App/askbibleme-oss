// 今日读经 / 今日同行（/plan）的播放栏。来源：#113 #114 #110。
const chap = (src) => (src.match(/(\d+)\/\d+_(\d+)\.mp3/) || []).slice(1).join(':') || src.slice(-40);

async function planAudio(page, h) {
  const m = (await h.mediaState(page)).filter((x) => /\/\d+_\d+\.mp3/.test(x.src));
  return m[0] || null;
}

export default [
  {
    id: 'plan-dock',
    name: '今日读经播放栏：暂停后能再播、暂停时上一/下一章能换',
    async run({ page, h, step, go }) {
      await go('/plan');
      step('点「播放今日读经」');
      await h.tap(page, '播放今日读经');
      const first = await h.waitFor(async () => { const a = await planAudio(page, h); return a && !a.paused && a; }, '点播放后今日读经没有开始播');
      step('点「暂停」');
      await h.tap(page, '暂停');
      await h.waitFor(async () => (await planAudio(page, h))?.paused, '点暂停后还在播');
      step('暂停后再点播放');
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => (await planAudio(page, h))?.paused === false, '暂停后点播放没反应（#114）');
      step('暂停后点「下一读经章」');
      await h.tap(page, '暂停');
      await h.waitFor(async () => (await planAudio(page, h))?.paused, '点暂停后还在播');
      await h.tap(page, '下一读经章');
      const next = await h.waitFor(async () => { const a = await planAudio(page, h); return a && chap(a.src) !== chap(first.src) && a; }, `暂停时点下一章，章节没换（还是 ${chap(first.src)}，#114）`);
      step('再点「上一读经章」');
      await h.tap(page, '上一读经章');
      await h.waitFor(async () => { const a = await planAudio(page, h); return a && chap(a.src) === chap(first.src); }, `点上一章没回到 ${chap(first.src)}（现在 ${chap(next.src)}）`);
      step('停在一章结尾再点播放');
      await h.waitFor(async () => (await planAudio(page, h))?.paused === false, '上一章换好后没在播');
      await page.evaluate(() => { for (const a of document.querySelectorAll('audio')) if (/\/\d+_\d+\.mp3/.test(a.currentSrc)) { a.pause(); a.currentTime = a.duration - 1.5; } });
      await page.waitForTimeout(300);
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => { const a = await planAudio(page, h); return a && !a.paused && chap(a.src) !== chap(first.src); },
        '停在结尾时点播放坞，没接下一章（按了像没反应）');
      step('停在一章结尾再点「连播今日」');
      const before = await planAudio(page, h);
      await page.evaluate(() => { for (const a of document.querySelectorAll('audio')) if (/\/\d+_\d+\.mp3/.test(a.currentSrc)) { a.pause(); a.currentTime = a.duration - 1.5; } });
      await page.waitForTimeout(300);
      await h.tap(page, '连播今日');
      // 不许先在旧章结尾那几秒「续播」一下再结束（看着像没反应）：应该直接换到下一章开头
      await h.waitFor(async () => {
        const a = await planAudio(page, h);
        if (a && !a.paused && chap(a.src) === chap(before.src) && a.t > 25) throw new Error('从上一章结尾续播，一按就结束（#114）');
        return a && !a.paused && chap(a.src) !== chap(before.src);
      }, '停在结尾时点「连播今日」没接下一章', 6000, 80);
    },
  },
  {
    id: 'plan-continuous',
    name: '看别的日子点「连播今日」：一章播完接着下一章，连播两次不停',
    open: { audioSeconds: 6 },
    async run({ page, h, step, go }) {
      await go('/plan');
      step('切到前天');
      const days = page.getByRole('button', { name: /^[一二三四五六日]\s*\d{1,2}$/ });
      const n = await days.count();
      const today = new Date().getDay(); // 0=周日
      const idx = ((today + 6) % 7) - 2; // 周一为第 0 个；前天
      await days.nth(idx >= 0 ? idx : Math.min(n - 1, idx + 7)).click();
      await page.waitForTimeout(800);
      step('点「连播今日」');
      await h.tap(page, '连播今日');
      const seen = [];
      for (let k = 0; k < 3; k++) {
        const a = await h.waitFor(async () => { const x = await planAudio(page, h); return x && !x.paused && !seen.includes(chap(x.src)) && x; },
          k === 0 ? '点连播今日后没开始播' : `第 ${k} 章播完没接下一章（已播 ${seen.join(' → ')}，#113）`, 12000);
        seen.push(chap(a.src));
        step(`在播 ${seen.join(' → ')}`);
      }
    },
  },
  {
    id: 'plan-pause-stays',
    name: '今日页暂停后不会自己接着播（播放坞不复活）',
    async run({ page, h, step, go }) {
      await go('/plan');
      step('播放后暂停');
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => (await planAudio(page, h))?.paused === false, '点播放后没开始播');
      await h.tap(page, '暂停');
      step('等 6 秒，看会不会自己又响');
      const t0 = Date.now();
      while (Date.now() - t0 < 6000) {
        if (await h.anyPlaying(page)) throw new Error('暂停后几秒内又自己播起来了（#110）');
        await page.waitForTimeout(300);
      }
    },
  },
];
