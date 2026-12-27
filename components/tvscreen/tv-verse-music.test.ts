import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 电视上金句和音乐抢声音（2026-12-24 JOSHUA「电视播放金句时会出错，音乐好像跟金句打架」）。
 * 同一天又定：金句念着，音乐要继续，只是小声；朗读开着期间音量不变，关掉才慢慢放回。
 * 用一个最小的 hooks 运行器真跑整个电视页组件；音频是假的，按「电视同时只放得了一路 <audio>」来演：
 * 后起播的那一路会把正在放的挤停。混音通道（Web Audio）不占那一路。
 */
const h = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: void | (() => void); run?: () => void | (() => void) };
  const rt = { slots: [] as Slot[], i: 0, dirty: false, verse: 0, sequence: false, tv: true };
  const changed = (a?: readonly unknown[], b?: readonly unknown[]) => !a || !b || a.length !== b.length || a.some((x, n) => !Object.is(x, b[n]));
  const slot = () => (rt.slots[rt.i++] ??= {});
  const memo = (fn: () => unknown, deps: readonly unknown[]) => {
    const s = slot();
    if (changed(s.deps, deps)) Object.assign(s, { value: fn(), deps });
    return s.value;
  };
  const react = {
    useState: (init: unknown) => {
      const s = slot();
      if (!("value" in s)) s.value = typeof init === "function" ? init() : init;
      return [s.value, (next: unknown) => {
        const v = typeof next === "function" ? next(s.value) : next;
        if (!Object.is(v, s.value)) { s.value = v; rt.dirty = true; }
      }];
    },
    useRef: (init: unknown) => ((slot().value ??= { current: init })),
    useMemo: memo,
    useCallback: (fn: unknown, deps: readonly unknown[]) => memo(() => fn, deps),
    useEffect: (fn: () => void | (() => void), deps?: readonly unknown[]) => {
      const s = slot();
      if (changed(s.deps, deps)) Object.assign(s, { deps, run: fn });
    },
  };
  const next = () => { rt.verse += 1; rt.dirty = true; };
  const verses = ["JHN.3.16", "PSA.23.1", "ROM.8.28", "MAT.5.3", "GEN.1.1", "PHP.4.13"];
  const lines = verses.map((ref) => ({ ref, lines: [ref] }));
  const entries = { "zh-CN": lines, "zh-TW": lines, en: lines };
  const stable = {
    verses,
    entries,
    setSequence: (on: boolean) => { if (rt.sequence !== on) { rt.sequence = on; rt.dirty = true; } },
    // 和真的一样：句间停 5 秒再换；没有录音时淡出后就换
    advanceAudio: () => { setTimeout(next, 5000); },
    advance: async () => { setTimeout(next, 800); },
    noop: () => {},
    warmed: [] as string[],
  };
  return { rt, react, stable };
});

