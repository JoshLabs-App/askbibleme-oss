import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tryParseCuvChapterAudioEffectiveSrc } from "./parse-cuv-chapter-audio-src";
import { voiceForNextChapter, writeStoredCuvChapterAudioVoice } from "./cuv-chapter-audio-voices";
import { parseStoryAudioSrc, storyAudioUrl } from "@/lib/story-bible/story-catalog";

const catalog = {
  chapters: [{ book: "JHN", chapter: 3, title: "夜里来的人", sec: 700, file: "JHN-3-0123abcd.m4a" }],
};

const catalogWith: typeof catalog & { teochew?: typeof catalog.chapters } = catalog;

/** 清单在模块里有缓存，每次重新载入，模拟刚打开 App */
async function load(opts: { cached: boolean; online?: boolean }) {
  vi.resetModules();
  localStorage.removeItem("askbible:story-catalog:v1");
  if (opts.cached) localStorage.setItem("askbible:story-catalog:v1", JSON.stringify(catalog));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (opts.online === false) throw new Error("offline");
      return new Response(JSON.stringify(catalog));
    }),
  );
  return import("./read-chapter-audio");
}

const john = (chapter: number, translationId = "cuv-simp") => ({
  translationId,
  bookName: "约翰福音",
  bookId: "JHN",
  chapter,
  voiceId: "story" as const,
});

beforeEach(() => {
  const kv = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kv.get(k) ?? null,
    setItem: (k: string, v: string) => void kv.set(k, v),
    removeItem: (k: string) => void kv.delete(k),
  });
  vi.stubGlobal("window", { location: { href: "http://localhost/web", protocol: "http:" } });
});
afterEach(() => vi.unstubAllGlobals());

describe("潮汕语地址", () => {
  it("260 章都认得出是哪一章，放完才接得上下一章", async () => {
    const { entries } = (await import("@/data/bible/teochew-nt-audio-manifest.json")).default;
    for (const e of entries) {
      expect(tryParseCuvChapterAudioEffectiveSrc(`https://askbible.me/api/audio/teochew/${e.remotePath}`)).toMatchObject({
        bookId: e.bookId,
        chapter: e.chapter,
        voiceId: "teochew-nt",
      });
    }
  });
});

describe("故事版语音（D-534）", () => {
  it("录了的章放故事版，播放核按读经认它", async () => {
    const m = await load({ cached: true });
    const r = m.resolveChapterAudioPlayableSrcSync(john(3));
    expect(r).toMatchObject({ ok: true });
    const src = (r as { src: string }).src;
    expect(tryParseCuvChapterAudioEffectiveSrc(src)).toMatchObject({ bookId: "JHN", chapter: 3, voiceId: "story" });
    expect(parseStoryAudioSrc(src)).toBeNull();
    // 探索页单独听的不算读经
    expect(tryParseCuvChapterAudioEffectiveSrc(storyAudioUrl(catalog.chapters[0]!))).toBeNull();
  });

  it("潮语讲古版也是一种语音：录了就放它，没录回退（D-535）", async () => {
    catalogWith.teochew = [{ book: "JHN", chapter: 3, title: "夜里来的人", sec: 548, file: "JHN-3-teochew-0123abcd.m4a" }];
    const m = await load({ cached: true });
    const at = (chapter: number) => (m.resolveChapterAudioPlayableSrcSync({ ...john(chapter), voiceId: "teochew-story" }) as { src: string }).src;
    expect(tryParseCuvChapterAudioEffectiveSrc(at(3))).toMatchObject({ bookId: "JHN", chapter: 3, voiceId: "teochew-story" });
    expect(tryParseCuvChapterAudioEffectiveSrc(at(7))).toMatchObject({ chapter: 7, voiceId: "mandarin" });
    expect((m.resolveChapterAudioPlayableSrcSync(john(3)) as { src: string }).src).not.toContain("teochew");
    writeStoredCuvChapterAudioVoice("teochew-story");
    expect(voiceForNextChapter("mandarin")).toBe("teochew-story");
    delete catalogWith.teochew;
  });

  it("没录的章回退到原来的语音", async () => {
    writeStoredCuvChapterAudioVoice("story");
    const m = await load({ cached: true });
    const r = m.resolveChapterAudioPlayableSrcSync(john(7)) as { src: string };
    expect(tryParseCuvChapterAudioEffectiveSrc(r.src)).toMatchObject({ chapter: 7, voiceId: "mandarin" });

    writeStoredCuvChapterAudioVoice("teochew-nt");
    writeStoredCuvChapterAudioVoice("story");
    const t = (await m.resolveChapterAudioPlayableSrc(john(7))) as { ok: true; src: string };
    expect(tryParseCuvChapterAudioEffectiveSrc(t.src)).toMatchObject({ bookId: "JHN", chapter: 7, voiceId: "teochew-nt" });
    // 音源只有 http，必须走网关那条 https，否则网页没声音（D-536）
    expect(t.src).toMatch(/^https:\/\/[^/]+\/api\/audio\/teochew\/read\/B04/);
  });

  it("清单还没取到：先等清单，断网就放回退的语音", async () => {
    const m = await load({ cached: false });
    expect(m.resolveChapterAudioPlayableSrcSync(john(3))).toBeNull();
    expect(((await m.resolveChapterAudioPlayableSrc(john(3))) as { src: string }).src).toContain("story-bible/JHN-3");
    const off = await load({ cached: false, online: false });
    expect(((await off.resolveChapterAudioPlayableSrc(john(3))) as { src: string }).src).toContain("unvdavid");
  });

  it("哪个中文译本都能选；英文译本不受影响", async () => {
    const m = await load({ cached: true });
    for (const tid of ["cuv-trad", "cbs-zh", "otb-zh-hans", "otb-zh-hant", "swcb-zh"]) {
      expect(m.translationSupportsChapterAudio(tid, "story")).toBe(true);
      expect((m.resolveChapterAudioPlayableSrcSync(john(3, tid)) as { src: string }).src).toContain("story-bible");
      expect((m.resolveChapterAudioPlayableSrcSync(john(7, tid)) as { src: string }).src).toContain("unvdavid");
    }
    expect(m.translationSupportsChapterAudio("cbs-zh")).toBe(false);
    expect(m.translationSupportsStoryVoice("kjv")).toBe(false);
    expect((m.resolveChapterAudioPlayableSrcSync(john(3, "kjv")) as { src: string }).src).not.toContain("story-bible");
  });

  it("连播：回退的章放完，下一章仍先找故事版；改掉以后不再接", () => {
    writeStoredCuvChapterAudioVoice("story");
    expect(voiceForNextChapter("mandarin")).toBe("story");
    writeStoredCuvChapterAudioVoice("mandarin");
    expect(voiceForNextChapter("story")).toBe("mandarin");
    expect(voiceForNextChapter("teochew-nt")).toBe("teochew-nt");
  });
});
