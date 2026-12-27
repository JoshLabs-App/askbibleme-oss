import { describe, expect, it } from "vitest";
import { buildGoldenVerseAudioRelativePath, buildGoldenVerseAudioRemoteSrc } from "./golden-verse-audio";

describe("golden verse audio paths", () => {
  it("keeps CUV as the existing default", () => {
    expect(buildGoldenVerseAudioRelativePath("ROM.16.27")).toBe(
      "golden-verses/ROM-16-27-32kbps.mp3",
    );
  });

  it("points merged verses at one combined recording", () => {
    expect(buildGoldenVerseAudioRelativePath("PRO.3.5-PRO.3.6")).toBe("golden-verses/PRO-3-5-6-32kbps.mp3");
  });

  it("uses the WEBP audio directory when selected", () => {
    expect(buildGoldenVerseAudioRelativePath("ROM.16.27", "web-en")).toBe(
      "golden-verses-web-en/ROM-16-27-32kbps.mp3",
    );
  });

  it("adds a revision query to English URLs only, so stale caches are bypassed", () => {
    expect(buildGoldenVerseAudioRemoteSrc("ROM.16.27", "web-en", "https://m.test")).toBe(
      "https://m.test/audio/golden-verses-web-en/ROM-16-27-32kbps.mp3?v=e2",
    );
    expect(buildGoldenVerseAudioRemoteSrc("ROM.16.27", "cuv-simp", "https://m.test")).toBe(
      "https://m.test/audio/golden-verses/ROM-16-27-32kbps.mp3",
    );
  });
});
