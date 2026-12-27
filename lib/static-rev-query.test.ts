import { expect, it } from "vitest";
import { staticRevQuery } from "@/kernel/src/shims/native-api-shim";

it("会随发布变的静态数据自动补发布号，其余不动（D-539）", () => {
  expect(staticRevQuery("/api-static/explore-articles.en.json", "", "r1")).toBe("?v=r1");
  expect(staticRevQuery("/data/static-bundles/legacy-figures-mobile.json", "", "r1")).toBe("?v=r1");
  expect(staticRevQuery("/api-static/a.json", "?v=r0", "r1")).toBe("?v=r0");
  expect(staticRevQuery("/scripture/cuv-simp/GEN.json", "", "r1")).toBe("");
  expect(staticRevQuery("/api-static/a.json", "", "")).toBe("");
});