vi.mock("react", () => h.react);
vi.mock("./TvScriptureDisplay", () => ({ TvScriptureDisplay: () => null }));
vi.mock("@/components/home/HomePrayerVerseFeedContext", () => ({
  useHomePrayerVerseFeedContext: () => ({
    entriesByLocale: h.stable.entries,
    verseKeys: h.stable.verses,
    activeIndex: h.rt.verse % h.stable.verses.length,
    verseAudioSequenceActive: h.rt.sequence,
    setVerseAudioSequenceActive: h.stable.setSequence,
    advanceVerseAudioNow: h.stable.advanceAudio,
    advanceVerseNow: h.stable.advance,
  }),
  useHomeVerseDisplay: () => {},
}));
vi.mock("@/components/i18n/LocaleProvider", () => ({ useLocale: () => ({ locale: "zh-CN", setLocale: h.stable.noop }) }));
vi.mock("@/components/auth/AskbibleUserProvider", () => ({ useAskbibleUser: () => ({ user: null, bootstrapped: true, logout: h.stable.noop }) }));
vi.mock("@/lib/endpoints/use-endpoint-base", () => ({ useEndpointBase: () => "https://media.example" }));
vi.mock("@/lib/dom/is-tv-browser", () => ({ isTvBrowser: () => h.rt.tv }));
vi.mock("@/lib/dom/hard-reload", () => ({ clearCachesAndReload: h.stable.noop }));
vi.mock("@/lib/member-reading-sync/client/run-member-reading-sync-web", () => ({ scheduleMemberReadingSyncWeb: h.stable.noop }));
vi.mock("@/lib/read/read-chapter-client", () => ({ loadStaticChapterVersesClient: async () => null }));
vi.mock("@/lib/read/today-reading-audio-start", () => ({ resolveTodayReadingAudioStart: async () => null }));
vi.mock("@/lib/read/today-plan-scripture-resume", () => ({ resolveTodayPlanScriptureStartTarget: () => null, writeTodayPlanScriptureResume: h.stable.noop }));
vi.mock("@/lib/read/today-reading-done", () => ({ resolveLocalTodayReadingScopeKey: () => "" }));
vi.mock("@/lib/read/read-last-position", () => ({ readLastReadPosition: () => null }));
vi.mock("@/lib/bible/read-chapter-audio", () => ({ translationSupportsChapterAudio: () => true, resolveChapterAudioPlayableSrc: async () => ({ ok: false }) }));
vi.mock("@/lib/music-companion/shipped-store", () => ({ shippedPublicMusicCompanionStore: { audioTracks: [{ src: "quiet.mp3" }] } }));
vi.mock("@/lib/music/album-playback", () => ({ inferTrackAlbumFromCompanionTrack: () => "安静" }));
vi.mock("@/lib/media/web-audio-fast-start", () => ({
  resolveDirectMediaAudioUrl: (src: string) => `https://media.example/music/${src}`,
  warmAudioMetadata: (src: string) => h.stable.warmed.push(src),
}));

import { TvScreen } from "./TvScreen";

const VERSE_SEC = 12;
let decoders = 1;
let missing = "";
/** 正在放的一路被另一路挤停的次数 */
let knockedOut = 0;
const live: FakeAudio[] = [];
/** 每半秒记一次音乐音量 */
const volumes: number[] = [];

class FakeAudio extends EventTarget {
  handlers: Record<string, ((e: unknown) => void) | undefined> = {};
  volume = 1;
  paused = true;
  ended = false;
  currentTime = 0;
  duration = Infinity;
  readyState = 4;
  networkState = 1;
  error: { code: number } | null = null;
  url = "";
  finished = 0;
  constructor() { super(); live.push(this); }
  get src() { return this.url; }
  set src(v: string) { this.url = v; this.load(); }
  get currentSrc() { return this.url; }
  getAttribute() { return this.url || null; }
  removeAttribute() { this.url = ""; }
  load() { Object.assign(this, { currentTime: 0, ended: false, error: null, paused: true }); }
  pause() { this.paused = true; }
  async play() {
    if (missing && this.url.includes(missing)) {
      await Promise.resolve();
      this.error = { code: 4 };
      this.handlers.onError?.({ currentTarget: this });
      throw Object.assign(new Error("no source"), { name: "NotSupportedError" });
    }
    if (this.ended) Object.assign(this, { ended: false, currentTime: 0 });
    this.paused = false;
    const others = live.filter((a) => a !== this && !a.paused);
    if (others.length >= decoders) for (const a of others) { a.paused = true; knockedOut += 1; }
    this.handlers.onPlaying?.({ currentTarget: this });
  }
  run(sec: number) {
    if (this.paused) return;
    this.currentTime += sec;
    if (this.url.includes("golden-verses") && this.currentTime >= VERSE_SEC) {
      Object.assign(this, { ended: true, paused: true });
      this.finished += 1;
      this.handlers.onEnded?.({ currentTarget: this });
    }
  }
}

