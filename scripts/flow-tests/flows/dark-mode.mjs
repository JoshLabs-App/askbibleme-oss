// 深色模式：底是纯色（没有羊皮卷图），正文和返回键看得清。来源：2026-12-22 D-548（text-ink 的根变量没配深色，墨字落在深底上）。
const PAGES = ['/read/JHN/3', '/read/psalms', '/read/catalog', '/read/plans', '/plan', '/explore'];

export default [
  {
    id: 'dark-readable',
    name: '深色模式：没有羊皮卷底图，字和返回键都看得清',
    async run({ page, h, step, go }) {
      await page.addInitScript(() => localStorage.setItem('askbible-theme-mode', 'dark'));
      for (const path of PAGES) {
        step(path);
        await go('/web' + path);
        await h.waitFor(() => page.evaluate(() => document.querySelectorAll('#root button').length > 2), '页面没出来', 15000);
        await page.waitForTimeout(1200);
        const bad = await page.evaluate(() => {
          const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
          const rgba = (s) => { x.clearRect(0, 0, 1, 1); x.fillStyle = s; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
          const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
          const lum = (c) => c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
          if (/url\(/.test(getComputedStyle(document.documentElement, '::before').backgroundImage)) return '页面底还是羊皮卷图';
          for (const el of document.querySelectorAll('#root h1, #root h2, #root p, #root button svg')) {
            const r = el.getBoundingClientRect();
            if (r.width < 4 || r.bottom < 0 || r.top > innerHeight) continue;
            const layers = [];
            let image = false;
            for (let e = el; e; e = e.parentElement) {
              const s = getComputedStyle(e);
              if (s.backgroundImage !== 'none') { image = true; break; }
              const c = rgba(s.backgroundColor);
              layers.push(c);
              if (c[3] > 0.99) break;
            }
            if (image) continue;
            const bg = layers.reverse().reduce((b, l) => over(l, b), [28, 20, 16]);
            const fg = over(rgba(getComputedStyle(el).color), bg);
            const [a, b] = [lum(fg), lum(bg)].sort((m, n) => n - m);
            if ((a + 0.05) / (b + 0.05) < 2) return `看不清：${el.closest('button')?.getAttribute('aria-label') || el.textContent.trim().slice(0, 20)}`;
          }
          return '';
        });
        if (bad) throw new Error(`${path} ${bad}`);
      }
    },
  },
];
