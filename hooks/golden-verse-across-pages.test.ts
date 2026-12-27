import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** 首页金句离开首页后接着放、碰到人声就停。用一个最小的 hooks 运行器真跑播放 hook，音频元素是假的。 */
const h = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: void | (() => void); run?: () => void | (() => void) };
  const rt = {
    slots: [] as Slot[],
    i: 0,
    dirty: false,
    verse: 0,
    ready: true,
    advance: 0,
    sleep: new Set<() => void>(),
    shell: { playing: false, effectiveSrc: "", volume: 1 },
  };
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
      if (!("value" in s)) s.value = init;
      return [s.value, (next: unknown) => {
        const v = typeof next === "function" ? next(s.value) : next;
        if (!Object.is(v, s.value)) { s.value = v; rt.dirty = true; }
      }];
    },
    useRef: (init: unknown) => ((slot().value ??= { current: init })),
    useMemo: memo,
    useSyncExternalStore: (_sub: unknown, get: () => unknown) => get(),
    useCallback: (fn: unknown, deps: readonly unknown[]) => memo(() => fn, deps),
    useEffect: (fn: () => void | (() => void), deps?: readonly unknown[]) => {
      const s = slot();
      if (changed(s.deps, deps)) Object.assign(s, { deps, run: fn });
    },
  };
  const shellAudio = { get volume() { return rt.shell.volume; }, set volume(v: number) { rt.shell.volume = v; } };
  const stable = {
    getAudioElement: () => shellAudio,
    pausePlayback: () => { rt.shell.playing = false; rt.dirty = true; },
    registerSleepPauseHandler: (fn: () => void) => { rt.sleep.add(fn); return () => rt.sleep.delete(fn); },
    keys: ["JHN.3.16", "PSA.23.1", "ROM.8.28"],
    advanceVerseAudioNow: () => { rt.verse += 1; rt.dirty = true; },
    noop: () => {},
    prepare: async () => {},
  };
  return { rt, react, stable };
});

vi.mock("react", () => h.react);
vi.mock("@/components/home/HomePrayerVerseFeedContext", () => ({
  useHomePrayerVerseFeedContext: () => ({
    activeIndex: h.rt.verse,
    verseKeys: h.stable.keys,
    advanceVerseAudioNow: h.stable.advanceVerseAudioNow,
    onVerseAudioCompleted: h.stable.noop,
    setVerseAudioSequenceActive: h.stable.noop,
  }),
}));
vi.mock("@/components/music/MusicShellPlaybackContext", () => ({
  useMusicShellPlayback: () => ({ ...h.stable, playing: h.rt.shell.playing, effectiveSrc: h.rt.shell.effectiveSrc }),
}));
vi.mock("@/components/media/MediaPlaybackCoordinatorProvider", () => ({
  useMediaPlaybackCoordinator: () => ({ policy: "normal", prepareForegroundAudioPlayback: h.stable.prepare, setForegroundAudioActive: h.stable.noop }),
}));
vi.mock("@/components/i18n/LocaleProvider", () => ({ useLocale: () => ({ locale: "zh-CN" }) }));
vi.mock("@/lib/endpoints/use-endpoint-base", () => ({ useEndpointBase: () => "https://media.example" }));
vi.mock("@/lib/home-listening/progress", () => ({ addHomeListeningSeconds: () => {} }));

import { useNatureGoldenVerseAudioControl } from "./useNatureGoldenVerseAudioControl";

class FakeAudio extends EventTarget {
  src = "";
  paused = true;
  currentTime = 0;
  error: { code: number } | null = null;
  missing = "";
  get currentSrc() { return this.src; }
  load() { this.error = null; }
  removeAttribute() { this.src = ""; }
  pause() { if (!this.paused) { this.paused = true; this.dispatchEvent(new Event("pause")); } }
  async play() {
    if (this.missing && this.src.includes(this.missing)) {
      await Promise.resolve();
      this.error = { code: 4 };
      this.dispatchEvent(new Event("error"));
      throw Object.assign(new Error("no source"), { name: "NotSupportedError" });
    }
    this.paused = false;
    this.dispatchEvent(new Event("play"));
  }
  finish() { this.paused = true; this.dispatchEvent(new Event("ended")); }
}

