import { describe, expect, it } from "vitest";
import {
  pickShellPlaybackResumeAfterReload,
  SHELL_PLAYBACK_RESUME_AFTER_RELOAD_MS,
} from "./shell-playback-storage";
import type { AudioTrack, MusicCompanionStore } from "./types";

const quiet: AudioTrack = { id: "quiet", src: "/music/uploads/quiet.mp3", title: "Quiet", remark: "安静" };
const tea: AudioTrack = { id: "tea", src: "/music/uploads/tea.mp3", title: "Tea", remark: "下午茶" };
const store: MusicCompanionStore = {
  version: 1, audioTracks: [quiet, tea], scenes: [], backgroundVisuals: [], defaultSceneId: null,
};
const now = 1_800_000_000_000;
const rec = (over: Partial<{ src: string; timeSec: number; wasPlaying: boolean; savedAt?: number }> = {}) => ({
  v: 1 as const, src: tea.src!, timeSec: 83.4, wasPlaying: true, savedAt: now - 4_000, ...over,
});

describe("music interrupted by a page reload", () => {
  it("continues the same song at the same second when it was playing a moment ago", () => {
    expect(pickShellPlaybackResumeAfterReload(rec(), store, now)).toEqual({ src: tea.src, timeSec: 83.4 });
  });

  it("matches the song across media domains", () => {
    const r = rec({ src: "https://media.askbible.me/music/uploads/tea.mp3" });
    expect(pickShellPlaybackResumeAfterReload(r, store, now)?.src).toBe("https://media.askbible.me/music/uploads/tea.mp3");
  });

  it("keeps the cold-start rule when the music was paused, old, or unknown", () => {
    expect(pickShellPlaybackResumeAfterReload(rec({ wasPlaying: false }), store, now)).toBeNull();
    expect(pickShellPlaybackResumeAfterReload(rec({ savedAt: undefined }), store, now)).toBeNull();
    expect(
      pickShellPlaybackResumeAfterReload(rec({ savedAt: now - SHELL_PLAYBACK_RESUME_AFTER_RELOAD_MS - 1 }), store, now),
    ).toBeNull();
    expect(pickShellPlaybackResumeAfterReload(rec({ savedAt: now + 60_000 }), store, now)).toBeNull();
    expect(pickShellPlaybackResumeAfterReload(rec({ src: "/music/uploads/gone.mp3" }), store, now)).toBeNull();
    expect(pickShellPlaybackResumeAfterReload(rec({ src: "blob:abc" }), store, now)).toBeNull();
    expect(pickShellPlaybackResumeAfterReload(null, store, now)).toBeNull();
    expect(pickShellPlaybackResumeAfterReload(rec(), null, now)).toBeNull();
  });
});
