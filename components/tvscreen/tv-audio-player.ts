import { isTvBrowser } from "@/lib/dom/is-tv-browser";
import { audioContextCtor, createVerseMixer, VerseMissingError, type VerseMixer } from "./tv-verse-mixer";

/** 电视页的黑匣子上报（D-391）。 */
export function tvBeacon(o: Record<string, unknown>) {
  try {
    navigator.sendBeacon?.("/api/tv-report", JSON.stringify({ tv: "dbg", ...o }));
  } catch {
    /* ignore */
  }
}

type Options = {
  music: () => HTMLAudioElement | null;
  verse: () => HTMLAudioElement | null;
  plan: () => HTMLAudioElement | null;
  beacon?: (o: Record<string, unknown>) => void;
  /** 混音通道里的一节念完了 / 这一节没有录音（走 <audio> 时由它自己的 onEnded / onError 报）。 */
  onVerseEnded: () => void;
  onVerseMissing: (src: string) => void;
  /** 同时只放得了一路媒体的浏览器；默认看是不是电视自带浏览器。 */
  singleStream?: () => boolean;
};

const DUCKED = 0.25;
const DUCK_MS = 700;
/** 关掉朗读后音乐慢慢回到原音量，不突然变大声 */
const RESTORE_MS = 3000;

/** `/tv?mix=1`：在普通浏览器里也按电视的走法放，方便发布后核对。 */
const looksSingle = () => isTvBrowser() || /[?&]mix=1\b/.test(globalThis.location?.search ?? "");

/**
 * 电视页三路声音（音乐 / 金句 / 读经）谁该出声，都在这里定。
 *
 * 金句朗读时音乐不停，只压低（JOSHUA 2026-12-24「可以还是继续有背景音乐吗，只是音乐声音小」）；
 * 朗读开着期间音量一直不变，节与节之间、跳过一节时都不回升，人关掉朗读才慢慢放回（「念完不要恢复，
 * 要不然，变成一下大声一下小声」）。
 * 电视浏览器同时只放得了一路 <audio>：两个一起放，电视会停掉一路，看门狗又续上、挤停另一路，互相打断。
 * LG 的开发文档要求背景音乐用唯一的 <audio>、其余声音走 Web Audio，所以电视上金句改走混音通道
 * （`tv-verse-mixer.ts`）。混不了的电视（没有 Web Audio、录音取不到、时钟不走、音乐仍被挤停）
 * 退回「音乐先停、朗读停了从原处接着放」。放得了两路的浏览器直接两个 <audio> 一起放。
 */