const SCRIPTURE = "https://media.fhl.net/unvdavid/43/43_003.mp3";
const MUSIC = "https://media.example/music/uploads/a.mp3";
let audio: FakeAudio;
let api: ReturnType<typeof useNatureGoldenVerseAudioControl>;

function flush() {
  let guard = 0;
  do {
    h.rt.dirty = false;
    h.rt.i = 0;
    api = useNatureGoldenVerseAudioControl(h.rt.ready ? h.stable.keys[h.rt.verse] : null);
    (api.audioRef as { current: unknown }).current = audio;
    const pending = h.rt.slots.filter((s) => s.run);
    for (const s of pending) s.cleanup?.();
    for (const s of pending) { const run = s.run!; s.run = undefined; s.cleanup = run(); }
    if (++guard > 20) throw new Error("render loop");
  } while (h.rt.dirty);
}
async function startVerse() { await api.toggle(); flush(); }

beforeEach(() => {
  vi.stubGlobal("window", { location: { href: "https://xd.askbible.me/web" } });
  Object.assign(h.rt, { slots: [], i: 0, dirty: false, verse: 0, ready: true, shell: { playing: false, effectiveSrc: "", volume: 1 } });
  h.rt.sleep.clear();
  audio = new FakeAudio();
  flush();
});

describe("首页金句切到别的页面", () => {
  it("播放器挂在壳上，不在首页里：首页卸载时不会被一起拆掉", () => {
    const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
    expect(read("components/app-shell/AppShellProviders.tsx")).toMatch(/<GoldenVersePlaybackProvider>\s*<AppShellScrollArea>/);
    expect(read("components/nature/NatureHomeBottomBand.tsx")).not.toContain("<audio");
  });

  it("一句念完接下一句", async () => {
    await startVerse();
    expect(audio.src).toContain("JHN-3-16");
    audio.finish();
    flush();
    expect(audio.src).toContain("PSA-23-1");
    expect(audio.paused).toBe(false);
  });

  it("下一句没有录音：跳过它接着念，不整条停掉", async () => {
    await startVerse();
    audio.missing = "PSA-23-1";
    audio.finish();
    flush();
    await new Promise((resolve) => setTimeout(resolve, 0));
    flush();
    expect(audio.src).toContain("ROM-8-28");
    expect(audio.paused).toBe(false);
    expect(api.active).toBe(true);
  });

  it("金句还没取到就点朗读：不白点，取到马上念；取到前再点一下算取消", async () => {
    h.rt.ready = false;
    flush();
    await startVerse();
    expect(audio.paused).toBe(true);
    expect(api.preparing).toBe(true);
    h.rt.ready = true;
    flush();
    await new Promise((resolve) => setTimeout(resolve, 0));
    flush();
    expect(audio.src).toContain("JHN-3-16");
    expect(audio.paused).toBe(false);
    expect(api.active).toBe(true);

    await api.toggle();
    h.rt.ready = false;
    flush();
    await startVerse();
    await startVerse();
    h.rt.ready = true;
    flush();
    await new Promise((resolve) => setTimeout(resolve, 0));
    flush();
    expect(api.active).toBe(false);
    expect(audio.paused).toBe(true);
  });

  it("开始读经：金句停，经文用整音量", async () => {
    Object.assign(h.rt.shell, { playing: true, effectiveSrc: MUSIC, volume: 0.5 });
    flush();
    await startVerse();
    expect(h.rt.shell.volume).toBeCloseTo(0.14);
    h.rt.shell.effectiveSrc = SCRIPTURE;
    flush();
    expect(audio.paused).toBe(true);
    expect(api.active).toBe(false);
    expect(h.rt.shell.volume).toBe(1);
  });

  it("放音乐不打断金句", async () => {
    await startVerse();
    Object.assign(h.rt.shell, { playing: true, effectiveSrc: MUSIC });
    flush();
    expect(audio.paused).toBe(false);
  });

  it("读经在放时点金句：先停读经，再念金句", async () => {
    Object.assign(h.rt.shell, { playing: true, effectiveSrc: SCRIPTURE });
    flush();
    await startVerse();
    expect(h.rt.shell.playing).toBe(false);
    expect(audio.paused).toBe(false);
  });

  it("定时到点或锁屏按暂停：金句一起停", async () => {
    await startVerse();
    for (const fn of h.rt.sleep) fn();
    flush();
    expect(audio.paused).toBe(true);
    expect(api.active).toBe(false);
  });
});