/** 混音通道的替身：时钟跟着假时间走，念满 VERSE_SEC 报 ended。 */
const mix = {
  frozen: false,
  corsBlocked: false,
  /** 这台电视连混音也放不了两路：一念金句，音乐就被停 */
  stopsMusic: false,
  finished: 0,
  speaking: null as null | { url: string; from: number; offset: number; onended: (() => void) | null },
};
const now = () => Date.now() / 1000;
class FakeAudioContext {
  state = "suspended";
  destination = {};
  get currentTime() { return mix.frozen ? 0 : now(); }
  async resume() { this.state = "running"; }
  decodeAudioData(bytes: { url: string }, ok: (b: unknown) => void) { ok({ duration: VERSE_SEC, url: bytes.url }); }
  createBufferSource() {
    const node = {
      buffer: null as null | { url: string },
      onended: null as (() => void) | null,
      connect: () => {},
      disconnect: () => {},
      start: (_: number, offset: number) => {
        mix.speaking = { url: node.buffer!.url, from: now(), offset, onended: () => node.onended?.() };
      },
      stop: () => { mix.speaking = null; },
    };
    return node;
  }
}
function runMix() {
  const s = mix.speaking;
  if (!s || mix.frozen) return;
  if (mix.stopsMusic && live[0]) live[0].paused = true;
  if (now() - s.from + s.offset < VERSE_SEC) return;
  mix.speaking = null;
  mix.finished += 1;
  s.onended?.();
}
const fakeFetch = async (url: string) => {
  if (mix.corsBlocked) throw new TypeError("Failed to fetch");
  const gone = Boolean(missing) && url.includes(missing);
  return { ok: !gone, status: gone ? 404 : 200, arrayBuffer: async () => ({ url }) };
};

type Node = { type?: unknown; props?: Record<string, unknown> & { children?: unknown } };
const nodes = new Map<unknown, FakeAudio>();
let keydown: (e: unknown) => void = () => {};

function attach(node: unknown) {
  if (Array.isArray(node)) return node.forEach(attach);
  const { type, props } = (node ?? {}) as Node;
  if (!props) return;
  if (type === "audio") {
    const ref = props.ref as { current: unknown };
    if (!nodes.has(ref)) nodes.set(ref, new FakeAudio());
    const el = nodes.get(ref)!;
    el.handlers = props as FakeAudio["handlers"];
    ref.current = el;
  }
  attach(props.children);
}

function flush() {
  let guard = 0;
  do {
    h.rt.dirty = false;
    h.rt.i = 0;
    attach(TvScreen({ videos: [], translations: [] }));
    const pending = h.rt.slots.filter((s) => s.run);
    for (const s of pending) s.cleanup?.();
    for (const s of pending) { const run = s.run!; s.run = undefined; s.cleanup = run(); }
    if (++guard > 30) throw new Error("render loop");
  } while (h.rt.dirty);
}

async function pass(sec: number) {
  for (let t = 0; t < sec; t += 0.5) {
    for (const a of live) a.run(0.5);
    runMix();
    volumes.push(live[0].volume);
    await vi.advanceTimersByTimeAsync(500);
    flush();
  }
}
async function press(key: string) {
  keydown({ key, keyCode: 0, target: null, preventDefault: () => {} });
  flush();
  await pass(0.5);
}
const [music, verse] = [() => live[0], () => live[2]];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
  vi.stubGlobal("document", {
    visibilityState: "visible",
    activeElement: null,
    addEventListener: (_: string, fn: typeof keydown) => { keydown = fn; },
    removeEventListener: () => {},
  });
  vi.stubGlobal("HTMLElement", class {});
  Object.assign(mix, { frozen: false, corsBlocked: false, stopsMusic: false, finished: 0, speaking: null });
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("fetch", fakeFetch);
  volumes.length = 0;
  Object.assign(h.rt, { slots: [], i: 0, dirty: false, verse: 0, sequence: false, tv: true });
  h.stable.warmed.length = 0;
  nodes.clear();
  live.length = 0;
  decoders = 1;
  missing = "";
  knockedOut = 0;
  flush();
});

