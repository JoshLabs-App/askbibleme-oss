// 播放核：换页 / 换译本 / 断网 / 循环之后，声音和按钮还对不对。来源：2026-12-22 全面审查。
const audio = async (page, h, re) => (await h.mediaState(page)).filter((x) => re.test(x.src))[0] || null;
const FHL = /unvdavid\/\d+\/\d+_\d+\.mp3/;
const chap = (src) => (src.match(/(\d+)_(\d+)\.mp3/) || []).slice(1).map(Number).join(':');
/** 站内换页（不重载，声音不断） */
const spa = (page, path) => page.evaluate((p) => {
  const web = location.pathname.startsWith('/web') ? '/web' : '';
  history.pushState(null, '', web + p);
  dispatchEvent(new PopStateEvent('popstate'));
}, path);
const setTranslation = (page, id) => page.addInitScript((id) => {
  localStorage.setItem('selah_read_bible_translation_v1', JSON.stringify({ version: 1, primaryTranslationId: id, contrastTranslationIds: [], audioTranslationId: null }));
}, id);

export default [
  {
    id: 'advance-stays-on-plan',
    name: '从首页进今日同行连播：一章放完接下一章，人还留在今日同行',
    open: { audioSeconds: 6 },
    async run({ page, h, step, go }) {
      await go('/web');
      await page.waitForTimeout(2500);
      step('从首页进今日同行');
      await spa(page, '/plan');
      step('点播放');
      await h.waitFor(() => h.hasButton(page, '播放今日读经'), '今日同行没有播放键', 15000);
      await h.tap(page, '播放今日读经');
      const first = await h.waitFor(async () => { const a = await audio(page, h, FHL); return a && !a.paused && a; }, '没开始播', 12000);
      step('等第一章放完');
      await h.waitFor(async () => { const a = await audio(page, h, FHL); return a && !a.paused && chap(a.src) !== chap(first.src); }, '没接下一章', 15000);
      await page.waitForTimeout(600);
      const path = new URL(page.url()).pathname;
      if (!/\/plan$/.test(path)) throw new Error(`放完一章被带离今日同行，到了 ${path}`);
    },
  },
  {
    id: 'advance-follows-chapter',
    name: '从首页进经文页听：放完一章，页面跟着翻到下一章',
    open: { audioSeconds: 6 },
    async run({ page, h, step, go }) {
      await go('/web');
      await page.waitForTimeout(2500);
      await spa(page, '/read/JHN/3');
      step('点播放');
      await h.waitFor(() => h.hasButton(page, '播放今日读经'), '经文页没有播放键', 15000);
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => (await audio(page, h, /43_004\.mp3/))?.paused === false, '没接到约翰福音 4 章', 20000);
      await h.waitFor(() => /\/read\/JHN\/4$/.test(new URL(page.url()).pathname), '声音到了 4 章，页面没跟着翻');
    },
  },
  {
    id: 'map-resume',
    name: '全景地图页：暂停后再点播放，原地接着放',
    async run({ page, h, step, go }) {
      await go('/read/JHN/3');
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => (await audio(page, h, FHL))?.paused === false, '没开始播', 12000);
      step('去全景地图');
      await spa(page, '/panorama');
      await h.waitFor(() => h.hasButton(page, '暂停'), '地图页没有播放坞', 15000);
      step('暂停');
      await h.tap(page, '暂停');
      await h.waitFor(async () => (await audio(page, h, FHL))?.paused, '暂停没生效');
      step('再点播放');
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => { const a = await audio(page, h, FHL); return a && !a.paused && chap(a.src) === '43:3'; }, '地图页暂停后点播放没反应');
    },
  },
  {
    id: 'home-verse-keeps-on-map',
    name: '首页开着金句朗读切到地图：接着放；在地图上开始读经，金句停',
    async run({ page, h, step, go }) {
      const VERSE = /golden-verses\//;
      const versePlaying = async () => (await h.mediaState(page)).some((x) => VERSE.test(x.src) && !x.paused);
      await go('/web');
      step('首页点朗读');
      // 首屏快照还没撤时页面上有两个「朗读」：点哪个都该出声（快照上的由边缘脚本补点）
      await page.locator('.nature-home-album-strip button[aria-label="朗读"]').first().click({ timeout: 15000 });
      await h.waitFor(versePlaying, '首页点朗读没出声', 12000);
      step('切到地图');
      await spa(page, '/panorama');
      await h.waitFor(() => h.hasButton(page, '播放今日读经'), '地图页没有播放坞', 15000);
      await page.waitForTimeout(1500);
      if (!(await versePlaying())) throw new Error('切到地图，金句停了');
      step('在地图上开始读经');
      // 地图打开即星空态，媒体栏自动收起（JOSHUA 2026-12-27）；先展开再点播放坞
      if (await h.hasButton(page, '展开媒体栏')) await h.tap(page, '展开媒体栏');
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => (await audio(page, h, FHL))?.paused === false, '读经没开始', 12000);
      await h.waitFor(async () => !(await versePlaying()), '读经开始了，金句还在念，两个声音叠在一起');
    },
  },
  {
    id: 'english-audio',
    name: '英文译本：能暂停、点下一章还是英文、放完自动接下一章',
    open: { audioSeconds: 8 },
    async run({ page, h, step, go }) {
      const OGG = /engwebp\/ogg\//;
      await setTranslation(page, 'web-en');
      await go('/read/JHN/3');
      step('点播放');
      await h.waitFor(() => h.hasButton(page, '播放今日读经'), '没有播放键', 15000);
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => (await audio(page, h, OGG))?.paused === false, '英文没开始播', 12000);
      step('点暂停');
      await h.waitFor(() => h.hasButton(page, '暂停'), '英文在播，播放坞却没有暂停键');
      await h.tap(page, '暂停');
      await h.waitFor(async () => (await audio(page, h, OGG))?.paused, '点暂停没停');
      step('点下一章');
      await h.tap(page, '下一读经章');
      await h.waitFor(async () => (await audio(page, h, /ogg\/43_John\/43_John_C04/))?.paused === false, '下一章不是英文约翰福音 4 章');
      step('等它放完');
      await h.waitFor(async () => (await audio(page, h, /ogg\/43_John\/43_John_C05/))?.paused === false, '英文放完没接下一章', 20000);
    },
  },
  {
    id: 'one-chapter-book-loop',
    name: '重复「本卷」：只有一章的犹大书放完从头再放',
    open: { audioSeconds: 6 },
    async run({ page, h, step, go }) {
      await page.addInitScript(() => localStorage.setItem('selah-scripture-audio-repeat-mode-v1', 'book'));
      await go('/read/JUD/1');
      await h.waitFor(() => h.hasButton(page, '播放今日读经'), '没有播放键', 15000);
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => (await audio(page, h, /65_001\.mp3/))?.t > 4, '没放到结尾', 15000);
      step('等它放完');
      await h.waitFor(async () => { const a = await audio(page, h, /65_001\.mp3/); return a && !a.paused && a.t > 0.2 && a.t < 3; }, '放完一遍就停了，没有循环', 8000, 80);
    },
  },
  {
    id: 'network-recover',
    name: '断网放不出来，网回来后再点播放能放（不用换章）',
    async run({ page, ctx, h, step, go }) {
      let down = true;
      await ctx.route(/unvdavid\/.*\.mp3/, (r) => (down ? r.abort('internetdisconnected') : r.fallback()));
      await go('/read/JHN/3');
      step('断网时点播放');
      await h.waitFor(() => h.hasButton(page, '播放今日读经'), '没有播放键', 15000);
      await h.tap(page, '播放今日读经');
      await page.waitForTimeout(7000); // 等自动重试两次都用完
      down = false;
      step('网回来了再点播放');
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => { const a = await audio(page, h, FHL); return a && !a.paused && a.t > 0.3; }, '网回来了点播放还是没声音');
    },
  },
  {
    id: 'home-early-tap',
    name: '首页刚打开（还是首屏快照）就点朗读：点击不丢，接上功能后照样念',
    async run({ page, ctx, h, step, base }) {
      await ctx.route(/\/assets\/index-[\w-]+\.js/, async (r) => { await new Promise((f) => setTimeout(f, 1500)); await r.fallback(); });
      await page.goto(base + '/web', { waitUntil: 'commit' });
      await h.waitFor(() => h.hasButton(page, '朗读'), '没有朗读键', 15000);
      step('马上点朗读');
      await page.locator('.nature-home-album-strip button[aria-label="朗读"]').first().click({ timeout: 15000 });
      await h.waitFor(async () => (await h.mediaState(page)).some((x) => /golden-verses\//.test(x.src) && !x.paused), '首页刚打开就点朗读，点击丢了，一直没出声', 15000);
    },
  },
  {
    id: 'early-tap',
    name: '章页刚打开（还是首屏快照）就点播放：点击不丢，接上功能后照样开播',
    async run({ page, ctx, h, step, base }) {
      // 拖慢程序下载，保证点到的是快照上的按钮；开发服务器没有快照，等真按钮出来再点，也该能播
      await ctx.route(/\/assets\/index-[\w-]+\.js/, async (r) => { await new Promise((f) => setTimeout(f, 1500)); await r.fallback(); });
      // 不能等页面全部载入（go 会等），那时快照早撤了
      await page.goto(base + '/read/JUD/1', { waitUntil: 'commit' });
      await h.waitFor(() => h.hasButton(page, '播放今日读经'), '没有播放键', 15000);
      step('马上点播放');
      await h.tap(page, '播放今日读经');
      await h.waitFor(async () => { const a = await audio(page, h, /65_001\.mp3/); return a && !a.paused && a.t > 0.3; }, '打开就点播放，点击丢了，一直没出声', 15000);
    },
  },
];
