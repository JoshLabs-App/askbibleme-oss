import { describe, expect, it } from "vitest";
import { shouldShowReadScriptureAudioDock } from "@/lib/read/read-scripture-dock-visibility";

describe("shouldShowReadScriptureAudioDock", () => {
  it("stays visible on chapter and map pages even when not playing", () => {
    expect(
      shouldShowReadScriptureAudioDock({
        readChapterAudioAvailable: true,
        onChapterPage: true,
        onMapPage: false,
        playing: false,
        scripturePreparing: false,
      }),
    ).toBe(true);

    expect(
      shouldShowReadScriptureAudioDock({
        readChapterAudioAvailable: true,
        onChapterPage: false,
        onMapPage: true,
        playing: false,
        scripturePreparing: false,
      }),
    ).toBe(true);
  });

  it("stays on chapter and map pages when the translation has no audio, so the dock can explain why", () => {
    expect(
      shouldShowReadScriptureAudioDock({
        readChapterAudioAvailable: false,
        onChapterPage: true,
        onMapPage: false,
        playing: false,
        scripturePreparing: false,
      }),
    ).toBe(true);
  });

  it("hides elsewhere when chapter audio is unavailable", () => {
    expect(
      shouldShowReadScriptureAudioDock({
        readChapterAudioAvailable: false,
        onChapterPage: false,
        onMapPage: false,
        playing: true,
        scripturePreparing: false,
      }),
    ).toBe(false);
  });
});