export function createTvAudioPlayer({ music, verse, plan, beacon = tvBeacon, onVerseEnded, onVerseMissing, singleStream = looksSingle }: Options) {
  /** 我们希望在放的元素：被电视浏览器自己暂停（不是按 9、不是换内容）时由看门狗续播。 */
  const wanted = new WeakSet<HTMLAudioElement>();
  const kicks = new WeakMap<HTMLAudioElement, { src: string; pos: number; at: number; attempts: number }>();
  let single: boolean | null = null;
  /** 音乐是给金句让位才停的（不是人按停的），朗读停了要接着放。 */
  let musicYielded = false;
  let mixer: VerseMixer | null = null;
  /** 这台机器混不了，以后都走让位 */
  let mixBroken = false;
  /** 这一节走的是混音通道 */
  let mixing = false;
  /** 人按停了朗读 */
  let held = false;
  let verseSrc = "";
  /** 混音时音乐仍被电视停掉的次数：一次可能是电视自己抽风，两次就是真放不了两路 */
  let strikes = 0;
  let musicWasStray = false;
  let fadeId: ReturnType<typeof setInterval> | null = null;

  const all = () => [music(), verse(), plan()].filter((a): a is HTMLAudioElement => Boolean(a));
  const isSingle = () => (single ??= singleStream());

  const pause = (a: HTMLAudioElement | null | undefined) => {
    if (!a) return;
    wanted.delete(a);
    a.pause();
  };

  const play = (a: HTMLAudioElement) => {
    wanted.add(a);
    // 元素处于错误态（如 code 4）时直接 play() 会一直 NotSupportedError，先重载自救
    if (a.error) {
      const src = a.currentSrc || a.getAttribute("src");
      if (src) {
        a.src = src;
        a.load();
      }
    }
    return a.play();
  };

  const stopFade = () => {
    if (fadeId != null) clearInterval(fadeId);
    fadeId = null;
  };

  const fadeMusic = (to: number, ms: number) => {
    stopFade();
    const m = music();
    if (!m) return;
    const from = m.volume;
    if (from === to) return;
    const t0 = Date.now();
    fadeId = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      m.volume = from + (to - from) * k;
      if (k >= 1) stopFade();
    }, 50);
  };

  /** 两路放不到一起：音乐停下让位。 */
  const yieldMusic = () => {
    const m = music();
    if (!m || !wanted.has(m)) return;
    musicYielded = true;
    pause(m);
  };

  /** 朗读关掉了：音量慢慢放回；让位停掉的音乐从原处接着放。 */
  const restoreMusic = () => {
    const m = music();
    if (!m) return;
    if (musicYielded) m.volume = DUCKED;
    fadeMusic(1, RESTORE_MS);
    if (!musicYielded) return;
    musicYielded = false;
    void play(m).catch(() => {});
  };

  /** 朗读开着：音乐压低，或者（放不了两路时）让位。 */
  const duckMusic = () => {
    if (isSingle() && (mixBroken || !mixing)) yieldMusic();
    else fadeMusic(DUCKED, DUCK_MS);
  };

  /** 换成别的内容（专辑 / 读经）：之前让位的音乐不用再接着放，音量直接回满。 */
  const forgetYield = () => {
    musicYielded = false;
    stopFade();
    const m = music();
    if (m) m.volume = 1;
  };

  /** 音乐该在放（或只是给金句让位才停）时才需要混音；没有音乐就用 <audio> 直接念。 */
  const getMixer = (): VerseMixer | null => {
    const m = music();
    if (mixBroken || !isSingle() || !m || !(wanted.has(m) || musicYielded)) return null;
    if (mixer) return mixer;
    const Ctor = audioContextCtor();
    if (!Ctor) {
      mixOff("no-web-audio");
      return null;
    }
    mixer = createVerseMixer(Ctor, () => { if (mixing) onVerseEnded(); });
    return mixer;
  };

  const mixOff = (why: string) => {
    mixBroken = true;
    beacon({ what: "verse-mix-off", why });
  };

  const playElement = (src: string) => {
    mixing = false;
    mixer?.stop();
    const v = verse();
    if (!v) return Promise.resolve();
    duckMusic();
    v.src = src;
    return play(v);
  };

  /** 混音途中发现不行：停掉混音，这一节改用 <audio> 从头念。 */
  const fallBack = (why: string) => {
    mixOff(why);
    if (!held) return playElement(verseSrc);
    // 人正按停着：只把这一节换到 <audio> 上，等他再按继续
    mixing = false;
    mixer?.stop();
    const v = verse();
    if (v) v.src = verseSrc;
    return Promise.resolve();
  };

  /** 念这一节。 */
  const playVerse = async (src: string): Promise<void> => {
    verseSrc = src;
    held = false;
    const mx = getMixer();
    if (!mx) return playElement(src);
    pause(verse());
    if (!mixing) beacon({ what: "verse-mix" });
    mixing = true;
    duckMusic();
    const m = music();
    if (musicYielded && m) {
      musicYielded = false;
      void play(m).catch(() => {});
    }
    try {
      await mx.play(src);
    } catch (e) {
      if (verseSrc !== src || !mixing) return;
      if (e instanceof VerseMissingError) onVerseMissing(src);
      else await fallBack(String((e as Error | null)?.message ?? e).slice(0, 80));
    }
  };

  /** 朗读停下（换成别的内容 / 念不下去）。 */
  const stopVerse = () => {
    mixer?.stop();
    mixing = false;
    held = false;
    pause(verse());
  };

  /** 人关掉朗读：音乐慢慢回到原音量。 */
  const pauseVerse = () => {
    held = true;
    if (mixing) mixer?.pause();
    else pause(verse());
    restoreMusic();
  };

  const verseFinished = () => (mixing && mixer ? mixer.finished() : Boolean(verse()?.ended));

  /** 人再打开朗读，从停的地方接着念；停在两节之间时只压低音乐，由调用方去换下一节。 */
  const resumeVerse = async (): Promise<void> => {
    held = false;
    duckMusic();
    const v = verse();
    if (mixing && mixer) {
      try { await mixer.resume(); } catch { await fallBack("context-locked"); }
    } else if (v && !v.ended) await play(v);
  };

  const kick = (a: HTMLAudioElement, attempts: number) => {
    const t = a.currentTime;
    const src = a.currentSrc || a.getAttribute("src") || "";
    beacon({ what: "media-kick", pos: Math.round(t), src: src.slice(-50), attempts, vis: document.visibilityState });
    try {
      a.pause();
      a.src = src;
      a.load();
      a.addEventListener("loadedmetadata", () => { try { a.currentTime = t; } catch { /* 电视不支持就从头放 */ } }, { once: true });
      void a.play().catch(() => beacon({ what: "media-kick-rejected", pos: Math.round(t) }));
    } catch { /* ignore */ }
  };

  /**
   * 老电视（NetCast 等）缓冲跟不上时会停在 stalled 并静默不再恢复（12-15 实测：音乐播
   * 7 秒后停住 45 秒+，黑匣子只见 pause/stall，没有 ended 也没有 error，直到人按键）。
   * 每 2 秒巡检三个播放元素：在播、没到结尾、但迟迟没有进度 → 原地重载并回到原位置继续。
   * 12-15 首版的教训：kick 后必须更新巡检状态并指数退避——否则每 2 秒重复 kick，把
   * 进行中的加载反复打断，文件永远加载不完，最后电视报 code 4「格式不支持」（文件无辜）。
   */
  const tick = (now = Date.now()) => {
    const m = music();
    const v = verse();
    // UA 没认出来的电视：音乐和金句都该在放，却有一路被停了 → 它只放得了一路，这一节先让位，别再续播互抢
    if (!isSingle() && m && v && wanted.has(m) && wanted.has(v) && [m, v].some((a) => a.paused && !a.ended && !a.error)) {
      single = true;
      beacon({ what: "single-stream", stopped: m.paused ? "music" : "verse" });
      yieldMusic();
    }
    if (mixing && mixer && document.visibilityState !== "hidden") {
      if (!mixer.healthy()) void fallBack("clock-stopped").catch(() => {});
      const stray = Boolean(!mixBroken && mixer.active() && m && wanted.has(m) && m.paused && !m.ended && !m.error);
      if (stray && !musicWasStray && (strikes += 1) >= 2) {
        // 音乐让位；正在念的这一节已经独占声音，让它念完，下一节起走 <audio>
        yieldMusic();
        mixOff("music-stopped");
      }
      musicWasStray = stray;
    }
    for (const a of all()) {
      const src = a.getAttribute("src") || "";
      if (!src || a.ended) { kicks.delete(a); continue; }
      // 12-18 实测：电视浏览器会自己把音乐 pause 掉（pos 26，非结束非出错），
      // 以前看门狗跳过 paused 的元素，就一直停着。我们没让它停的，原地续播。
      const strayPause = a.paused && wanted.has(a);
      if (a.paused && !strayPause) { kicks.delete(a); continue; }
      const st = kicks.get(a);
      // 换了曲目 / 下一节：重新计时。12-18 实测旧状态沿用到新地址，换节 2 秒内就被
      // 当成卡住重载，把正在加载的下一节金句打断（abort / emptied）。
      if (!st || st.src !== src || a.currentTime > st.pos + 0.05) {
        kicks.set(a, { src, pos: a.currentTime, at: now, attempts: 0 });
        continue;
      }
      if (strayPause) {
        if (now - st.at < 1500 * 2 ** Math.min(st.attempts, 5)) continue;
        beacon({ what: "media-resume", pos: Math.round(a.currentTime), src: src.slice(-50), attempts: st.attempts, ready: a.readyState });
        kicks.set(a, { src, pos: a.currentTime, at: now, attempts: st.attempts + 1 });
        if (a.error || st.attempts >= 2) kick(a, st.attempts);
        else void a.play().catch(() => {});
        continue;
      }
      // 从没真正播起来过（pos<0.5）多半是初次缓冲，老电视拉 20MB 要十几秒，多等
      const neverStarted = st.pos < 0.5;
      const delay = Math.min(6000 * (neverStarted ? 5 : 2 ** st.attempts), 48000);
      if (now - st.at < delay) continue;
      if (st.attempts >= 5) {
        if (now - st.at < 60000) continue; // 连救 5 次无效，1 分钟报一次现场，不再打扰
        beacon({ what: "media-kick-giveup", pos: Math.round(a.currentTime), src: (a.currentSrc || "").slice(-50) });
        kicks.set(a, { src, pos: a.currentTime, at: now, attempts: st.attempts });
        continue;
      }
      kick(a, st.attempts);
      kicks.set(a, { src, pos: a.currentTime, at: now, attempts: st.attempts + 1 });
    }
  };

  return {
    play,
    pause,
    playVerse,
    stopVerse,
    pauseVerse,
    resumeVerse,
    verseFinished,
    /** 这一路本该在放，但起播彻底失败，别再替它续播。 */
    giveUp: (a: HTMLAudioElement) => { wanted.delete(a); },
    restoreMusic,
    forgetYield,
    /** 有声音在放（含金句两节之间的停顿）：这时离屏预热会把正在放的那路挤停。 */
    busy: () => mixing || all().some((a) => !a.paused || wanted.has(a)),
    tick,
  };
}