afterEach(() => {
  for (const s of h.rt.slots) s.cleanup?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** 放着音乐开朗读，等音乐压低到位 */
async function musicThenVerse() {
  await pass(1);
  await press("1");
  await pass(10);
  await press("2");
  await pass(1.5);
  volumes.length = 0;
}
const steady = () => volumes.every((v) => v === 0.25);

describe("电视：放着音乐点金句朗读", () => {
  it("音乐不停、一直小声：连念几节、节与节之间，音量都不变，谁也不打断谁", async () => {
    await musicThenVerse();
    const at = music().currentTime;
    await pass(60);
    expect(mix.finished).toBe(3);
    expect(music().paused).toBe(false);
    expect(music().currentTime).toBeGreaterThan(at + 59);
    expect(steady()).toBe(true);
    expect(knockedOut).toBe(0);
  });

  it("没录音的一节：跳过它接着念，音量也不变", async () => {
    missing = "PSA-23-1";
    await musicThenVerse();
    await pass(24);
    expect(mix.speaking?.url).toContain("ROM-8-28");
    expect(steady()).toBe(true);
    expect(music().paused).toBe(false);
  });

  it("关掉朗读：音乐几秒里慢慢回到原音量；再打开：从停的地方接着念，音乐又变小", async () => {
    await musicThenVerse();
    await pass(4);
    await press("9");
    expect(mix.speaking).toBe(null);
    await pass(1);
    expect(music().volume).toBeGreaterThan(0.25);
    expect(music().volume).toBeLessThan(0.9);
    await pass(4);
    expect(music().volume).toBe(1);
    expect(music().paused).toBe(false);
    await press("9");
    await pass(1.5);
    expect(mix.speaking?.offset).toBeGreaterThan(4);
    expect(music().volume).toBe(0.25);
  });

  it("停在两节之间关掉再打开：接着念下一节", async () => {
    await musicThenVerse();
    await pass(12);
    expect(mix.finished).toBe(1);
    await press("9");
    await pass(10);
    expect(mix.speaking).toBe(null);
    await press("9");
    await pass(7);
    expect(mix.speaking?.url).toContain("PSA-23-1");
  });

  it("换专辑：金句停，新曲子正常音量", async () => {
    await musicThenVerse();
    await press("1");
    await pass(8);
    expect(mix.speaking).toBe(null);
    expect(music().paused).toBe(false);
    expect(music().volume).toBe(1);
  });

  it("音乐是人按停的：金句单独念，朗读停了音乐不会自己响起来", async () => {
    await pass(1);
    await press("1");
    await press("9");
    await press("2");
    await pass(3);
    expect(verse().paused).toBe(false);
    await press("9");
    await pass(10);
    expect(music().paused).toBe(true);
  });

  it("朗读时不做离屏预热（会占掉唯一的一路）", async () => {
    await pass(1);
    h.stable.warmed.length = 0;
    await press("2");
    await pass(40);
    expect(verse().finished).toBe(2);
    expect(h.stable.warmed).toEqual([]);
  });

  it("没认出来是电视、却只放得了一路：第一次被挤停后改走混音，不再来回抢", async () => {
    h.rt.tv = false;
    await musicThenVerse();
    await pass(60);
    expect(knockedOut).toBe(1);
    expect(mix.finished).toBe(2);
    expect(music().paused).toBe(false);
  });
});

describe("电视混不了两路：退回音乐先停、关掉朗读再接着放", () => {
  const cases: [string, () => void][] = [
    ["没有 Web Audio", () => { vi.stubGlobal("AudioContext", undefined); }],
    ["录音取不到（跨域被拦）", () => { mix.corsBlocked = true; }],
    ["混音通道的时钟不走", () => { mix.frozen = true; }],
  ];
  for (const [name, setup] of cases) {
    it(name, async () => {
      setup();
      await musicThenVerse();
      await pass(60);
      expect(knockedOut).toBe(0);
      expect(verse().finished).toBeGreaterThan(2);
      expect(music().paused).toBe(true);
      const at = music().currentTime;
      await press("9");
      await pass(5);
      expect(verse().paused).toBe(true);
      expect(music().paused).toBe(false);
      expect(music().currentTime).toBeGreaterThan(at);
      expect(music().currentTime).toBeLessThan(at + 7);
      expect(music().volume).toBe(1);
    });
  }

  it("一念金句音乐就被电视停掉：试两次后让位，不再反复续播", async () => {
    mix.stopsMusic = true;
    await musicThenVerse();
    await pass(60);
    const at = music().currentTime;
    await pass(30);
    expect(music().paused).toBe(true);
    expect(music().currentTime).toBe(at);
    expect(verse().finished).toBeGreaterThan(2);
    expect(knockedOut).toBe(0);
  });
});

it("电脑上两路都放得了：音乐不停，朗读期间一直小声", async () => {
  h.rt.tv = false;
  decoders = 3;
  await musicThenVerse();
  await pass(40);
  expect(music().paused).toBe(false);
  expect(steady()).toBe(true);
  expect(verse().finished).toBe(2);
  expect(mix.finished).toBe(0);
  await press("9");
  await pass(5);
  expect(music().volume).toBe(1);
});
