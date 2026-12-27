import { describe, expect, it } from "vitest";
import { pickNarratedTranslationFor } from "@/lib/read/pick-narrated-translation";

const catalog = [
  { id: "cuv-simp", language: "zh-Hans" },
  { id: "cuv-trad", language: "zh-Hant" },
  { id: "cnv-simp", language: "zh-Hans" },
  { id: "cnv-trad", language: "zh-Hant" },
  { id: "web-en", language: "en" },
  { id: "bsb", language: "en" },
  { id: "rvg-es", language: "es" },
  { id: "blm-es", language: "es" },
];

describe("pickNarratedTranslationFor", () => {
  it("keeps the same script when suggesting a narrated translation", () => {
    expect(pickNarratedTranslationFor("cnv-simp", catalog)).toBe("cuv-simp");
    expect(pickNarratedTranslationFor("cnv-trad", catalog)).toBe("cuv-trad");
  });

  it("suggests a narrated English translation for English text", () => {
    expect(pickNarratedTranslationFor("bsb", catalog)).toBe("web-en");
    expect(pickNarratedTranslationFor("rvg-es", catalog)).toBe("blm-es");
  });

  it("returns null when nothing in the catalog has narration", () => {
    expect(pickNarratedTranslationFor("cnv-simp", [{ id: "cnv-simp", language: "zh-Hans" }])).toBeNull();
  });
});
